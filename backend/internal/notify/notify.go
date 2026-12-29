package notify

import (
	"bytes"
	"context"
	"crypto/tls"
	"encoding/json"
	"errors"
	"fmt"
	"html"
	"io"
	"log"
	"net"
	"net/http"
	"net/smtp"
	"strconv"
	"strings"
	"sync"
	"time"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"orbit-shop/backend/internal/crypto"
	"orbit-shop/backend/internal/model"
)

const defaultSettingKey = "default"

type PublicSiteConfig struct {
	SiteName             string `json:"site_name"`
	AnnouncementEnabled  bool   `json:"announcement_enabled"`
	AnnouncementText     string `json:"announcement_text"`
	AnnouncementTone     string `json:"announcement_tone"` // info | promo | warning
	SupportEnabled       bool   `json:"support_enabled"`
	SupportTitle         string `json:"support_title"`
	SupportHours         string `json:"support_hours"`
	SupportWeChat        string `json:"support_wechat"`
	SupportTelegram      string `json:"support_telegram"`
	SupportQQ            string `json:"support_qq"`
	SupportEmail         string `json:"support_email"`
	SupportQRURL         string `json:"support_qr_url"`
	SupportNote          string `json:"support_note"`
	TermsMarkdown        string `json:"terms_markdown"`
	RefundPolicyMarkdown string `json:"refund_policy_markdown"`
}

type SecretOpsConfig struct {
	SMTPEnabled            bool    `json:"smtp_enabled"`
	SMTPHost               string  `json:"smtp_host"`
	SMTPPort               int     `json:"smtp_port"`
	SMTPUsername           string  `json:"smtp_username"`
	SMTPPassword           string  `json:"smtp_password"`
	SMTPFromName           string  `json:"smtp_from_name"`
	SMTPFromEmail          string  `json:"smtp_from_email"`
	SMTPUseTLS             bool    `json:"smtp_use_tls"`
	NotifyEnabled          bool    `json:"notify_enabled"`
	TelegramBotToken       string  `json:"telegram_bot_token"`
	TelegramChatID         string  `json:"telegram_chat_id"`
	WebhookURL             string  `json:"webhook_url"`
	NotifyOnOrderPaid      bool    `json:"notify_on_order_paid"`
	NotifyOnRedeemFailed   bool    `json:"notify_on_redeem_failed"`
	NotifyOnLowBalance     bool    `json:"notify_on_low_balance"`
	LowBalanceThresholdUSD float64 `json:"low_balance_threshold_usd"`
}

type AdminSiteSettingsDTO struct {
	Public PublicSiteConfig `json:"public"`
	Ops    SecretOpsConfig  `json:"ops"`
}

func DefaultPublicSiteConfig() PublicSiteConfig {
	return PublicSiteConfig{
		SiteName:            "瓜皮发卡",
		AnnouncementEnabled: false,
		AnnouncementText:    "",
		AnnouncementTone:    "info",
		SupportEnabled:      true,
		SupportTitle:        "在线客服与售后支持",
		SupportHours:        "每日 09:00 - 23:30（节假日正常响应）",
		SupportNote:         "如遇未收到卡密、充值触发风控或需要开具订单核对，请附带订单号联系客服优先处理。",
		TermsMarkdown: `### 购前须知与服务条款

1. **自动交付说明**：本站为 24 小时全自动发卡与直充平台，支付成功后系统立即发放对应 CDK 卡密或静态住宅代理线路。
2. **账号安全承诺**：自助激活仅使用独立虚拟银行卡直充您本人的账号，**绝不保存您的登录 Session、Cookie 或账号密码**。
3. **凭据合规要求**：下单前请确认您的目标账号状态正常（无欠费、无冲突订阅）；因个人账号本身风控或地区限制导致充值未成功的，卡密将自动解锁释放，可更换账号重新使用。
4. **请妥善保管订单号与查单密码**：凭邮箱与查单密码可随时在本站「订单查询」页找回历史订单与卡密。`,
		RefundPolicyMarkdown: `### 售后与退款政策

- **充值失败保障**：通过本站激活控制台提交订阅时，若因上游通道临时维护、风控拦截或网络异常未能成功开通，系统会自动释放原 CDK 卡密（可立即重试或联系客服退款）。
- **未核销卡密**：购买后尚未使用/未核销的 CDK 卡密，如遇特殊情况可凭订单号联系客服协商处理。
- **已核销虚拟商品**：数字卡密与静态代理 IP 属于即时交付类数字商品，一经成功核销开通或提取使用后不支持无理由退款，敬请理解。`,
	}
}

func DefaultSecretOpsConfig() SecretOpsConfig {
	return SecretOpsConfig{
		SMTPPort:               465,
		SMTPFromName:           "瓜皮发卡",
		SMTPUseTLS:             true,
		NotifyOnOrderPaid:      true,
		NotifyOnRedeemFailed:   true,
		NotifyOnLowBalance:     true,
		LowBalanceThresholdUSD: 20,
	}
}

type Manager struct {
	db         *gorm.DB
	masterKey  string
	appBaseURL string
	httpClient *http.Client

	mu           sync.Mutex
	lastLowAlert map[string]time.Time
}

func NewManager(db *gorm.DB, masterKey, appBaseURL string) *Manager {
	return &Manager{
		db:           db,
		masterKey:    masterKey,
		appBaseURL:   strings.TrimRight(strings.TrimSpace(appBaseURL), "/"),
		httpClient:   &http.Client{Timeout: 10 * time.Second},
		lastLowAlert: make(map[string]time.Time),
	}
}

func maskSecretVal(v string) string {
	v = strings.TrimSpace(v)
	if v == "" {
		return ""
	}
	if len(v) <= 8 {
		return "********"
	}
	return v[:4] + "******" + v[len(v)-4:]
}

func isMaskedInput(v string) bool {
	return strings.Contains(v, "******") || v == "********"
}

func (m *Manager) loadRaw(ctx context.Context) (PublicSiteConfig, SecretOpsConfig) {
	pub := DefaultPublicSiteConfig()
	ops := DefaultSecretOpsConfig()
	if m == nil || m.db == nil {
		return pub, ops
	}
	var row model.SiteSetting
	if err := m.db.WithContext(ctx).Where("key = ?", defaultSettingKey).First(&row).Error; err != nil {
		return pub, ops
	}
	if strings.TrimSpace(row.PublicJSON) != "" {
		_ = json.Unmarshal([]byte(row.PublicJSON), &pub)
	}
	if strings.TrimSpace(row.SecretEnc) != "" {
		if plain, err := crypto.DecryptAESGCM(m.masterKey, row.SecretEnc); err == nil {
			_ = json.Unmarshal(plain, &ops)
		}
	}
	if ops.SMTPPort <= 0 {
		ops.SMTPPort = 465
	}
	if ops.LowBalanceThresholdUSD <= 0 {
		ops.LowBalanceThresholdUSD = 20
	}
	return pub, ops
}

func (m *Manager) GetPublicConfig(ctx context.Context) PublicSiteConfig {
	pub, _ := m.loadRaw(ctx)
	return pub
}

func (m *Manager) GetAdminSettings(ctx context.Context) AdminSiteSettingsDTO {
	pub, ops := m.loadRaw(ctx)
	maskedOps := ops
	maskedOps.SMTPPassword = maskSecretVal(ops.SMTPPassword)
	maskedOps.TelegramBotToken = maskSecretVal(ops.TelegramBotToken)
	maskedOps.WebhookURL = maskSecretVal(ops.WebhookURL)
	return AdminSiteSettingsDTO{Public: pub, Ops: maskedOps}
}

func (m *Manager) SaveAdminSettings(ctx context.Context, in AdminSiteSettingsDTO) (AdminSiteSettingsDTO, error) {
	_, existingOps := m.loadRaw(ctx)

	pub := in.Public
	if strings.TrimSpace(pub.SiteName) == "" {
		pub.SiteName = "瓜皮发卡"
	}
	if pub.AnnouncementTone != "info" && pub.AnnouncementTone != "promo" && pub.AnnouncementTone != "warning" {
		pub.AnnouncementTone = "info"
	}

	ops := in.Ops
	if isMaskedInput(ops.SMTPPassword) {
		ops.SMTPPassword = existingOps.SMTPPassword
	}
	if isMaskedInput(ops.TelegramBotToken) {
		ops.TelegramBotToken = existingOps.TelegramBotToken
	}
	if isMaskedInput(ops.WebhookURL) {
		ops.WebhookURL = existingOps.WebhookURL
	}
	if ops.SMTPPort <= 0 {
		ops.SMTPPort = 465
	}
	if ops.LowBalanceThresholdUSD <= 0 {
		ops.LowBalanceThresholdUSD = 20
	}

	pubRaw, err := json.Marshal(pub)
	if err != nil {
		return AdminSiteSettingsDTO{}, err
	}
	opsRaw, err := json.Marshal(ops)
	if err != nil {
		return AdminSiteSettingsDTO{}, err
	}
	opsEnc, err := crypto.EncryptAESGCM(m.masterKey, opsRaw)
	if err != nil {
		return AdminSiteSettingsDTO{}, err
	}

	row := model.SiteSetting{
		Key:        defaultSettingKey,
		PublicJSON: string(pubRaw),
		SecretEnc:  opsEnc,
		UpdatedAt:  time.Now().UTC(),
	}
	if err := m.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "key"}},
		DoUpdates: clause.AssignmentColumns([]string{"public_json", "secret_enc", "updated_at"}),
	}).Create(&row).Error; err != nil {
		return AdminSiteSettingsDTO{}, err
	}
	return m.GetAdminSettings(ctx), nil
}

// --- SMTP Email Delivery ---

func (m *Manager) sendSMTP(ops SecretOpsConfig, toEmail, subject, htmlBody string) error {
	host := strings.TrimSpace(ops.SMTPHost)
	if host == "" || strings.TrimSpace(ops.SMTPFromEmail) == "" {
		return errors.New("SMTP 主机或发件人邮箱未配置")
	}
	port := ops.SMTPPort
	if port <= 0 {
		port = 465
	}
	addr := net.JoinHostPort(host, strconv.Itoa(port))
	fromEmail := strings.TrimSpace(ops.SMTPFromEmail)
	fromName := strings.TrimSpace(ops.SMTPFromName)
	if fromName == "" {
		fromName = "瓜皮发卡"
	}

	headers := []string{
		fmt.Sprintf("From: =?UTF-8?B?%s?= <%s>", base64Std(fromName), fromEmail),
		fmt.Sprintf("To: %s", strings.TrimSpace(toEmail)),
		fmt.Sprintf("Subject: =?UTF-8?B?%s?=", base64Std(subject)),
		"MIME-Version: 1.0",
		"Content-Type: text/html; charset=UTF-8",
		"",
		htmlBody,
	}
	msg := []byte(strings.Join(headers, "\r\n"))

	var auth smtp.Auth
	if strings.TrimSpace(ops.SMTPUsername) != "" {
		auth = smtp.PlainAuth("", strings.TrimSpace(ops.SMTPUsername), ops.SMTPPassword, host)
	}

	dialer := &net.Dialer{Timeout: 10 * time.Second}
	if ops.SMTPUseTLS || port == 465 {
		conn, err := tls.DialWithDialer(dialer, "tcp", addr, &tls.Config{ServerName: host, MinVersion: tls.VersionTLS12})
		if err != nil {
			return fmt.Errorf("TLS 连接 SMTP 失败: %w", err)
		}
		client, err := smtp.NewClient(conn, host)
		if err != nil {
			_ = conn.Close()
			return err
		}
		defer client.Close()
		if auth != nil {
			if err := client.Auth(auth); err != nil {
				return fmt.Errorf("SMTP 认证失败: %w", err)
			}
		}
		if err := client.Mail(fromEmail); err != nil {
			return err
		}
		if err := client.Rcpt(strings.TrimSpace(toEmail)); err != nil {
			return err
		}
		wc, err := client.Data()
		if err != nil {
			return err
		}
		if _, err := wc.Write(msg); err != nil {
			_ = wc.Close()
			return err
		}
		if err := wc.Close(); err != nil {
			return err
		}
		_ = client.Quit()
		return nil
	}

	// STARTTLS / plain SMTP (e.g. port 587)
	conn, err := dialer.Dial("tcp", addr)
	if err != nil {
		return fmt.Errorf("连接 SMTP 失败: %w", err)
	}
	client, err := smtp.NewClient(conn, host)
	if err != nil {
		_ = conn.Close()
		return err
	}
	defer client.Close()
	if ok, _ := client.Extension("STARTTLS"); ok {
		if err := client.StartTLS(&tls.Config{ServerName: host, MinVersion: tls.VersionTLS12}); err != nil {
			return fmt.Errorf("STARTTLS 升级失败: %w", err)
		}
	}
	if auth != nil {
		if err := client.Auth(auth); err != nil {
			return fmt.Errorf("SMTP 认证失败: %w", err)
		}
	}
	if err := client.Mail(fromEmail); err != nil {
		return err
	}
	if err := client.Rcpt(strings.TrimSpace(toEmail)); err != nil {
		return err
	}
	wc, err := client.Data()
	if err != nil {
		return err
	}
	if _, err := wc.Write(msg); err != nil {
		_ = wc.Close()
		return err
	}
	if err := wc.Close(); err != nil {
		return err
	}
	_ = client.Quit()
	return nil
}

func (m *Manager) SendTestEmail(ctx context.Context, toEmail string) error {
	pub, ops := m.loadRaw(ctx)
	if strings.TrimSpace(toEmail) == "" {
		return errors.New("请填写测试收件邮箱")
	}
	body := fmt.Sprintf(
		`<div style="font-family:-apple-system,BlinkMacSystemFont,sans-serif;max-width:560px;margin:0 auto;padding:24px;border:1px solid #e5e7eb;border-radius:12px;">
			<h2 style="margin:0 0 12px;color:#0f172a;">%s · SMTP 邮件通道测试成功</h2>
			<p style="color:#475569;font-size:14px;line-height:1.6;">您的自动发卡邮件通道已配置正确。客户付款成功后，系统将自动把订单号、专属 CDK 卡密或静态住宅代理线路发送到客户邮箱。</p>
			<p style="color:#94a3b8;font-size:12px;margin-top:20px;">发送时间：%s UTC</p>
		</div>`,
		html.EscapeString(pub.SiteName),
		time.Now().UTC().Format("2006-01-02 15:04:05"),
	)
	return m.sendSMTP(ops, toEmail, fmt.Sprintf("[%s] SMTP 自动发卡测试邮件", pub.SiteName), body)
}

func (m *Manager) SendOrderDeliveryEmailAsync(order model.ShopOrder, cdks []string, proxyItems []model.ProxyOrderItem) {
	if m == nil || strings.TrimSpace(order.BuyerEmail) == "" {
		return
	}
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 20*time.Second)
		defer cancel()
		pub, ops := m.loadRaw(ctx)
		if !ops.SMTPEnabled {
			return
		}
		var itemsHTML strings.Builder
		if len(cdks) > 0 {
			itemsHTML.WriteString(`<div style="margin:16px 0;padding:14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">`)
			itemsHTML.WriteString(`<div style="font-size:12px;color:#64748b;margin-bottom:8px;">您的专属 CDK 激活卡密：</div>`)
			for _, code := range cdks {
				redeemURL := fmt.Sprintf("%s/redeem?cdk=%s", m.appBaseURL, html.EscapeString(code))
				itemsHTML.WriteString(fmt.Sprintf(
					`<div style="margin:6px 0;padding:10px 12px;background:#ffffff;border:1px solid #cbd5e1;border-radius:8px;font-family:monospace;font-size:14px;font-weight:600;color:#0f172a;">%s &nbsp;<a href="%s" style="font-family:sans-serif;font-size:12px;color:#0284c7;text-decoration:none;">前往激活 →</a></div>`,
					html.EscapeString(code), redeemURL,
				))
			}
			itemsHTML.WriteString(`</div>`)
		}
		if len(proxyItems) > 0 {
			itemsHTML.WriteString(`<div style="margin:16px 0;padding:14px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;">`)
			itemsHTML.WriteString(`<div style="font-size:12px;color:#64748b;margin-bottom:8px;">您的静态住宅家宽代理线路：</div>`)
			for _, item := range proxyItems {
				itemsHTML.WriteString(fmt.Sprintf(
					`<div style="margin:6px 0;padding:10px 12px;background:#ffffff;border:1px solid #cbd5e1;border-radius:8px;font-size:13px;color:#0f172a;">
						<div><strong>%s</strong>（有效期至 %s）</div>
						<div style="font-family:monospace;font-size:12px;color:#047857;margin-top:4px;">中转：%s</div>
						<div style="font-family:monospace;font-size:12px;color:#475569;margin-top:2px;">原始：%s</div>
					</div>`,
					html.EscapeString(item.ISPLocationCN), html.EscapeString(item.ExpireTime),
					html.EscapeString(item.DirectIP), html.EscapeString(item.RawIP),
				))
			}
			itemsHTML.WriteString(`</div>`)
		}

		ordersURL := fmt.Sprintf("%s/orders?order_no=%s", m.appBaseURL, html.EscapeString(order.OrderNo))
		body := fmt.Sprintf(
			`<div style="font-family:-apple-system,BlinkMacSystemFont,sans-serif;max-width:580px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:14px;color:#0f172a;">
				<h2 style="margin:0 0 8px;font-size:18px;">%s · 订单发货通知</h2>
				<p style="margin:0 0 16px;color:#475569;font-size:14px;">感谢购买，您的订单已完成自动发货：</p>
				<table style="width:100%%;font-size:13px;border-collapse:collapse;margin-bottom:12px;">
					<tr><td style="padding:4px 0;color:#64748b;">订单号</td><td style="padding:4px 0;font-family:monospace;font-weight:600;">%s</td></tr>
					<tr><td style="padding:4px 0;color:#64748b;">商品名称</td><td style="padding:4px 0;">%s × %d</td></tr>
					<tr><td style="padding:4px 0;color:#64748b;">实付金额</td><td style="padding:4px 0;font-weight:600;">¥%s</td></tr>
				</table>
				%s
				<p style="font-size:12px;color:#64748b;line-height:1.6;">您也可以随时凭下单邮箱与查单密码访问 <a href="%s" style="color:#0284c7;">订单查询页</a> 提取记录。</p>
			</div>`,
			html.EscapeString(pub.SiteName),
			html.EscapeString(order.OrderNo),
			html.EscapeString(order.ProductTitle),
			order.Quantity,
			html.EscapeString(order.TotalAmount),
			itemsHTML.String(),
			ordersURL,
		)
		subject := fmt.Sprintf("[%s] 发货成功：%s（%s）", pub.SiteName, order.ProductTitle, order.OrderNo)
		if err := m.sendSMTP(ops, order.BuyerEmail, subject, body); err != nil {
			log.Printf("[notify] send delivery email failed for %s: %v", order.OrderNo, err)
		}
	}()
}

// --- Admin Real-Time Alerts (Telegram Bot + Feishu/WeCom/Generic Webhook) ---

func (m *Manager) sendAlertDirect(ctx context.Context, ops SecretOpsConfig, title, message string) error {
	text := fmt.Sprintf("【%s】\n%s", title, message)
	var errs []string

	if strings.TrimSpace(ops.TelegramBotToken) != "" && strings.TrimSpace(ops.TelegramChatID) != "" {
		tgURL := fmt.Sprintf("https://api.telegram.org/bot%s/sendMessage", strings.TrimSpace(ops.TelegramBotToken))
		payload, _ := json.Marshal(map[string]any{
			"chat_id": strings.TrimSpace(ops.TelegramChatID),
			"text":    text,
		})
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, tgURL, bytes.NewReader(payload))
		if err == nil {
			req.Header.Set("Content-Type", "application/json")
			resp, rErr := m.httpClient.Do(req)
			if rErr != nil {
				errs = append(errs, "Telegram: "+rErr.Error())
			} else {
				_, _ = io.Copy(io.Discard, resp.Body)
				_ = resp.Body.Close()
				if resp.StatusCode >= 400 {
					errs = append(errs, fmt.Sprintf("Telegram HTTP %d", resp.StatusCode))
				}
			}
		}
	}

	if whURL := strings.TrimSpace(ops.WebhookURL); whURL != "" {
		var body []byte
		lower := strings.ToLower(whURL)
		switch {
		case strings.Contains(lower, "feishu") || strings.Contains(lower, "larksuite"):
			body, _ = json.Marshal(map[string]any{
				"msg_type": "text",
				"content":  map[string]string{"text": text},
			})
		case strings.Contains(lower, "qyapi.weixin.qq.com") || strings.Contains(lower, "oapi.dingtalk.com"):
			body, _ = json.Marshal(map[string]any{
				"msgtype": "text",
				"text":    map[string]string{"content": text},
			})
		default:
			body, _ = json.Marshal(map[string]any{
				"title":     title,
				"message":   message,
				"text":      text,
				"timestamp": time.Now().UTC().Format(time.RFC3339),
			})
		}
		req, err := http.NewRequestWithContext(ctx, http.MethodPost, whURL, bytes.NewReader(body))
		if err == nil {
			req.Header.Set("Content-Type", "application/json")
			resp, rErr := m.httpClient.Do(req)
			if rErr != nil {
				errs = append(errs, "Webhook: "+rErr.Error())
			} else {
				_, _ = io.Copy(io.Discard, resp.Body)
				_ = resp.Body.Close()
				if resp.StatusCode >= 400 {
					errs = append(errs, fmt.Sprintf("Webhook HTTP %d", resp.StatusCode))
				}
			}
		}
	}

	if len(errs) > 0 {
		return errors.New(strings.Join(errs, "; "))
	}
	if strings.TrimSpace(ops.TelegramBotToken) == "" && strings.TrimSpace(ops.WebhookURL) == "" {
		return errors.New("请先填写 Telegram Bot 或 飞书/企微 Webhook 地址")
	}
	return nil
}

func (m *Manager) SendTestAlert(ctx context.Context) error {
	pub, ops := m.loadRaw(ctx)
	return m.sendAlertDirect(
		ctx,
		ops,
		pub.SiteName+" · 实时告警测试",
		fmt.Sprintf("连接成功！新订单成交、兑换失败及低余额预警都将实时推送到此通道。\n时间：%s UTC", time.Now().UTC().Format("2006-01-02 15:04:05")),
	)
}

func (m *Manager) AlertOrderPaidAsync(order model.ShopOrder) {
	if m == nil {
		return
	}
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		pub, ops := m.loadRaw(ctx)
		if !ops.NotifyEnabled || !ops.NotifyOnOrderPaid {
			return
		}
		msg := fmt.Sprintf("订单号：%s\n商品：%s × %d\n实付：¥%s（渠道：%s）\n邮箱：%s",
			order.OrderNo, order.ProductTitle, order.Quantity, order.TotalAmount, order.PaymentProvider, order.BuyerEmail)
		if order.CouponCode != "" {
			msg += fmt.Sprintf("\n优惠码：%s（减 ¥%s）", order.CouponCode, order.DiscountAmount)
		}
		_ = m.sendAlertDirect(ctx, ops, pub.SiteName+" · 新订单成交", msg)
	}()
}

func (m *Manager) AlertRedeemFailedAsync(orderNo, productTitle, provider, errCode, errMsg string) {
	if m == nil {
		return
	}
	go func() {
		ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()
		pub, ops := m.loadRaw(ctx)
		if !ops.NotifyEnabled || !ops.NotifyOnRedeemFailed {
			return
		}
		msg := fmt.Sprintf("兑换单号：%s\n商品：%s\n通道：%s\n错误码：%s\n原因：%s",
			orderNo, productTitle, provider, errCode, errMsg)
		_ = m.sendAlertDirect(ctx, ops, pub.SiteName+" · 兑换失败提醒", msg)
	}()
}

func (m *Manager) CheckAndAlertLowBalance(ctx context.Context, provider string, balanceUSD float64) {
	if m == nil {
		return
	}
	pub, ops := m.loadRaw(ctx)
	if !ops.NotifyEnabled || !ops.NotifyOnLowBalance {
		return
	}
	threshold := ops.LowBalanceThresholdUSD
	if threshold <= 0 {
		threshold = 20
	}
	if balanceUSD >= threshold {
		return
	}

	m.mu.Lock()
	if last, ok := m.lastLowAlert[provider]; ok && time.Since(last) < 6*time.Hour {
		m.mu.Unlock()
		return
	}
	m.lastLowAlert[provider] = time.Now()
	m.mu.Unlock()

	msg := fmt.Sprintf("通道：%s\n当前可用余额：$%.2f\n预警阈值：$%.2f\n请及时充值以免影响自动开卡与补差！", provider, balanceUSD, threshold)
	_ = m.sendAlertDirect(ctx, ops, pub.SiteName+" · 上游低余额预警", msg)
}

func base64Std(s string) string {
	const table = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"
	data := []byte(s)
	var out strings.Builder
	for i := 0; i < len(data); i += 3 {
		b0 := data[i]
		var b1, b2 byte
		has1 := i+1 < len(data)
		has2 := i+2 < len(data)
		if has1 {
			b1 = data[i+1]
		}
		if has2 {
			b2 = data[i+2]
		}
		out.WriteByte(table[b0>>2])
		out.WriteByte(table[((b0&0x03)<<4)|(b1>>4)])
		if has1 {
			out.WriteByte(table[((b1&0x0f)<<2)|(b2>>6)])
		} else {
			out.WriteByte('=')
		}
		if has2 {
			out.WriteByte(table[b2&0x3f])
		} else {
			out.WriteByte('=')
		}
	}
	return out.String()
}
