package handler

import (
	"encoding/json"
	"net/http"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"orbit-shop/backend/internal/config"
	"orbit-shop/backend/internal/crypto"
	"orbit-shop/backend/internal/model"
	"orbit-shop/backend/internal/orbitcard"
	"orbit-shop/backend/internal/service"
	"orbit-shop/backend/internal/zovocard"
)

type RedeemHandler struct {
	db     *gorm.DB
	cfg    *config.Config
	redeem *service.RedeemService
	orbit  *orbitcard.Client
	zovo   *zovocard.Client
}

func NewRedeemHandler(db *gorm.DB, cfg *config.Config, redeem *service.RedeemService, orbit *orbitcard.Client, zovo *zovocard.Client) *RedeemHandler {
	return &RedeemHandler{db: db, cfg: cfg, redeem: redeem, orbit: orbit, zovo: zovo}
}

// PublicRedemptionOrder strips internal card IDs, fees, recharge amounts, and upstream provider names from guest responses.
type PublicRedemptionOrder struct {
	ClientOrderNo         string     `json:"client_order_no"`
	ProductID             uint       `json:"product_id"`
	ProductTitle          string     `json:"product_title"`
	ServiceCode           string     `json:"service_code"`
	PlanType              string     `json:"plan_type"`
	TargetEmail           string     `json:"target_email"`
	Status                string     `json:"status"`
	Stage                 string     `json:"stage"`
	SubscriptionSucceeded *bool      `json:"subscription_succeeded"`
	SubscriptionCancelled *bool      `json:"subscription_cancelled"`
	CaptchaKind           string     `json:"captcha_kind,omitempty"`
	CaptchaExpiresAt      *time.Time `json:"captcha_expires_at,omitempty"`
	ErrorCode             string     `json:"error_code,omitempty"`
	ErrorMessage          string     `json:"error_message,omitempty"`
	CompletedAt           *time.Time `json:"completed_at,omitempty"`
	CreatedAt             time.Time  `json:"created_at"`
}

type PublicRedeemStatusDTO struct {
	Order       *PublicRedemptionOrder         `json:"order"`
	Captcha     *orbitcard.SubscriptionCaptcha `json:"captcha,omitempty"`
	RetryIn     int                            `json:"retry_in_seconds,omitempty"`
	RedeemToken string                         `json:"redeem_token,omitempty"`
}

func maskEmail(email string) string {
	email = strings.TrimSpace(email)
	at := strings.Index(email, "@")
	if at <= 0 {
		return email
	}
	local := email[:at]
	domain := email[at:]
	if len(local) <= 2 {
		return local[:1] + "***" + domain
	}
	return local[:2] + "***" + local[len(local)-1:] + domain
}

const guestChannelReplenishMsg = "当前充值通道正在补充额度，您的卡密已自动保留未消耗，请联系在线客服优先处理或稍后重试"

// sanitizeGuestRedeemError prevents upstream vendor names, card IDs, and wallet USD balances
// from ever being exposed to guests while keeping full details in DB and admin alerts.
func sanitizeGuestRedeemError(code, raw string) string {
	trimmed := strings.TrimSpace(raw)
	upperCode := strings.ToUpper(strings.TrimSpace(code))
	switch upperCode {
	case "NO_ELIGIBLE_UPSTREAM", "CARD_ALLOCATION_FAILED", "ZOVO_NOT_CONFIGURED", "30002", "59001", "59005":
		return guestChannelReplenishMsg
	}
	if trimmed == "" {
		return ""
	}
	lower := strings.ToLower(trimmed)
	sensitiveHints := []string{
		"orbitcard",
		"zovocard",
		"双上游",
		"卡池",
		"自动开卡",
		"自动补充",
		"余额不足",
		"可消费余额",
		"可用余额",
		"钱包",
		"卡片 #",
		"卡 #",
		"api 密钥",
		"尚未配置",
		"未启用或未配置",
		"通道尚未启用",
		"服务费余额",
		"没有可用的支付卡",
		"暂无可用支付卡",
		"insufficient",
		"wallet",
		"rechargecard",
		"createcard",
	}
	for _, kw := range sensitiveHints {
		if strings.Contains(lower, kw) {
			return guestChannelReplenishMsg
		}
	}
	return trimmed
}

func (h *RedeemHandler) toPublicDTO(dto *service.RedeemStatusDTO, includeToken bool) *PublicRedeemStatusDTO {
	if dto == nil || dto.Order == nil {
		return &PublicRedeemStatusDTO{}
	}
	o := dto.Order
	pub := &PublicRedeemStatusDTO{
		Order: &PublicRedemptionOrder{
			ClientOrderNo:         o.ClientOrderNo,
			ProductID:             o.ProductID,
			ProductTitle:          o.ProductTitle,
			ServiceCode:           o.ServiceCode,
			PlanType:              o.PlanType,
			TargetEmail:           maskEmail(o.TargetEmail),
			Status:                o.Status,
			Stage:                 o.Stage,
			SubscriptionSucceeded: o.SubscriptionSucceeded,
			SubscriptionCancelled: o.SubscriptionCancelled,
			CaptchaKind:           o.CaptchaKind,
			CaptchaExpiresAt:      o.CaptchaExpiresAt,
			ErrorCode:             o.ErrorCode,
			ErrorMessage:          sanitizeGuestRedeemError(o.ErrorCode, o.ErrorMessage),
			CompletedAt:           o.CompletedAt,
			CreatedAt:             o.CreatedAt,
		},
		Captcha: dto.Captcha,
		RetryIn: dto.RetryIn,
	}
	if includeToken {
		pub.RedeemToken = crypto.SignRedeemAccessToken(h.cfg.MasterKey, o.ClientOrderNo)
	}
	return pub
}

func (h *RedeemHandler) extractRedeemToken(c *gin.Context) string {
	if t := strings.TrimSpace(c.GetHeader("X-Redeem-Token")); t != "" {
		return t
	}
	return strings.TrimSpace(c.Query("token"))
}

func (h *RedeemHandler) GetMeta(c *gin.Context) {
	var products []model.Product
	_ = h.db.Where("enabled = ? AND show_in_redeem = ? AND fulfillment_type != ?", true, true, "proxy_ip").
		Order("sort_order ASC, id ASC").Find(&products).Error

	type redeemPlan struct {
		ProductID         uint   `json:"product_id"`
		Title             string `json:"title"`
		PlanBadge         string `json:"plan_badge"`
		ServiceCode       string `json:"service_code"`
		PlanType          string `json:"plan_type"`
		SeatConfiguration string `json:"seat_configuration"`
	}
	plans := make([]redeemPlan, 0, len(products))
	for _, p := range products {
		badge := p.PlanBadge
		if badge == "" {
			badge = p.PlanType
		}
		plans = append(plans, redeemPlan{
			ProductID:         p.ID,
			Title:             p.Title,
			PlanBadge:         badge,
			ServiceCode:       p.ServiceCode,
			PlanType:          p.PlanType,
			SeatConfiguration: p.SeatConfiguration,
		})
	}

	okJSON(c, gin.H{
		"connected": h.orbit.IsConfigured() || (h.zovo != nil && h.zovo.IsConfigured()),
		"plans":     plans,
	})
}

func (h *RedeemHandler) CheckCDK(c *gin.Context) {
	code := strings.TrimSpace(c.Query("code"))
	res, err := h.redeem.CheckCDKInfo(c.Request.Context(), code)
	if err != nil {
		errJSON(c, http.StatusBadRequest, err.Error())
		return
	}
	okJSON(c, res)
}

func (h *RedeemHandler) Submit(c *gin.Context) {
	var in service.SubmitRedeemInput
	if err := c.ShouldBindJSON(&in); err != nil {
		errJSON(c, http.StatusBadRequest, "提交参数格式错误，请确认凭据格式正确")
		return
	}
	dto, err := h.redeem.SubmitRedemption(c.Request.Context(), in, c.ClientIP())
	if err != nil {
		errJSON(c, http.StatusBadRequest, sanitizeGuestRedeemError("", err.Error()))
		return
	}
	okJSON(c, h.toPublicDTO(dto, true))
}

func (h *RedeemHandler) GetOrderStatus(c *gin.Context) {
	orderNo := strings.TrimSpace(c.Param("orderNo"))
	if orderNo == "" {
		errJSON(c, http.StatusBadRequest, "缺少订单号")
		return
	}
	if !crypto.VerifyRedeemAccessToken(h.cfg.MasterKey, orderNo, h.extractRedeemToken(c)) {
		errJSON(c, http.StatusForbidden, "查询凭证无效或缺失，请通过「查询状态」重新核验")
		return
	}
	dto, err := h.redeem.PollRedemption(c.Request.Context(), orderNo)
	if err != nil {
		errJSON(c, http.StatusNotFound, err.Error())
		return
	}
	okJSON(c, h.toPublicDTO(dto, false))
}

func (h *RedeemHandler) Lookup(c *gin.Context) {
	var req struct {
		OrderNo string `json:"order_no"`
		CDKCode string `json:"cdk_code"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		errJSON(c, http.StatusBadRequest, "查询参数错误")
		return
	}
	if strings.TrimSpace(req.CDKCode) != "" {
		dto, err := h.redeem.LookupByCDK(c.Request.Context(), req.CDKCode)
		if err != nil {
			errJSON(c, http.StatusNotFound, err.Error())
			return
		}
		okJSON(c, h.toPublicDTO(dto, true))
		return
	}
	if strings.TrimSpace(req.OrderNo) != "" {
		dto, err := h.redeem.PollRedemption(c.Request.Context(), req.OrderNo)
		if err != nil {
			errJSON(c, http.StatusNotFound, err.Error())
			return
		}
		okJSON(c, h.toPublicDTO(dto, true))
		return
	}
	errJSON(c, http.StatusBadRequest, "请输入订单号或卡密进行查询")
}

func (h *RedeemHandler) GetCaptchaParams(c *gin.Context) {
	orderNo := strings.TrimSpace(c.Param("orderNo"))
	if orderNo == "" {
		errJSON(c, http.StatusBadRequest, "缺少订单号")
		return
	}
	if !crypto.VerifyRedeemAccessToken(h.cfg.MasterKey, orderNo, h.extractRedeemToken(c)) {
		errJSON(c, http.StatusForbidden, "验证凭证无效或已失效")
		return
	}
	params, err := h.redeem.GetZovoCaptchaParams(c.Request.Context(), orderNo)
	if err != nil {
		errJSON(c, http.StatusBadRequest, sanitizeGuestRedeemError("", err.Error()))
		return
	}
	okJSON(c, params)
}

func (h *RedeemHandler) CompleteCaptcha(c *gin.Context) {
	orderNo := strings.TrimSpace(c.Param("orderNo"))
	if orderNo == "" {
		errJSON(c, http.StatusBadRequest, "缺少订单号")
		return
	}
	if !crypto.VerifyRedeemAccessToken(h.cfg.MasterKey, orderNo, h.extractRedeemToken(c)) {
		errJSON(c, http.StatusForbidden, "验证凭证无效或已失效")
		return
	}
	res, err := h.redeem.CompleteZovoCaptcha(c.Request.Context(), orderNo)
	if err != nil {
		errJSON(c, http.StatusBadRequest, sanitizeGuestRedeemError("", err.Error()))
		return
	}
	okJSON(c, res)
}

// CheckPromo handles zero-cost read-only half-price promo eligibility checks for ChatGPT / Grok.
// Credentials are used strictly in memory and never persisted or logged.
func (h *RedeemHandler) CheckPromo(c *gin.Context) {
	var req struct {
		Product     string          `json:"product"`
		SessionJSON json.RawMessage `json:"session_json"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || len(req.SessionJSON) == 0 {
		errJSON(c, http.StatusBadRequest, "请粘贴完整的账号登录凭据后再检测")
		return
	}
	prod := strings.TrimSpace(req.Product)
	if prod == "" {
		prod = "gpt"
	}
	res, err := h.redeem.CheckPromoEligibility(c.Request.Context(), prod, req.SessionJSON)
	if err != nil {
		errJSON(c, http.StatusBadRequest, sanitizeGuestRedeemError("", err.Error()))
		return
	}
	okJSON(c, res)
}
