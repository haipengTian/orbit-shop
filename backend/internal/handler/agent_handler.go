package handler

import (
	"bytes"
	"encoding/csv"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/shopspring/decimal"
	"gorm.io/gorm"

	"orbit-shop/backend/internal/config"
	"orbit-shop/backend/internal/crypto"
	"orbit-shop/backend/internal/model"
	"orbit-shop/backend/internal/payment"
	"orbit-shop/backend/internal/service"
)

const (
	AgentCookieName = "orbit_agent_session"
	CtxAgentKey     = "agent_account"
)

type AgentHandler struct {
	db           *gorm.DB
	cfg          *config.Config
	shop         *service.ShopService
	payMgr       *payment.Manager
	loginLockout *LoginLockout
}

func NewAgentHandler(db *gorm.DB, cfg *config.Config, shop *service.ShopService, payMgr *payment.Manager) *AgentHandler {
	return &AgentHandler{
		db:           db,
		cfg:          cfg,
		shop:         shop,
		payMgr:       payMgr,
		loginLockout: NewLoginLockout(),
	}
}

func AgentAuthMiddleware(db *gorm.DB) gin.HandlerFunc {
	return func(c *gin.Context) {
		rawToken, err := c.Cookie(AgentCookieName)
		if err != nil || strings.TrimSpace(rawToken) == "" {
			errJSON(c, http.StatusUnauthorized, "请先输入代理通行口令登录")
			c.Abort()
			return
		}
		var sess model.AgentSession
		if err := db.Where("token_hash = ? AND expires_at > ?", hashSessionToken(rawToken), time.Now().UTC()).First(&sess).Error; err != nil {
			errJSON(c, http.StatusUnauthorized, "代理会话已失效，请重新验证口令")
			c.Abort()
			return
		}
		var agent model.AgentAccount
		if err := db.Where("id = ? AND enabled = ?", sess.AgentID, true).First(&agent).Error; err != nil {
			errJSON(c, http.StatusUnauthorized, "该代理权限已被停用，请联系管理员")
			c.Abort()
			return
		}
		c.Set(CtxAgentKey, &agent)
		c.Next()
	}
}

func currentAgent(c *gin.Context) *model.AgentAccount {
	if v, ok := c.Get(CtxAgentKey); ok {
		if a, ok := v.(*model.AgentAccount); ok {
			return a
		}
	}
	return nil
}

type agentPublicProfile struct {
	ID              uint   `json:"id"`
	Name            string `json:"name"`
	TierName        string `json:"tier_name"`
	DiscountPercent string `json:"discount_percent"`
	Contact         string `json:"contact"`
}

func toAgentProfile(a *model.AgentAccount) agentPublicProfile {
	return agentPublicProfile{
		ID:              a.ID,
		Name:            a.Name,
		TierName:        a.TierName,
		DiscountPercent: a.DiscountPercent,
		Contact:         a.Contact,
	}
}

func (h *AgentHandler) Login(c *gin.Context) {
	var req struct {
		Code string `json:"code"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Code) == "" {
		errJSON(c, http.StatusBadRequest, "请输入有效的代理口令")
		return
	}
	ipKey := "agent_ip:" + c.ClientIP()
	if locked, remain := h.loginLockout.IsLocked(ipKey); locked {
		errJSON(c, http.StatusTooManyRequests, fmt.Sprintf("口令错误次数过多，请 %d 分钟后再试", int(remain.Minutes())+1))
		return
	}

	code := strings.ToUpper(strings.TrimSpace(req.Code))
	var agent model.AgentAccount
	if err := h.db.Where("code = ?", code).First(&agent).Error; err != nil {
		h.loginLockout.RecordFailure(ipKey)
		errJSON(c, http.StatusUnauthorized, "代理口令无效，请核对后重试")
		return
	}
	if !agent.Enabled {
		errJSON(c, http.StatusForbidden, "该代理通行口令已被管理员停用")
		return
	}
	h.loginLockout.Reset(ipKey)

	rawToken, err := crypto.GenerateRandomToken(32)
	if err != nil {
		errJSON(c, http.StatusInternalServerError, "创建代理会话失败")
		return
	}
	expiresAt := time.Now().UTC().Add(7 * 24 * time.Hour)
	if err := h.db.Create(&model.AgentSession{
		TokenHash: hashSessionToken(rawToken),
		AgentID:   agent.ID,
		IP:        c.ClientIP(),
		UserAgent: c.GetHeader("User-Agent"),
		ExpiresAt: expiresAt,
	}).Error; err != nil {
		errJSON(c, http.StatusInternalServerError, "保存代理会话失败")
		return
	}
	now := time.Now().UTC()
	_ = h.db.Model(&agent).Update("last_login_at", &now).Error

	c.SetSameSite(http.SameSiteLaxMode)
	c.SetCookie(AgentCookieName, rawToken, 7*86400, "/", "", h.cfg.CookieSecure, true)
	okJSON(c, gin.H{"agent": toAgentProfile(&agent)})
}

func (h *AgentHandler) Logout(c *gin.Context) {
	if token, err := c.Cookie(AgentCookieName); err == nil && token != "" {
		_ = h.db.Where("token_hash = ?", hashSessionToken(token)).Delete(&model.AgentSession{}).Error
	}
	c.SetCookie(AgentCookieName, "", -1, "/", "", h.cfg.CookieSecure, true)
	okJSON(c, gin.H{"logged_out": true})
}

func (h *AgentHandler) Me(c *gin.Context) {
	agent := currentAgent(c)
	if agent == nil {
		errJSON(c, http.StatusUnauthorized, "未登录")
		return
	}
	okJSON(c, gin.H{"agent": toAgentProfile(agent)})
}

func (h *AgentHandler) ListProducts(c *gin.Context) {
	agent := currentAgent(c)
	list, err := h.shop.ListAgentProducts(c.Request.Context(), agent, c.Query("category"), c.Query("search"))
	if err != nil {
		errJSON(c, http.StatusInternalServerError, "加载代理报价失败")
		return
	}
	okJSON(c, gin.H{"agent": toAgentProfile(agent), "list": list})
}

func (h *AgentHandler) ExportProductsCSV(c *gin.Context) {
	agent := currentAgent(c)
	list, err := h.shop.ListAgentProducts(c.Request.Context(), agent, c.Query("category"), c.Query("search"))
	if err != nil {
		errJSON(c, http.StatusInternalServerError, "导出报价失败")
		return
	}

	var buf bytes.Buffer
	buf.Write([]byte{0xEF, 0xBB, 0xBF}) // UTF-8 BOM for direct Excel Chinese support
	w := csv.NewWriter(&buf)
	_ = w.Write([]string{"分类", "商品名称", "档位", "代理拿货价(CNY)", "官方零售价(CNY)", "单笔建议毛利(CNY)", "毛利率(%)", "定价方式", "库存状态"})
	for _, p := range list {
		stockText := "现货充足"
		if p.StockMode != "auto_generate" && p.FulfillmentType != "proxy_ip" {
			if p.Stock > 0 {
				stockText = fmt.Sprintf("余 %d 枚", p.Stock)
			} else {
				stockText = "暂时缺货"
			}
		}
		modeText := "等级折扣"
		if p.PricingMode == "fixed" {
			modeText = "单品专享价"
		}
		_ = w.Write([]string{
			p.Category, p.Title, p.PlanBadge, p.AgentPriceCNY, p.RetailPriceCNY, p.ProfitCNY, p.MarginPercent + "%", modeText, stockText,
		})
	}
	w.Flush()
	c.Header("Content-Disposition", `attachment; filename="guapi-agent-prices-`+time.Now().Format("20060102")+`.csv"`)
	c.Data(http.StatusOK, "text/csv; charset=utf-8", buf.Bytes())
}

func (h *AgentHandler) ListPaymentChannels(c *gin.Context) {
	list, err := h.payMgr.ListEnabledPublic()
	if err != nil {
		errJSON(c, http.StatusInternalServerError, "获取支付方式失败")
		return
	}
	okJSON(c, gin.H{"list": list})
}

func (h *AgentHandler) CreateOrder(c *gin.Context) {
	agent := currentAgent(c)
	var in service.CreateOrderInput
	if err := c.ShouldBindJSON(&in); err != nil {
		errJSON(c, http.StatusBadRequest, "下单参数格式错误")
		return
	}
	in.Agent = agent
	res, err := h.shop.CreateOrder(c.Request.Context(), in, c.ClientIP())
	if err != nil {
		errJSON(c, http.StatusBadRequest, err.Error())
		return
	}
	okJSON(c, res)
}

func (h *AgentHandler) ListOrders(c *gin.Context) {
	agent := currentAgent(c)
	var orders []model.ShopOrder
	h.db.Where("agent_id = ?", agent.ID).Order("id DESC").Limit(100).Find(&orders)

	orderIDs := make([]uint, 0, len(orders))
	for _, o := range orders {
		orderIDs = append(orderIDs, o.ID)
	}
	cdkMap := map[uint][]string{}
	proxyMap := map[uint][]model.ProxyOrderItem{}
	if len(orderIDs) > 0 {
		var cdks []model.CDKCode
		h.db.Where("shop_order_id IN ?", orderIDs).Order("id ASC").Find(&cdks)
		for _, k := range cdks {
			if k.ShopOrderID != nil {
				cdkMap[*k.ShopOrderID] = append(cdkMap[*k.ShopOrderID], k.Code)
			}
		}
		var proxies []model.ProxyOrderItem
		h.db.Where("shop_order_id IN ?", orderIDs).Order("id ASC").Find(&proxies)
		for _, px := range proxies {
			proxyMap[px.ShopOrderID] = append(proxyMap[px.ShopOrderID], px)
		}
	}

	type agentOrderRow struct {
		Order      model.ShopOrder        `json:"order"`
		CDKs       []string               `json:"cdks"`
		ProxyItems []model.ProxyOrderItem `json:"proxy_items,omitempty"`
	}
	out := make([]agentOrderRow, 0, len(orders))
	for _, o := range orders {
		var cdks []string
		var proxies []model.ProxyOrderItem
		if o.Status == "delivered" || o.Status == "paid" {
			cdks = cdkMap[o.ID]
			proxies = proxyMap[o.ID]
		}
		if cdks == nil {
			cdks = []string{}
		}
		out = append(out, agentOrderRow{
			Order:      o,
			CDKs:       cdks,
			ProxyItems: proxies,
		})
	}
	okJSON(c, gin.H{"list": out})
}

// =========================================================================
// Admin CRUD for Agent Accounts (/api/v1/admin/agents)
// =========================================================================

func (h *AdminHandler) ListAgents(c *gin.Context) {
	var agents []model.AgentAccount
	h.db.Order("id DESC").Find(&agents)

	type aggRow struct {
		AgentID    uint
		OrderCount int64
		TotalGMV   float64
	}
	statsMap := map[uint]aggRow{}
	if len(agents) > 0 {
		var orders []model.ShopOrder
		h.db.Where("agent_id IS NOT NULL AND status IN ?", []string{"paid", "delivered"}).Find(&orders)
		for _, o := range orders {
			if o.AgentID == nil {
				continue
			}
			st := statsMap[*o.AgentID]
			st.AgentID = *o.AgentID
			st.OrderCount++
			if d, err := decimal.NewFromString(o.TotalAmount); err == nil {
				f, _ := d.Float64()
				st.TotalGMV += f
			}
			statsMap[*o.AgentID] = st
		}
	}

	type item struct {
		model.AgentAccount
		OrderCount int64  `json:"order_count"`
		TotalGMV   string `json:"total_gmv"`
	}
	out := make([]item, 0, len(agents))
	for _, a := range agents {
		st := statsMap[a.ID]
		out = append(out, item{
			AgentAccount: a,
			OrderCount:   st.OrderCount,
			TotalGMV:     fmt.Sprintf("%.2f", st.TotalGMV),
		})
	}
	okJSON(c, gin.H{"list": out})
}

func (h *AdminHandler) UpsertAgent(c *gin.Context) {
	var in struct {
		Name            string `json:"name"`
		Code            string `json:"code"`
		TierName        string `json:"tier_name"`
		DiscountPercent string `json:"discount_percent"`
		Contact         string `json:"contact"`
		Note            string `json:"note"`
		Enabled         bool   `json:"enabled"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		errJSON(c, http.StatusBadRequest, "代理参数格式无效")
		return
	}
	name := strings.TrimSpace(in.Name)
	if name == "" {
		errJSON(c, http.StatusBadRequest, "请填写代理名称 / 昵称")
		return
	}
	code := strings.ToUpper(strings.TrimSpace(in.Code))
	if code == "" {
		gen, err := crypto.GenerateCDK("AG")
		if err != nil {
			errJSON(c, http.StatusInternalServerError, "生成代理口令失败")
			return
		}
		code = gen
	}
	if len(code) < 4 || len(code) > 64 {
		errJSON(c, http.StatusBadRequest, "代理口令长度需在 4–64 位之间")
		return
	}
	tier := strings.TrimSpace(in.TierName)
	if tier == "" {
		tier = "金牌代理"
	}
	discStr := strings.TrimSpace(in.DiscountPercent)
	if discStr == "" {
		discStr = "85"
	}
	discDec, err := decimal.NewFromString(discStr)
	if err != nil || discDec.LessThan(decimal.NewFromInt(10)) || discDec.GreaterThan(decimal.NewFromInt(100)) {
		errJSON(c, http.StatusBadRequest, "代理默认折扣需在 10–100 之间（如 85 代表 8.5 折）")
		return
	}

	record := model.AgentAccount{
		Name:            name,
		Code:            code,
		TierName:        tier,
		DiscountPercent: discDec.String(),
		Contact:         strings.TrimSpace(in.Contact),
		Note:            strings.TrimSpace(in.Note),
		Enabled:         in.Enabled,
	}

	if idParam := c.Param("id"); idParam != "" {
		id, _ := strconv.Atoi(idParam)
		record.ID = uint(id)
		if err := h.db.Model(&model.AgentAccount{}).Where("id = ?", record.ID).
			Select("name", "code", "tier_name", "discount_percent", "contact", "note", "enabled").
			Updates(&record).Error; err != nil {
			errJSON(c, http.StatusBadRequest, "更新代理失败（口令可能与其他代理重复）")
			return
		}
		if !record.Enabled {
			_ = h.db.Where("agent_id = ?", record.ID).Delete(&model.AgentSession{}).Error
		}
		writeAuditLog(h.db, c, "agent.update", "agent_account", idParam, gin.H{"name": name, "tier": tier, "discount_percent": record.DiscountPercent, "enabled": record.Enabled})
		okJSON(c, record)
		return
	}

	if err := h.db.Create(&record).Error; err != nil {
		errJSON(c, http.StatusBadRequest, "创建代理失败（该口令已被使用）")
		return
	}
	writeAuditLog(h.db, c, "agent.create", "agent_account", strconv.Itoa(int(record.ID)), gin.H{"name": name, "tier": tier, "discount_percent": record.DiscountPercent})
	okJSON(c, record)
}

func (h *AdminHandler) DeleteAgent(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	if id <= 0 {
		errJSON(c, http.StatusBadRequest, "无效代理 ID")
		return
	}
	_ = h.db.Where("agent_id = ?", id).Delete(&model.AgentSession{}).Error
	_ = h.db.Delete(&model.AgentAccount{}, id).Error
	writeAuditLog(h.db, c, "agent.delete", "agent_account", c.Param("id"), nil)
	okJSON(c, gin.H{"deleted": true})
}
