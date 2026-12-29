package handler

import (
	"encoding/json"
	"fmt"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/shopspring/decimal"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"orbit-shop/backend/internal/config"
	"orbit-shop/backend/internal/crypto"
	"orbit-shop/backend/internal/model"
	"orbit-shop/backend/internal/notify"
	"orbit-shop/backend/internal/orbitcard"
	"orbit-shop/backend/internal/service"
	"orbit-shop/backend/internal/zovocard"
)

type AdminHandler struct {
	db           *gorm.DB
	cfg          *config.Config
	orbit        *orbitcard.Client
	zovo         *zovocard.Client
	shop         *service.ShopService
	redeem       *service.RedeemService
	notifyMgr    *notify.Manager
	loginLockout *LoginLockout
}

func NewAdminHandler(db *gorm.DB, cfg *config.Config, orbit *orbitcard.Client, zovo *zovocard.Client, shop *service.ShopService, redeem *service.RedeemService, notifyMgr *notify.Manager) *AdminHandler {
	return &AdminHandler{
		db:           db,
		cfg:          cfg,
		orbit:        orbit,
		zovo:         zovo,
		shop:         shop,
		redeem:       redeem,
		notifyMgr:    notifyMgr,
		loginLockout: NewLoginLockout(),
	}
}

// --- Auth ---

func (h *AdminHandler) Login(c *gin.Context) {
	var req struct {
		Username string `json:"username"`
		Password string `json:"password"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		errJSON(c, http.StatusBadRequest, "请输入用户名和密码")
		return
	}
	uname := strings.TrimSpace(req.Username)
	if locked, remain := h.loginLockout.IsLocked(uname); locked {
		errJSON(c, http.StatusTooManyRequests, fmt.Sprintf("连续登录失败过多，请 %d 分钟后重试", int(remain.Minutes())+1))
		return
	}
	var user model.AdminUser
	if err := h.db.Where("username = ? AND disabled = ?", uname, false).First(&user).Error; err != nil {
		h.loginLockout.RecordFailure(uname)
		errJSON(c, http.StatusUnauthorized, "用户名或密码错误")
		return
	}
	if !crypto.VerifyPassword(user.PasswordHash, req.Password) {
		h.loginLockout.RecordFailure(uname)
		errJSON(c, http.StatusUnauthorized, "用户名或密码错误")
		return
	}
	h.loginLockout.Reset(uname)

	rawToken, err := crypto.GenerateRandomToken(32)
	if err != nil {
		errJSON(c, http.StatusInternalServerError, "创建会话失败")
		return
	}
	expiresAt := time.Now().UTC().Add(24 * time.Hour)
	if err := h.db.Create(&model.AdminSession{
		TokenHash: hashSessionToken(rawToken),
		AdminID:   user.ID,
		IP:        c.ClientIP(),
		UserAgent: c.GetHeader("User-Agent"),
		ExpiresAt: expiresAt,
	}).Error; err != nil {
		errJSON(c, http.StatusInternalServerError, "保存会话失败")
		return
	}
	now := time.Now().UTC()
	_ = h.db.Model(&user).Update("last_login_at", &now).Error

	c.SetSameSite(http.SameSiteLaxMode)
	c.SetCookie(AdminCookieName, rawToken, 86400, "/", "", h.cfg.CookieSecure, true)
	okJSON(c, gin.H{"user": user})
}

func (h *AdminHandler) Logout(c *gin.Context) {
	if token, err := c.Cookie(AdminCookieName); err == nil && token != "" {
		_ = h.db.Where("token_hash = ?", hashSessionToken(token)).Delete(&model.AdminSession{}).Error
	}
	c.SetCookie(AdminCookieName, "", -1, "/", "", h.cfg.CookieSecure, true)
	okJSON(c, gin.H{"logged_out": true})
}

func (h *AdminHandler) Me(c *gin.Context) {
	okJSON(c, gin.H{"user": currentAdmin(c)})
}

func (h *AdminHandler) ChangePassword(c *gin.Context) {
	var req struct {
		OldPassword string `json:"old_password"`
		NewPassword string `json:"new_password"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || len(req.NewPassword) < 8 {
		errJSON(c, http.StatusBadRequest, "新密码至少需要 8 位")
		return
	}
	u := currentAdmin(c)
	if !crypto.VerifyPassword(u.PasswordHash, req.OldPassword) {
		errJSON(c, http.StatusBadRequest, "当前密码不正确")
		return
	}
	hash, err := crypto.HashPassword(req.NewPassword)
	if err != nil {
		errJSON(c, http.StatusInternalServerError, "密码加密失败")
		return
	}
	_ = h.db.Model(u).Update("password_hash", hash).Error
	// Revoke all other admin sessions on password change
	if curTok, err := c.Cookie(AdminCookieName); err == nil && curTok != "" {
		_ = h.db.Where("admin_id = ? AND token_hash != ?", u.ID, hashSessionToken(curTok)).Delete(&model.AdminSession{}).Error
	} else {
		_ = h.db.Where("admin_id = ?", u.ID).Delete(&model.AdminSession{}).Error
	}
	writeAuditLog(h.db, c, "admin.change_password", "admin_user", strconv.Itoa(int(u.ID)), nil)
	okJSON(c, gin.H{"updated": true})
}

// --- Dashboard Overview ---

func (h *AdminHandler) DashboardOverview(c *gin.Context) {
	var (
		totalOrders      int64
		deliveredOrders  int64
		availableCDKs    int64
		usedCDKs         int64
		activePoolCards  int64
		totalRedemptions int64
		succeededRedeems int64
	)
	h.db.Model(&model.ShopOrder{}).Count(&totalOrders)
	h.db.Model(&model.ShopOrder{}).Where("status = ?", "delivered").Count(&deliveredOrders)
	h.db.Model(&model.CDKCode{}).Where("status = ?", "available").Count(&availableCDKs)
	h.db.Model(&model.CDKCode{}).Where("status = ?", "used").Count(&usedCDKs)
	h.db.Model(&model.CardPoolItem{}).Where("status = ? AND usage_count < max_usage", "active").Count(&activePoolCards)
	h.db.Model(&model.RedemptionOrder{}).Count(&totalRedemptions)
	h.db.Model(&model.RedemptionOrder{}).Where("status = ?", "succeeded").Count(&succeededRedeems)

	var paidOrders []model.ShopOrder
	h.db.Where("status IN ?", []string{"paid", "delivered"}).Find(&paidOrders)
	var allProds []model.Product
	h.db.Unscoped().Find(&allProds)
	prodCostMap := make(map[uint]decimal.Decimal, len(allProds))
	for _, p := range allProds {
		if d, err := decimal.NewFromString(strings.TrimSpace(p.CostCNY)); err == nil && d.GreaterThan(decimal.Zero) {
			prodCostMap[p.ID] = d
		}
	}
	revenue := decimal.Zero
	totalCost := decimal.Zero
	for _, o := range paidOrders {
		if d, err := decimal.NewFromString(o.TotalAmount); err == nil {
			revenue = revenue.Add(d)
		}
		if strings.TrimSpace(o.TotalCostCNY) != "" {
			if c, err := decimal.NewFromString(strings.TrimSpace(o.TotalCostCNY)); err == nil {
				totalCost = totalCost.Add(c)
				continue
			}
		}
		if unitC, ok := prodCostMap[o.ProductID]; ok {
			totalCost = totalCost.Add(unitC.Mul(decimal.NewFromInt(int64(o.Quantity))))
		}
	}
	totalProfit := revenue.Sub(totalCost)

	var balance *orbitcard.AccountBalance
	var balanceErr string
	if h.orbit.IsConfigured() {
		b, err := h.orbit.GetAccountBalance(c.Request.Context())
		if err != nil {
			balanceErr = err.Error()
		} else {
			balance = b
		}
	} else {
		balanceErr = "未配置 ORBITCARD_API_KEY / ORBITCARD_API_SECRET"
	}

	// Build 7-day trend series for Recharts
	type dayPoint struct {
		Date        string  `json:"date"`
		Orders      int64   `json:"orders"`
		Redemptions int64   `json:"redemptions"`
		Revenue     float64 `json:"revenue"`
	}
	trend := make([]dayPoint, 0, 7)
	now := time.Now().UTC()
	for i := 6; i >= 0; i-- {
		dayStart := time.Date(now.Year(), now.Month(), now.Day()-i, 0, 0, 0, 0, time.UTC)
		dayEnd := dayStart.Add(24 * time.Hour)
		var oCnt, rCnt int64
		var dayOrders []model.ShopOrder
		h.db.Model(&model.ShopOrder{}).Where("status IN ? AND created_at >= ? AND created_at < ?", []string{"paid", "delivered"}, dayStart, dayEnd).Find(&dayOrders)
		oCnt = int64(len(dayOrders))
		dayRev := decimal.Zero
		for _, o := range dayOrders {
			if d, err := decimal.NewFromString(o.TotalAmount); err == nil {
				dayRev = dayRev.Add(d)
			}
		}
		h.db.Model(&model.RedemptionOrder{}).Where("created_at >= ? AND created_at < ?", dayStart, dayEnd).Count(&rCnt)
		f, _ := dayRev.Float64()
		trend = append(trend, dayPoint{
			Date:        dayStart.Format("01-02"),
			Orders:      oCnt,
			Redemptions: rCnt,
			Revenue:     f,
		})
	}

	var zovoBal *zovocard.AccountBalance
	var zovoErr string
	if h.zovo != nil && h.zovo.IsConfigured() {
		zb, err := h.zovo.GetBalance(c.Request.Context())
		if err != nil {
			zovoErr = err.Error()
		} else {
			zovoBal = zb
		}
	}

	okJSON(c, gin.H{
		"orbit_configured": h.orbit.IsConfigured(),
		"orbit_balance":    balance,
		"orbit_error":      balanceErr,
		"zovo_configured":  h.zovo != nil && h.zovo.IsConfigured(),
		"zovo_env":         func() string { if h.zovo != nil { return h.zovo.ActiveEnv() }; return "sandbox" }(),
		"zovo_balance":     zovoBal,
		"zovo_error":       zovoErr,
		"metrics": gin.H{
			"total_orders":       totalOrders,
			"delivered_orders":   deliveredOrders,
			"total_revenue_cny":  revenue.StringFixed(2),
			"total_cost_cny":     totalCost.StringFixed(2),
			"total_profit_cny":   totalProfit.StringFixed(2),
			"available_cdks":     availableCDKs,
			"used_cdks":          usedCDKs,
			"active_pool_cards":  activePoolCards,
			"total_redemptions":  totalRedemptions,
			"succeeded_redeems":  succeededRedeems,
		},
		"trend": trend,
	})
}

// --- Orbitcard Proxies & Operations ---

func (h *AdminHandler) OrbitBalance(c *gin.Context) {
	if !h.orbit.IsConfigured() {
		errJSON(c, http.StatusServiceUnavailable, "Orbitcard API 密钥尚未配置")
		return
	}
	b, err := h.orbit.GetAccountBalance(c.Request.Context())
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	okJSON(c, b)
}

func (h *AdminHandler) OrbitProductCodes(c *gin.Context) {
	if !h.orbit.IsConfigured() {
		errJSON(c, http.StatusServiceUnavailable, "Orbitcard API 密钥尚未配置")
		return
	}
	res, err := h.orbit.GetProductCode(c.Request.Context())
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	okJSON(c, res)
}

func (h *AdminHandler) OrbitCardList(c *gin.Context) {
	if !h.orbit.IsConfigured() {
		okJSON(c, gin.H{"configured": false, "list": []any{}, "total": 0, "page": 1, "page_size": 20})
		return
	}
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	cardID, _ := strconv.ParseInt(c.Query("card_id"), 10, 64)
	raw, err := h.orbit.GetCardList(c.Request.Context(), orbitcard.CardListRequest{
		Page:        page,
		PageSize:    pageSize,
		Status:      c.Query("status"),
		ProductCode: c.Query("product_code"),
		CardID:      cardID,
		Search:      c.Query("search"),
		StartTime:   c.Query("start_time"),
		EndTime:     c.Query("end_time"),
	})
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	c.Data(http.StatusOK, "application/json", []byte(`{"code":0,"msg":"ok","data":`+string(raw)+`}`))
}

func (h *AdminHandler) OrbitCardDetail(c *gin.Context) {
	cardID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || cardID <= 0 {
		errJSON(c, http.StatusBadRequest, "无效卡 ID")
		return
	}
	var req struct {
		RevealSensitive bool `json:"reveal_sensitive"`
	}
	_ = c.ShouldBindJSON(&req)
	raw, err := h.orbit.CardDetail(c.Request.Context(), orbitcard.CardDetailRequest{
		CardID:          cardID,
		RevealSensitive: req.RevealSensitive,
	})
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	if req.RevealSensitive {
		writeAuditLog(h.db, c, "orbit.card_reveal_sensitive", "orbit_card", strconv.FormatInt(cardID, 10), gin.H{"reveal_sensitive": true})
	}
	c.Data(http.StatusOK, "application/json", []byte(`{"code":0,"msg":"ok","data":`+string(raw)+`}`))
}

func (h *AdminHandler) OrbitOpenCard(c *gin.Context) {
	var req struct {
		ProductCode string `json:"product_code"`
		Amount      string `json:"amount"`
		SingleUse   *bool  `json:"single_use"`
		MaxUsage    int    `json:"max_usage"`
		Note        string `json:"note"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || req.ProductCode == "" || req.Amount == "" {
		errJSON(c, http.StatusBadRequest, "请提供 product_code 和 amount")
		return
	}
	maxUsage := req.MaxUsage
	if maxUsage < 1 {
		if req.SingleUse != nil && *req.SingleUse {
			maxUsage = 1
		} else {
			maxUsage = 3
		}
	}
	openOrder, err := h.redeem.OpenCardWithPersistence(c.Request.Context(), req.ProductCode, req.Amount, maxUsage, req.Note)
	writeAuditLog(h.db, c, "orbit.create_card", "card_open_order", openOrder.LocalOrderNo, gin.H{
		"product_code": req.ProductCode, "amount": req.Amount, "max_usage": maxUsage, "status": openOrder.Status, "card_id": openOrder.OrbitCardID,
	})
	if err != nil && openOrder.Status != "waiting_confirmation" && openOrder.Status != "reconcile_required" {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	okJSON(c, openOrder)
}

func (h *AdminHandler) OrbitFreezeCard(c *gin.Context) {
	cardID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || cardID <= 0 {
		errJSON(c, http.StatusBadRequest, "无效卡 ID")
		return
	}
	var req struct {
		Status string `json:"status"` // ACTIVE | CANCELLED
	}
	if err := c.ShouldBindJSON(&req); err != nil || (req.Status != "ACTIVE" && req.Status != "CANCELLED") {
		errJSON(c, http.StatusBadRequest, "status 必须为 ACTIVE 或 CANCELLED")
		return
	}
	idem := "freeze-" + strconv.FormatInt(cardID, 10) + "-" + req.Status + "-" + strconv.FormatInt(time.Now().Unix(), 10)
	raw, err := h.orbit.FreezeCard(c.Request.Context(), orbitcard.FreezeCardRequest{CardID: cardID, Status: req.Status}, idem)
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	poolStatus := "active"
	if req.Status == "CANCELLED" {
		poolStatus = "frozen"
	}
	_ = h.db.Model(&model.CardPoolItem{}).Where("orbit_card_id = ?", cardID).Update("status", poolStatus).Error
	writeAuditLog(h.db, c, "orbit.freeze_card", "orbit_card", strconv.FormatInt(cardID, 10), gin.H{"status": req.Status})
	c.Data(http.StatusOK, "application/json", []byte(`{"code":0,"msg":"ok","data":`+string(raw)+`}`))
}

func (h *AdminHandler) OrbitDeleteCard(c *gin.Context) {
	cardID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || cardID <= 0 {
		errJSON(c, http.StatusBadRequest, "无效卡 ID")
		return
	}
	idem := "delete-" + strconv.FormatInt(cardID, 10) + "-" + strconv.FormatInt(time.Now().Unix(), 10)
	raw, err := h.orbit.DeleteCard(c.Request.Context(), orbitcard.DeleteCardRequest{CardID: cardID}, idem)
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	_ = h.db.Model(&model.CardPoolItem{}).Where("orbit_card_id = ?", cardID).Update("status", "deleted").Error
	writeAuditLog(h.db, c, "orbit.delete_card", "orbit_card", strconv.FormatInt(cardID, 10), nil)
	c.Data(http.StatusOK, "application/json", []byte(`{"code":0,"msg":"ok","data":`+string(raw)+`}`))
}

func (h *AdminHandler) OrbitFundCard(action string) gin.HandlerFunc {
	return func(c *gin.Context) {
		cardID, err := strconv.ParseInt(c.Param("id"), 10, 64)
		if err != nil || cardID <= 0 {
			errJSON(c, http.StatusBadRequest, "无效卡 ID")
			return
		}
		var req struct {
			Amount string `json:"amount"`
		}
		if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.Amount) == "" {
			errJSON(c, http.StatusBadRequest, "请提供有效金额字符串")
			return
		}
		if d, decErr := decimal.NewFromString(req.Amount); decErr != nil || d.LessThanOrEqual(decimal.Zero) {
			errJSON(c, http.StatusBadRequest, "金额必须为正数")
			return
		}
		idem := fmt.Sprintf("%s-%d-%d", action, cardID, time.Now().UnixNano())
		fundReq := orbitcard.CardFundRequest{CardID: cardID, Amount: req.Amount}
		var raw json.RawMessage
		if action == "recharge" {
			raw, err = h.orbit.RechargeCard(c.Request.Context(), fundReq, idem)
		} else {
			raw, err = h.orbit.RefundCard(c.Request.Context(), fundReq, idem)
		}
		if err != nil {
			errJSON(c, http.StatusBadGateway, err.Error())
			return
		}
		writeAuditLog(h.db, c, "orbit."+action+"_card", "orbit_card", strconv.FormatInt(cardID, 10), gin.H{"amount": req.Amount})
		c.Data(http.StatusOK, "application/json", []byte(`{"code":0,"msg":"ok","data":`+string(raw)+`}`))
	}
}

func (h *AdminHandler) OrbitTransactions(c *gin.Context) {
	if !h.orbit.IsConfigured() {
		okJSON(c, gin.H{"configured": false, "list": []any{}, "total": 0, "page": 1, "page_size": 20})
		return
	}
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	cardID, _ := strconv.ParseInt(c.Query("card_id"), 10, 64)
	raw, err := h.orbit.CardTransaction(c.Request.Context(), orbitcard.CardTransactionRequest{
		CardID:          cardID,
		Page:            page,
		PageSize:        pageSize,
		TransactionType: c.Query("transaction_type"),
		Status:          c.Query("status"),
		Merchant:        c.Query("merchant"),
		StartTime:       c.Query("start_time"),
		EndTime:         c.Query("end_time"),
	})
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	c.Data(http.StatusOK, "application/json", []byte(`{"code":0,"msg":"ok","data":`+string(raw)+`}`))
}

func (h *AdminHandler) OrbitCardFlow(c *gin.Context) {
	if !h.orbit.IsConfigured() {
		okJSON(c, gin.H{"configured": false, "list": []any{}, "total": 0, "page": 1, "page_size": 20})
		return
	}
	cardID, err := strconv.ParseInt(c.Query("card_id"), 10, 64)
	if err != nil || cardID <= 0 {
		errJSON(c, http.StatusBadRequest, "请提供 card_id")
		return
	}
	flowType := c.DefaultQuery("type", "recharge")
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	raw, err := h.orbit.GetCardFlow(c.Request.Context(), orbitcard.CardFlowRequest{
		CardID:   cardID,
		Type:     flowType,
		Page:     page,
		PageSize: pageSize,
	})
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	c.Data(http.StatusOK, "application/json", []byte(`{"code":0,"msg":"ok","data":`+string(raw)+`}`))
}

func (h *AdminHandler) OrbitSubscriptionPlans(c *gin.Context) {
	if !h.orbit.IsConfigured() {
		okJSON(c, gin.H{"configured": false, "enabled": false, "plans": []any{}})
		return
	}
	res, err := h.orbit.GetSubscriptionPlans(c.Request.Context(), c.DefaultQuery("service_code", "all"))
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	okJSON(c, res)
}

func (h *AdminHandler) OrbitSubscriptionRegions(c *gin.Context) {
	planType := strings.TrimSpace(c.Query("plan_type"))
	if planType == "" {
		errJSON(c, http.StatusBadRequest, "缺少 plan_type")
		return
	}
	res, err := h.orbit.GetSubscriptionPaymentRegions(c.Request.Context(), planType)
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	okJSON(c, res)
}

func (h *AdminHandler) OrbitSubscriptionList(c *gin.Context) {
	if !h.orbit.IsConfigured() {
		okJSON(c, gin.H{"configured": false, "items": []any{}, "total": 0, "page": 1, "page_size": 20})
		return
	}
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	res, err := h.orbit.GetSubscriptionList(c.Request.Context(), orbitcard.GetSubscriptionListRequest{
		Page:        page,
		PageSize:    pageSize,
		Status:      c.Query("status"),
		PlanType:    c.Query("plan_type"),
		ServiceCode: c.DefaultQuery("service_code", "all"),
	})
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	okJSON(c, res)
}

// --- Local Products CRUD ---

func (h *AdminHandler) ListProducts(c *gin.Context) {
	var list []model.Product
	h.db.Order("sort_order ASC, id ASC").Find(&list)
	type row struct {
		ProductID uint
		Cnt       int64
	}
	var rows []row
	h.db.Model(&model.CDKCode{}).Select("product_id, COUNT(*) as cnt").Where("status = ?", "available").Group("product_id").Scan(&rows)
	stockMap := map[uint]int64{}
	for _, r := range rows {
		stockMap[r.ProductID] = r.Cnt
	}
	type item struct {
		model.Product
		AvailableStock int64 `json:"available_stock"`
	}
	out := make([]item, 0, len(list))
	for _, p := range list {
		out = append(out, item{Product: p, AvailableStock: stockMap[p.ID]})
	}
	okJSON(c, gin.H{"list": out})
}

func (h *AdminHandler) UpsertProduct(c *gin.Context) {
	var in model.Product
	if err := c.ShouldBindJSON(&in); err != nil || strings.TrimSpace(in.Title) == "" || strings.TrimSpace(in.PlanType) == "" {
		errJSON(c, http.StatusBadRequest, "请填写商品标题、套餐标识和有效价格")
		return
	}
	in.PriceCNY = strings.TrimSpace(in.PriceCNY)
	if _, err := decimal.NewFromString(in.PriceCNY); err != nil {
		errJSON(c, http.StatusBadRequest, "商品价格必须为有效数字字符串")
		return
	}
	in.CostCNY = strings.TrimSpace(in.CostCNY)
	if in.CostCNY != "" {
		if d, err := decimal.NewFromString(in.CostCNY); err != nil || d.IsNegative() {
			errJSON(c, http.StatusBadRequest, "商品成本价必须为非负数字")
			return
		}
	}
	in.AgentPriceCNY = strings.TrimSpace(in.AgentPriceCNY)
	if in.AgentPriceCNY != "" {
		if d, err := decimal.NewFromString(in.AgentPriceCNY); err != nil || d.IsNegative() {
			errJSON(c, http.StatusBadRequest, "商品代理价必须为非负数字")
			return
		}
	}
	in.OriginalPriceCNY = strings.TrimSpace(in.OriginalPriceCNY)
	if in.OriginalPriceCNY != "" {
		if d, err := decimal.NewFromString(in.OriginalPriceCNY); err != nil || d.IsNegative() {
			errJSON(c, http.StatusBadRequest, "商品划线原价必须为非负数字")
			return
		}
	}
	if strings.TrimSpace(in.RequiredCardBalance) != "" {
		if d, err := decimal.NewFromString(strings.TrimSpace(in.RequiredCardBalance)); err != nil || d.IsNegative() {
			errJSON(c, http.StatusBadRequest, "单次订阅所需卡内最低余额必须为非负数字")
			return
		}
		in.RequiredCardBalance = strings.TrimSpace(in.RequiredCardBalance)
	}
	if strings.TrimSpace(in.MinRechargeAmount) != "" {
		if d, err := decimal.NewFromString(strings.TrimSpace(in.MinRechargeAmount)); err != nil || d.IsNegative() {
			errJSON(c, http.StatusBadRequest, "自动充卡最低单笔充值额必须为非负数字")
			return
		}
		in.MinRechargeAmount = strings.TrimSpace(in.MinRechargeAmount)
	}
	if in.CardMaxUsage < 1 {
		in.CardMaxUsage = 3
	}
	in.SingleUseCard = in.CardMaxUsage == 1
	if strings.TrimSpace(in.UpstreamProvider) == "" {
		in.UpstreamProvider = "orbitcard"
	}
	if strings.TrimSpace(in.FulfillmentType) == "" {
		in.FulfillmentType = "subscription"
	}
	if in.FulfillmentType == "proxy_ip" {
		in.UpstreamProvider = "zovocard"
		in.ShowInRedeem = false
		if strings.TrimSpace(in.PlanType) == "" {
			in.PlanType = in.ProxyPlanKey
		}
	}
	if strings.TrimSpace(in.Slug) == "" {
		in.Slug = strings.ToLower(strings.ReplaceAll(in.PlanType, " ", "-")) + "-" + strconv.FormatInt(time.Now().Unix()%10000, 10)
	}
	if idParam := c.Param("id"); idParam != "" {
		id, _ := strconv.Atoi(idParam)
		in.ID = uint(id)
		if err := h.db.Model(&model.Product{}).Where("id = ?", in.ID).Select("*").Omit("created_at", "sold_count").Updates(&in).Error; err != nil {
			errJSON(c, http.StatusBadRequest, "更新商品失败: "+err.Error())
			return
		}
		writeAuditLog(h.db, c, "product.update", "product", idParam, gin.H{"title": in.Title, "price_cny": in.PriceCNY})
		okJSON(c, in)
		return
	}
	if err := h.db.Create(&in).Error; err != nil {
		errJSON(c, http.StatusBadRequest, "创建商品失败: "+err.Error())
		return
	}
	writeAuditLog(h.db, c, "product.create", "product", strconv.Itoa(int(in.ID)), gin.H{"title": in.Title, "price_cny": in.PriceCNY})
	okJSON(c, in)
}

func (h *AdminHandler) DeleteProduct(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	if id <= 0 {
		errJSON(c, http.StatusBadRequest, "无效商品 ID")
		return
	}
	var prod model.Product
	if err := h.db.First(&prod, id).Error; err != nil {
		errJSON(c, http.StatusNotFound, "商品不存在或已删除")
		return
	}
	if err := h.db.Transaction(func(tx *gorm.DB) error {
		freedSlug := fmt.Sprintf("%s-del-%d", prod.Slug, time.Now().Unix())
		if len(freedSlug) > 64 {
			freedSlug = freedSlug[len(freedSlug)-64:]
		}
		if err := tx.Model(&prod).Updates(map[string]any{
			"enabled":        false,
			"show_in_redeem": false,
			"slug":           freedSlug,
		}).Error; err != nil {
			return err
		}
		return tx.Delete(&prod).Error
	}); err != nil {
		errJSON(c, http.StatusInternalServerError, "删除失败: "+err.Error())
		return
	}
	writeAuditLog(h.db, c, "product.delete", "product", c.Param("id"), gin.H{"title": prod.Title})
	okJSON(c, gin.H{"deleted": true})
}

func (h *AdminHandler) ToggleProductEnabled(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	if id <= 0 {
		errJSON(c, http.StatusBadRequest, "无效商品 ID")
		return
	}
	var req struct {
		Enabled bool `json:"enabled"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		errJSON(c, http.StatusBadRequest, "参数无效")
		return
	}
	if err := h.db.Model(&model.Product{}).Where("id = ?", id).Update("enabled", req.Enabled).Error; err != nil {
		errJSON(c, http.StatusInternalServerError, "更新上架状态失败")
		return
	}
	writeAuditLog(h.db, c, "product.toggle_enabled", "product", c.Param("id"), gin.H{"enabled": req.Enabled})
	okJSON(c, gin.H{"enabled": req.Enabled})
}

func (h *AdminHandler) PreviewAutoRoute(c *gin.Context) {
	var prod model.Product
	if pid, _ := strconv.Atoi(c.Query("product_id")); pid > 0 {
		if err := h.db.First(&prod, pid).Error; err != nil {
			errJSON(c, http.StatusNotFound, "商品不存在")
			return
		}
	} else {
		prod = model.Product{
			UpstreamProvider:    "auto",
			ServiceCode:         c.DefaultQuery("service_code", "chatgpt"),
			PlanType:            c.DefaultQuery("plan_type", "gpt-plus"),
			PaymentRegion:       c.DefaultQuery("payment_region", "PH"),
			CardMode:            c.DefaultQuery("card_mode", "pool_or_create"),
			OrbitProductCode:    c.Query("orbit_product_code"),
			ZovoProductCode:     c.Query("zovo_product_code"),
			InitialCardAmount:   c.DefaultQuery("initial_card_amount", "20.00"),
			RequiredCardBalance: c.Query("required_card_balance"),
			CardMaxUsage:        3,
			AutoRechargeCard:    true,
			MinRechargeAmount:   "10.00",
		}
		if mu, _ := strconv.Atoi(c.Query("card_max_usage")); mu >= 1 {
			prod.CardMaxUsage = mu
		}
	}
	decision := h.redeem.EvaluateAutoRoute(c.Request.Context(), &prod)
	okJSON(c, decision)
}

// --- CDK Management ---

func (h *AdminHandler) ListCDKs(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "50"))
	if page < 1 {
		page = 1
	}
	if pageSize < 1 || pageSize > 200 {
		pageSize = 50
	}
	q := h.db.Model(&model.CDKCode{}).Preload("Product")
	if status := c.Query("status"); status != "" && status != "all" {
		q = q.Where("status = ?", status)
	}
	if pid := c.Query("product_id"); pid != "" && pid != "all" {
		q = q.Where("product_id = ?", pid)
	}
	if search := strings.TrimSpace(c.Query("search")); search != "" {
		q = q.Where("code LIKE ? OR batch_no LIKE ? OR note LIKE ?", "%"+search+"%", "%"+search+"%", "%"+search+"%")
	}
	var total int64
	q.Count(&total)
	var list []model.CDKCode
	q.Order("id DESC").Offset((page - 1) * pageSize).Limit(pageSize).Find(&list)
	okJSON(c, gin.H{"list": list, "total": total, "page": page, "page_size": pageSize})
}

func (h *AdminHandler) GenerateCDKs(c *gin.Context) {
	var req struct {
		ProductID uint   `json:"product_id"`
		Quantity  int    `json:"quantity"`
		BatchNo   string `json:"batch_no"`
		Note      string `json:"note"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || req.ProductID == 0 || req.Quantity < 1 || req.Quantity > 500 {
		errJSON(c, http.StatusBadRequest, "请选择商品，单次生成数量 1–500")
		return
	}
	var prod model.Product
	if err := h.db.First(&prod, req.ProductID).Error; err != nil {
		errJSON(c, http.StatusNotFound, "商品不存在")
		return
	}
	batchNo := strings.TrimSpace(req.BatchNo)
	if batchNo == "" {
		batchNo = "BATCH-" + time.Now().UTC().Format("20060102-150405")
	}
	codes := make([]string, 0, req.Quantity)
	records := make([]model.CDKCode, 0, req.Quantity)
	for i := 0; i < req.Quantity; i++ {
		code, err := crypto.GenerateCDK(prod.CDKPrefix)
		if err != nil {
			errJSON(c, http.StatusInternalServerError, "生成随机卡密失败")
			return
		}
		codes = append(codes, code)
		records = append(records, model.CDKCode{
			Code:      code,
			ProductID: prod.ID,
			BatchNo:   batchNo,
			Status:    "available",
			Note:      req.Note,
		})
	}
	if err := h.db.Create(&records).Error; err != nil {
		errJSON(c, http.StatusInternalServerError, "保存卡密失败")
		return
	}
	writeAuditLog(h.db, c, "cdk.generate", "product", strconv.Itoa(int(prod.ID)), gin.H{"batch_no": batchNo, "quantity": req.Quantity})
	okJSON(c, gin.H{"batch_no": batchNo, "quantity": len(codes), "codes": codes})
}

func (h *AdminHandler) UpdateCDKStatus(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	var req struct {
		Status string `json:"status"` // available | void
	}
	if err := c.ShouldBindJSON(&req); err != nil || (req.Status != "available" && req.Status != "void") {
		errJSON(c, http.StatusBadRequest, "仅支持设置为 available 或 void")
		return
	}
	if err := h.db.Model(&model.CDKCode{}).Where("id = ?", id).Update("status", req.Status).Error; err != nil {
		errJSON(c, http.StatusInternalServerError, "更新卡密状态失败")
		return
	}
	writeAuditLog(h.db, c, "cdk.status_update", "cdk_code", c.Param("id"), gin.H{"status": req.Status})
	okJSON(c, gin.H{"updated": true})
}

// --- Card Pool Management ---

func (h *AdminHandler) ListCardPool(c *gin.Context) {
	provider := strings.TrimSpace(c.Query("provider"))
	q := h.db.Model(&model.CardPoolItem{})
	if provider != "" && provider != "all" {
		q = q.Where("upstream_provider = ?", provider)
	}
	var list []model.CardPoolItem
	q.Order("id DESC").Find(&list)
	var openOrders []model.CardOpenOrder
	h.db.Order("id DESC").Limit(30).Find(&openOrders)
	okJSON(c, gin.H{"pool": list, "open_orders": openOrders})
}

func (h *AdminHandler) AddCardToPool(c *gin.Context) {
	var req struct {
		UpstreamProvider string `json:"upstream_provider"`
		OrbitCardID      int64  `json:"orbit_card_id"`
		ProductCode      string `json:"product_code"`
		MaskedCardNo     string `json:"masked_card_no"`
		SingleUse        *bool  `json:"single_use"`
		MaxUsage         int    `json:"max_usage"`
		Note             string `json:"note"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || req.OrbitCardID <= 0 {
		errJSON(c, http.StatusBadRequest, "请提供有效的数字卡 ID")
		return
	}
	provider := strings.ToLower(strings.TrimSpace(req.UpstreamProvider))
	if provider != "zovocard" {
		provider = "orbitcard"
	}
	maxUse := req.MaxUsage
	if maxUse < 1 {
		if req.SingleUse != nil && *req.SingleUse {
			maxUse = 1
		} else {
			maxUse = 3
		}
	}
	singleUse := maxUse == 1
	now := time.Now().UTC()
	item := model.CardPoolItem{
		UpstreamProvider: provider,
		OrbitCardID:      req.OrbitCardID,
		ProductCode:      strings.TrimSpace(req.ProductCode),
		MaskedCardNo:     strings.TrimSpace(req.MaskedCardNo),
		Status:           "active",
		SingleUse:        singleUse,
		MaxUsage:         maxUse,
		Note:             strings.TrimSpace(req.Note),
		LastSyncedAt:     &now,
	}
	if err := h.db.Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "upstream_provider"}, {Name: "orbit_card_id"}},
		DoUpdates: clause.AssignmentColumns([]string{"product_code", "masked_card_no", "status", "single_use", "max_usage", "note", "last_synced_at"}),
	}).Create(&item).Error; err != nil {
		errJSON(c, http.StatusInternalServerError, "加入卡池失败")
		return
	}
	writeAuditLog(h.db, c, "card_pool.upsert", provider+"_card", strconv.FormatInt(req.OrbitCardID, 10), gin.H{"provider": provider, "single_use": singleUse, "max_usage": maxUse})
	okJSON(c, item)
}

func (h *AdminHandler) UpdateCardPoolItem(c *gin.Context) {
	id, err := strconv.Atoi(c.Param("id"))
	if err != nil || id <= 0 {
		errJSON(c, http.StatusBadRequest, "无效卡池记录 ID")
		return
	}
	var item model.CardPoolItem
	if err := h.db.First(&item, id).Error; err != nil {
		errJSON(c, http.StatusNotFound, "未找到该卡池记录")
		return
	}
	var req struct {
		ProductCode  string `json:"product_code"`
		MaskedCardNo string `json:"masked_card_no"`
		MaxUsage     int    `json:"max_usage"`
		Note         string `json:"note"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || req.MaxUsage < 1 || req.MaxUsage > 999 {
		errJSON(c, http.StatusBadRequest, "每卡最大充值次数需在 1–999 之间")
		return
	}

	nextStatus := item.Status
	if item.Status == "consumed" && item.UsageCount < req.MaxUsage {
		nextStatus = "active"
	} else if item.Status == "active" && item.UsageCount >= req.MaxUsage {
		nextStatus = "consumed"
	}
	updates := map[string]any{
		"product_code":   strings.TrimSpace(req.ProductCode),
		"masked_card_no": strings.TrimSpace(req.MaskedCardNo),
		"max_usage":      req.MaxUsage,
		"single_use":     req.MaxUsage == 1,
		"status":         nextStatus,
		"note":           strings.TrimSpace(req.Note),
	}
	if err := h.db.Model(&item).Updates(updates).Error; err != nil {
		errJSON(c, http.StatusInternalServerError, "更新卡池配置失败")
		return
	}
	_ = h.db.First(&item, id).Error
	writeAuditLog(h.db, c, "card_pool.update", "orbit_card", strconv.FormatInt(item.OrbitCardID, 10), gin.H{"max_usage": req.MaxUsage, "status": nextStatus})
	okJSON(c, item)
}

func (h *AdminHandler) RemoveCardFromPool(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	_ = h.db.Delete(&model.CardPoolItem{}, id).Error
	writeAuditLog(h.db, c, "card_pool.remove", "card_pool", c.Param("id"), nil)
	okJSON(c, gin.H{"deleted": true})
}

// --- Shop Orders & Redemptions ---

func (h *AdminHandler) ListShopOrders(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "30"))
	q := h.db.Model(&model.ShopOrder{})
	if status := c.Query("status"); status != "" && status != "all" {
		q = q.Where("status = ?", status)
	}
	if search := strings.TrimSpace(c.Query("search")); search != "" {
		q = q.Where("order_no LIKE ? OR buyer_email LIKE ? OR gateway_trade_no LIKE ?", "%"+search+"%", "%"+search+"%", "%"+search+"%")
	}
	var total int64
	q.Count(&total)
	var list []model.ShopOrder
	q.Order("id DESC").Offset((page - 1) * pageSize).Limit(pageSize).Find(&list)

	// Enrich each order with attached CDKs & linked redemption status for 1-glance support triage
	orderIDs := make([]uint, 0, len(list))
	for _, o := range list {
		orderIDs = append(orderIDs, o.ID)
	}
	type linkedCDK struct {
		Code             string `json:"code"`
		Status           string `json:"status"`
		RedeemOrderNo    string `json:"redeem_order_no,omitempty"`
		RedeemStatus     string `json:"redeem_status,omitempty"`
		TargetEmail      string `json:"target_email,omitempty"`
		UpstreamProvider string `json:"upstream_provider,omitempty"`
	}
	cdkMap := map[uint][]linkedCDK{}
	if len(orderIDs) > 0 {
		var cdks []model.CDKCode
		h.db.Where("shop_order_id IN ?", orderIDs).Order("id ASC").Find(&cdks)
		redeemIDs := make([]uint, 0)
		for _, ck := range cdks {
			if ck.RedemptionOrderID != nil && *ck.RedemptionOrderID > 0 {
				redeemIDs = append(redeemIDs, *ck.RedemptionOrderID)
			}
		}
		redeemByID := map[uint]model.RedemptionOrder{}
		if len(redeemIDs) > 0 {
			var rOrders []model.RedemptionOrder
			h.db.Where("id IN ?", redeemIDs).Find(&rOrders)
			for _, ro := range rOrders {
				redeemByID[ro.ID] = ro
			}
		}
		for _, ck := range cdks {
			if ck.ShopOrderID == nil {
				continue
			}
			item := linkedCDK{Code: ck.Code, Status: ck.Status}
			if ck.RedemptionOrderID != nil {
				if ro, ok := redeemByID[*ck.RedemptionOrderID]; ok {
					item.RedeemOrderNo = ro.ClientOrderNo
					item.RedeemStatus = ro.Status
					item.TargetEmail = ro.TargetEmail
					item.UpstreamProvider = ro.UpstreamProvider
				}
			}
			cdkMap[*ck.ShopOrderID] = append(cdkMap[*ck.ShopOrderID], item)
		}
	}

	type enrichedOrder struct {
		model.ShopOrder
		LinkedCDKs []linkedCDK `json:"linked_cdks,omitempty"`
	}
	out := make([]enrichedOrder, 0, len(list))
	for _, o := range list {
		out = append(out, enrichedOrder{
			ShopOrder:  o,
			LinkedCDKs: cdkMap[o.ID],
		})
	}
	okJSON(c, gin.H{"list": out, "total": total, "page": page, "page_size": pageSize})
}

func (h *AdminHandler) ManualMarkOrderPaid(c *gin.Context) {
	orderNo := c.Param("orderNo")
	if err := h.shop.FulfillPaidOrder(c.Request.Context(), orderNo, "MANUAL-"+strconv.FormatInt(time.Now().Unix(), 10), "", true); err != nil {
		errJSON(c, http.StatusBadRequest, "人工确认发货失败: "+err.Error())
		return
	}
	writeAuditLog(h.db, c, "shop_order.manual_deliver", "shop_order", orderNo, nil)
	okJSON(c, gin.H{"delivered": true})
}

func (h *AdminHandler) ListRedemptions(c *gin.Context) {
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "30"))
	q := h.db.Model(&model.RedemptionOrder{})
	if status := c.Query("status"); status != "" && status != "all" {
		q = q.Where("status = ?", status)
	}
	if search := strings.TrimSpace(c.Query("search")); search != "" {
		cleanCardID := strings.TrimPrefix(search, "#")
		if cid, parseErr := strconv.ParseInt(cleanCardID, 10, 64); parseErr == nil && cid > 0 {
			q = q.Where("client_order_no LIKE ? OR orbit_task_no LIKE ? OR cdk_code_text LIKE ? OR target_email LIKE ? OR orbit_card_id = ?",
				"%"+search+"%", "%"+search+"%", "%"+search+"%", "%"+search+"%", cid)
		} else {
			q = q.Where("client_order_no LIKE ? OR orbit_task_no LIKE ? OR cdk_code_text LIKE ? OR target_email LIKE ?",
				"%"+search+"%", "%"+search+"%", "%"+search+"%", "%"+search+"%")
		}
	}
	var total int64
	q.Count(&total)
	var list []model.RedemptionOrder
	q.Order("id DESC").Offset((page - 1) * pageSize).Limit(pageSize).Find(&list)
	okJSON(c, gin.H{"list": list, "total": total, "page": page, "page_size": pageSize})
}

func (h *AdminHandler) ForceReconcileRedemption(c *gin.Context) {
	orderNo := c.Param("orderNo")
	dto, err := h.redeem.PollRedemption(c.Request.Context(), orderNo)
	if err != nil {
		errJSON(c, http.StatusBadRequest, err.Error())
		return
	}
	// Strip ephemeral captcha from admin detail response per Orbitcard security rule
	dto.Captcha = nil
	writeAuditLog(h.db, c, "redemption.reconcile", "redemption_order", orderNo, gin.H{"status": dto.Order.Status})
	okJSON(c, dto)
}

// --- Payment Configs & Audit Logs ---

func (h *AdminHandler) ListPaymentConfigs(c *gin.Context) {
	var list []model.PaymentConfig
	h.db.Order("id ASC").Find(&list)
	out := make([]map[string]any, 0, len(list))
	for _, item := range list {
		cfgMasked := map[string]any{}
		if item.ConfigEnc != "" {
			if plain, err := crypto.DecryptAESGCM(h.cfg.MasterKey, item.ConfigEnc); err == nil {
				var raw map[string]any
				if json.Unmarshal(plain, &raw) == nil {
					for k, v := range raw {
						s := fmt.Sprint(v)
						if strings.Contains(k, "key") || strings.Contains(k, "secret") || strings.Contains(k, "pem") {
							if len(s) > 6 {
								cfgMasked[k] = s[:3] + "******" + s[len(s)-3:]
							} else if s != "" {
								cfgMasked[k] = "******"
							}
						} else {
							cfgMasked[k] = v
						}
					}
				}
			}
		}
		out = append(out, map[string]any{
			"id":           item.ID,
			"provider":     item.Provider,
			"display_name": item.DisplayName,
			"enabled":      item.Enabled,
			"configured":   item.ConfigEnc != "" || item.Provider == "manual_mock",
			"config_view":  cfgMasked,
			"updated_at":   item.UpdatedAt,
		})
	}
	okJSON(c, gin.H{"list": out})
}

func (h *AdminHandler) UpdatePaymentConfig(c *gin.Context) {
	provider := c.Param("provider")
	var req struct {
		DisplayName string         `json:"display_name"`
		Enabled     bool           `json:"enabled"`
		Config      map[string]any `json:"config"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		errJSON(c, http.StatusBadRequest, "参数错误")
		return
	}
	var existing model.PaymentConfig
	if err := h.db.Where("provider = ?", provider).First(&existing).Error; err != nil {
		errJSON(c, http.StatusNotFound, "不支持的支付渠道")
		return
	}
	updates := map[string]any{
		"enabled": req.Enabled,
	}
	if strings.TrimSpace(req.DisplayName) != "" {
		updates["display_name"] = req.DisplayName
	}
	if len(req.Config) > 0 {
		// Merge with existing decrypted config if masked values were left unchanged
		merged := map[string]any{}
		if existing.ConfigEnc != "" {
			if plain, err := crypto.DecryptAESGCM(h.cfg.MasterKey, existing.ConfigEnc); err == nil {
				_ = json.Unmarshal(plain, &merged)
			}
		}
		for k, v := range req.Config {
			if s, ok := v.(string); ok && strings.Contains(s, "******") {
				continue
			}
			merged[k] = v
		}
		rawBytes, _ := json.Marshal(merged)
		enc, err := crypto.EncryptAESGCM(h.cfg.MasterKey, rawBytes)
		if err != nil {
			errJSON(c, http.StatusInternalServerError, "加密支付配置失败")
			return
		}
		updates["config_enc"] = enc
	}
	if err := h.db.Model(&existing).Updates(updates).Error; err != nil {
		errJSON(c, http.StatusInternalServerError, "保存支付配置失败")
		return
	}
	writeAuditLog(h.db, c, "payment_config.update", "payment_config", provider, gin.H{"enabled": req.Enabled})
	okJSON(c, gin.H{"updated": true})
}

func (h *AdminHandler) ListAuditLogs(c *gin.Context) {
	var logs []model.AuditLog
	h.db.Order("id DESC").Limit(100).Find(&logs)
	okJSON(c, gin.H{"list": logs})
}
