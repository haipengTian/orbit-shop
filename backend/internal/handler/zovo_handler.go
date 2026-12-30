package handler

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"orbit-shop/backend/internal/config"
	"orbit-shop/backend/internal/model"
	"orbit-shop/backend/internal/service"
	"orbit-shop/backend/internal/zovocard"
)

type ZovoHandler struct {
	db     *gorm.DB
	cfg    *config.Config
	zovo   *zovocard.Client
	redeem *service.RedeemService

	fxMu        sync.RWMutex
	fxCacheRate float64
	fxCacheSrc  string
	fxCacheAt   string
	fxCacheExp  time.Time
}

func NewZovoHandler(db *gorm.DB, cfg *config.Config, zovo *zovocard.Client, redeem *service.RedeemService) *ZovoHandler {
	return &ZovoHandler{db: db, cfg: cfg, zovo: zovo, redeem: redeem}
}

// --- Upstream Config (Sandbox <-> Production 1-Click Switch) ---

func (h *ZovoHandler) GetConfig(c *gin.Context) {
	stored := service.LoadZovoCardConfig(h.db, h.cfg)
	webhookURL := strings.TrimRight(h.cfg.APIPublicURL, "/") + "/api/v1/webhooks/upstream/zovocard"
	okJSON(c, gin.H{
		"enabled":                stored.Enabled,
		"active_env":             stored.EffectiveEnv(),
		"base_url":               stored.EffectiveBaseURL(),
		"configured":             h.zovo.IsConfigured(),
		"sandbox_app_id":         stored.SandboxAppID,
		"sandbox_api_key":        service.MaskSecret(stored.SandboxAPIKey),
		"sandbox_has_key":        stored.SandboxAPIKey != "",
		"sandbox_webhook_secret": service.MaskSecret(stored.SandboxWebhookSec),
		"prod_app_id":            stored.ProdAppID,
		"prod_api_key":           service.MaskSecret(stored.ProdAPIKey),
		"prod_has_key":           stored.ProdAPIKey != "",
		"prod_webhook_secret":    service.MaskSecret(stored.ProdWebhookSec),
		"proxy_url":              stored.ProxyURL,
		"default_first_name":     stored.DefaultFirstName,
		"default_last_name":      stored.DefaultLastName,
		"webhook_url":            webhookURL,
	})
}

func (h *ZovoHandler) UpdateConfig(c *gin.Context) {
	var in zovocard.StoredConfig
	if err := c.ShouldBindJSON(&in); err != nil {
		errJSON(c, http.StatusBadRequest, "配置格式无效")
		return
	}
	saved, err := service.SaveZovoCardConfig(h.db, h.cfg, h.zovo, in)
	if err != nil {
		errJSON(c, http.StatusInternalServerError, "保存 ZovoCard 配置失败: "+err.Error())
		return
	}
	writeAuditLog(h.db, c, "zovocard.config_update", "upstream_config", "zovocard", gin.H{
		"enabled":    saved.Enabled,
		"active_env": saved.EffectiveEnv(),
	})
	h.GetConfig(c)
}

func (h *ZovoHandler) TestConnection(c *gin.Context) {
	if !h.zovo.IsConfigured() {
		errJSON(c, http.StatusBadRequest, "请先启用 ZovoCard 并保存当前环境对应的 API Key (sk_...)")
		return
	}
	bal, err := h.zovo.GetBalance(c.Request.Context())
	if err != nil {
		errJSON(c, http.StatusBadGateway, "连接 ZovoCard 失败: "+err.Error())
		return
	}
	okJSON(c, gin.H{
		"connected":  true,
		"active_env": h.zovo.ActiveEnv(),
		"balance":    bal,
	})
}

// --- Balance & Logs ---

func (h *ZovoHandler) Balance(c *gin.Context) {
	if !h.zovo.IsConfigured() {
		okJSON(c, gin.H{"configured": false, "active_env": h.zovo.ActiveEnv()})
		return
	}
	bal, err := h.zovo.GetBalance(c.Request.Context())
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	okJSON(c, gin.H{
		"configured": true,
		"active_env": h.zovo.ActiveEnv(),
		"balance":    bal,
	})
}

func (h *ZovoHandler) BalanceLogs(c *gin.Context) {
	if !h.zovo.IsConfigured() {
		okJSON(c, gin.H{"configured": false, "list": []any{}, "total": 0})
		return
	}
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	raw, err := h.zovo.GetBalanceLogs(c.Request.Context(), page, pageSize)
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	c.Data(http.StatusOK, "application/json", []byte(`{"code":0,"msg":"ok","data":`+string(raw)+`}`))
}

// --- Cards ---

func (h *ZovoHandler) Products(c *gin.Context) {
	if !h.zovo.IsConfigured() {
		okJSON(c, []any{})
		return
	}
	prods, err := h.zovo.GetProducts(c.Request.Context())
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	okJSON(c, prods)
}

func (h *ZovoHandler) CardList(c *gin.Context) {
	if !h.zovo.IsConfigured() {
		okJSON(c, gin.H{"configured": false, "list": []any{}, "total": 0})
		return
	}
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	syncFlag := c.Query("sync") == "1" || c.Query("sync") == "true"
	raw, err := h.zovo.GetCards(c.Request.Context(), zovocard.CardListParams{
		Page:     page,
		PageSize: pageSize,
		Q:        c.Query("q"),
		Status:   c.Query("status"),
		Issuer:   c.Query("issuer"),
		Sync:     syncFlag,
	})
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	c.Data(http.StatusOK, "application/json", []byte(`{"code":0,"msg":"ok","data":`+string(raw)+`}`))
}

func (h *ZovoHandler) OpenCard(c *gin.Context) {
	var req struct {
		ProductCode string  `json:"product_code"`
		FirstName   string  `json:"first_name"`
		LastName    string  `json:"last_name"`
		InitAmount  float64 `json:"init_amount"`
		MaxUsage    int     `json:"max_usage"`
		Note        string  `json:"note"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.ProductCode) == "" || req.InitAmount <= 0 {
		errJSON(c, http.StatusBadRequest, "请填写有效的产品码与初始充值金额")
		return
	}
	defFirst, defLast := h.zovo.Config().EffectiveCardholder()
	if strings.TrimSpace(req.FirstName) == "" {
		req.FirstName = defFirst
	}
	if strings.TrimSpace(req.LastName) == "" {
		req.LastName = defLast
	}
	maxUse := req.MaxUsage
	if maxUse < 1 {
		maxUse = 3
	}

	idem := fmt.Sprintf("zovo-admin-open-%d", time.Now().UnixNano())
	opened, err := h.zovo.OpenCard(c.Request.Context(), zovocard.OpenCardRequest{
		ProductCode: strings.TrimSpace(req.ProductCode),
		FirstName:   strings.TrimSpace(req.FirstName),
		LastName:    strings.TrimSpace(req.LastName),
		InitAmount:  req.InitAmount,
	}, idem)
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}

	now := time.Now().UTC()
	masked := ""
	if len(opened.CardNumber) >= 10 {
		masked = opened.CardNumber[:6] + "******" + opened.CardNumber[len(opened.CardNumber)-4:]
	}
	poolItem := model.CardPoolItem{
		UpstreamProvider: "zovocard",
		OrbitCardID:      opened.ID,
		ProductCode:      opened.ProductCode,
		MaskedCardNo:     masked,
		Status:           "active",
		SingleUse:        maxUse == 1,
		MaxUsage:         maxUse,
		Note:             strings.TrimSpace(req.Note),
		LastSyncedAt:     &now,
	}
	_ = h.db.Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "upstream_provider"}, {Name: "orbit_card_id"}},
		DoUpdates: clause.AssignmentColumns([]string{"product_code", "masked_card_no", "status", "single_use", "max_usage", "note", "last_synced_at"}),
	}).Create(&poolItem).Error

	writeAuditLog(h.db, c, "zovocard.open_card", "zovocard_card", strconv.FormatInt(opened.ID, 10), gin.H{
		"product_code": opened.ProductCode, "init_amount": req.InitAmount, "max_usage": maxUse, "env": h.zovo.ActiveEnv(),
	})

	// Return masked info (admin can explicitly audit-reveal via detail endpoint)
	okJSON(c, gin.H{
		"id":               opened.ID,
		"product_code":     opened.ProductCode,
		"network":          opened.Network,
		"issuing_area":     opened.IssuingArea,
		"available_amount": opened.AvailableAmount,
		"status":           opened.Status,
		"open_fee":         opened.OpenFee,
		"masked_card_no":   masked,
		"max_usage":        maxUse,
	})
}

func (h *ZovoHandler) CardDetail(c *gin.Context) {
	cardID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || cardID <= 0 {
		errJSON(c, http.StatusBadRequest, "无效卡 ID")
		return
	}
	var req struct {
		RevealSensitive bool `json:"reveal_sensitive"`
	}
	_ = c.ShouldBindJSON(&req)

	raw, err := h.zovo.GetCardDetailRaw(c.Request.Context(), cardID)
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}

	var obj map[string]any
	if err := json.Unmarshal(raw, &obj); err != nil {
		c.Data(http.StatusOK, "application/json", []byte(`{"code":0,"msg":"ok","data":`+string(raw)+`}`))
		return
	}
	if !req.RevealSensitive {
		if num, ok := obj["card_number"].(string); ok && len(num) >= 10 {
			obj["card_number_masked"] = num[:6] + "******" + num[len(num)-4:]
			delete(obj, "card_number")
		}
		delete(obj, "cvv")
		delete(obj, "expire")
	} else {
		if num, ok := obj["card_number"].(string); ok && len(num) >= 10 {
			obj["card_number_masked"] = num[:6] + "******" + num[len(num)-4:]
		}
		writeAuditLog(h.db, c, "zovocard.card_reveal_sensitive", "zovocard_card", strconv.FormatInt(cardID, 10), gin.H{"reveal_sensitive": true})
	}
	okJSON(c, obj)
}

func (h *ZovoHandler) RechargeCard(c *gin.Context) {
	cardID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || cardID <= 0 {
		errJSON(c, http.StatusBadRequest, "无效卡 ID")
		return
	}
	var req struct {
		Amount float64 `json:"amount"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || req.Amount <= 0 {
		errJSON(c, http.StatusBadRequest, "请填写大于 0 的充值金额")
		return
	}
	idem := fmt.Sprintf("zovo-rc-%d-%d", cardID, time.Now().UnixNano())
	if _, err := h.zovo.RechargeCard(c.Request.Context(), cardID, req.Amount, idem); err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	writeAuditLog(h.db, c, "zovocard.recharge_card", "zovocard_card", strconv.FormatInt(cardID, 10), gin.H{"amount": req.Amount})
	okJSON(c, gin.H{"recharged": true, "amount": req.Amount})
}

func (h *ZovoHandler) RefundCard(c *gin.Context) {
	cardID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || cardID <= 0 {
		errJSON(c, http.StatusBadRequest, "无效卡 ID")
		return
	}
	var req struct {
		Amount float64 `json:"amount"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || req.Amount <= 0 {
		errJSON(c, http.StatusBadRequest, "请填写大于 0 的退款金额")
		return
	}
	idem := fmt.Sprintf("zovo-rf-%d-%d", cardID, time.Now().UnixNano())
	_, pendingRes, err := h.zovo.RefundCard(c.Request.Context(), cardID, req.Amount, idem)
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	writeAuditLog(h.db, c, "zovocard.refund_card", "zovocard_card", strconv.FormatInt(cardID, 10), gin.H{"amount": req.Amount, "pending": pendingRes.Pending})
	okJSON(c, gin.H{"refunded": !pendingRes.Pending, "pending": pendingRes.Pending})
}

func (h *ZovoHandler) FreezeCard(c *gin.Context) {
	cardID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || cardID <= 0 {
		errJSON(c, http.StatusBadRequest, "无效卡 ID")
		return
	}
	var req struct {
		Freeze bool `json:"freeze"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		errJSON(c, http.StatusBadRequest, "参数错误")
		return
	}
	idem := fmt.Sprintf("zovo-frz-%d-%v-%d", cardID, req.Freeze, time.Now().Unix())
	if err := h.zovo.FreezeCard(c.Request.Context(), cardID, req.Freeze, idem); err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	poolStatus := "active"
	if req.Freeze {
		poolStatus = "frozen"
	}
	_ = h.db.Model(&model.CardPoolItem{}).
		Where("upstream_provider = ? AND orbit_card_id = ?", "zovocard", cardID).
		Update("status", poolStatus).Error
	writeAuditLog(h.db, c, "zovocard.freeze_card", "zovocard_card", strconv.FormatInt(cardID, 10), gin.H{"freeze": req.Freeze})
	okJSON(c, gin.H{"freeze": req.Freeze})
}

func (h *ZovoHandler) DeleteCard(c *gin.Context) {
	cardID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || cardID <= 0 {
		errJSON(c, http.StatusBadRequest, "无效卡 ID")
		return
	}
	idem := fmt.Sprintf("zovo-del-%d-%d", cardID, time.Now().Unix())
	_, pendingRes, err := h.zovo.DeleteCard(c.Request.Context(), cardID, idem)
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	_ = h.db.Model(&model.CardPoolItem{}).
		Where("upstream_provider = ? AND orbit_card_id = ?", "zovocard", cardID).
		Update("status", "deleted").Error
	writeAuditLog(h.db, c, "zovocard.delete_card", "zovocard_card", strconv.FormatInt(cardID, 10), gin.H{"pending": pendingRes.Pending})
	okJSON(c, gin.H{"deleted": !pendingRes.Pending, "pending": pendingRes.Pending})
}

func (h *ZovoHandler) CardOpenAIPayments(c *gin.Context) {
	cardID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || cardID <= 0 {
		errJSON(c, http.StatusBadRequest, "无效卡 ID")
		return
	}
	raw, err := h.zovo.GetCardOpenAIPayments(c.Request.Context(), cardID)
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	c.Data(http.StatusOK, "application/json", []byte(`{"code":0,"msg":"ok","data":`+string(raw)+`}`))
}

func (h *ZovoHandler) Transactions(c *gin.Context) {
	if !h.zovo.IsConfigured() {
		okJSON(c, []any{})
		return
	}
	cardID, _ := strconv.ParseInt(c.Query("card_id"), 10, 64)
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "50"))
	syncFlag := c.Query("sync") == "1"
	raw, err := h.zovo.GetCardTransactions(c.Request.Context(), cardID, page, pageSize, syncFlag)
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	c.Data(http.StatusOK, "application/json", []byte(`{"code":0,"msg":"ok","data":`+string(raw)+`}`))
}

// --- Direct Subscription Plans, Orders & Card Rules ---

func (h *ZovoHandler) DirectPlans(c *gin.Context) {
	if !h.zovo.IsConfigured() {
		okJSON(c, gin.H{"configured": false, "registry": []any{}})
		return
	}
	raw, err := h.zovo.GetDirectPlans(c.Request.Context(), c.DefaultQuery("product", "gpt"))
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	c.Data(http.StatusOK, "application/json", []byte(`{"code":0,"msg":"ok","data":`+string(raw)+`}`))
}

// DirectCatalog fetches purchasable direct plans across all 8 ZovoCard products in parallel.
func (h *ZovoHandler) DirectCatalog(c *gin.Context) {
	if !h.zovo.IsConfigured() {
		okJSON(c, gin.H{"configured": false, "products": []any{}})
		return
	}
	targets := []string{"gemini", "claude", "grok", "nous", "opencode", "x", "devin", "gpt"}
	type catalogEntry struct {
		Product   string          `json:"product"`
		Available bool            `json:"available"`
		Error     string          `json:"error,omitempty"`
		Data      json.RawMessage `json:"data,omitempty"`
	}
	results := make([]catalogEntry, len(targets))
	var wg sync.WaitGroup
	for i, prod := range targets {
		wg.Add(1)
		go func(idx int, p string) {
			defer wg.Done()
			raw, err := h.zovo.GetDirectPlans(c.Request.Context(), p)
			if err != nil {
				results[idx] = catalogEntry{Product: p, Available: false, Error: err.Error()}
				return
			}
			results[idx] = catalogEntry{Product: p, Available: true, Data: raw}
		}(i, prod)
	}
	wg.Wait()

	usdCnyRate, usdCnySrc, usdCnyAt, fxMap := h.fetchLiveFXSummary(c.Request.Context())

	okJSON(c, gin.H{
		"configured": true,
		"active_env": h.zovo.ActiveEnv(),
		"usd_cny": gin.H{
			"rate":       usdCnyRate,
			"source":     usdCnySrc,
			"updated_at": usdCnyAt,
		},
		"fx_rates": fxMap,
		"products": results,
	})
}

func (h *ZovoHandler) fetchLiveFXSummary(ctx context.Context) (float64, string, string, map[string]float64) {
	fxMap := map[string]float64{}
	var cnyRate float64
	var cnySrc, cnyAt string

	// 1. Try ZovoCard 5-min intraday CNY feed first
	if raw, err := h.zovo.GetFXIntraday(ctx, "CNY"); err == nil && len(raw) > 0 {
		var intra struct {
			SourceLabel string `json:"source_label"`
			LastAt      string `json:"last_at"`
			Selected    *struct {
				Currency           string  `json:"currency"`
				CurrentUnitsPerUSD float64 `json:"current_units_per_usd"`
			} `json:"selected"`
			Ranking []struct {
				Currency           string  `json:"currency"`
				CurrentUnitsPerUSD float64 `json:"current_units_per_usd"`
			} `json:"ranking"`
		}
		if json.Unmarshal(raw, &intra) == nil {
			for _, r := range intra.Ranking {
				if r.Currency != "" && r.CurrentUnitsPerUSD > 0 {
					fxMap[strings.ToUpper(r.Currency)] = r.CurrentUnitsPerUSD
				}
			}
			if intra.Selected != nil && intra.Selected.CurrentUnitsPerUSD > 0 {
				cnyRate = intra.Selected.CurrentUnitsPerUSD
				cnySrc = "ZovoCard 日内实时汇率"
				if intra.SourceLabel != "" {
					cnySrc += " (" + intra.SourceLabel + ")"
				}
				cnyAt = intra.LastAt
			} else if v, ok := fxMap["CNY"]; ok && v > 0 {
				cnyRate = v
				cnySrc = "ZovoCard 日内实时汇率"
				cnyAt = intra.LastAt
			}
		}
	}

	// 2. Fetch ZovoCard reference rates for CNY, JPY, PHP, TRY, EUR, GBP, CLP, EGP, NGN
	if raw, err := h.zovo.GetFXRates(ctx, "CNY,JPY,PHP,TRY,EUR,GBP,CLP,EGP,NGN"); err == nil && len(raw) > 0 {
		var ref struct {
			Source    string `json:"source"`
			FetchedAt string `json:"fetched_at"`
			Rates     []struct {
				Currency    string  `json:"currency"`
				UnitsPerUSD float64 `json:"units_per_usd"`
				RateDate    string  `json:"rate_date"`
			} `json:"rates"`
		}
		if json.Unmarshal(raw, &ref) == nil {
			for _, r := range ref.Rates {
				cur := strings.ToUpper(r.Currency)
				if r.UnitsPerUSD > 0 {
					if _, exists := fxMap[cur]; !exists {
						fxMap[cur] = r.UnitsPerUSD
					}
					if cur == "CNY" && cnyRate <= 0 {
						cnyRate = r.UnitsPerUSD
						cnySrc = "ZovoCard 参考汇率"
						if ref.Source != "" {
							cnySrc += " (" + ref.Source + ")"
						}
						if ref.FetchedAt != "" {
							cnyAt = ref.FetchedAt
						} else {
							cnyAt = r.RateDate
						}
					}
				}
			}
		}
	}

	// 3. Fallback to cached public live FX feed if ZovoCard didn't include CNY
	if cnyRate <= 0 {
		now := time.Now()
		h.fxMu.RLock()
		if h.fxCacheRate > 0 && h.fxCacheExp.After(now) {
			cnyRate = h.fxCacheRate
			cnySrc = h.fxCacheSrc
			cnyAt = h.fxCacheAt
		}
		h.fxMu.RUnlock()

		if cnyRate <= 0 {
			reqCtx, cancel := context.WithTimeout(ctx, 5*time.Second)
			defer cancel()
			if req, err := http.NewRequestWithContext(reqCtx, http.MethodGet, "https://open.er-api.com/v6/latest/USD", nil); err == nil {
				if resp, err := http.DefaultClient.Do(req); err == nil {
					defer resp.Body.Close()
					if body, err := io.ReadAll(io.LimitReader(resp.Body, 256<<10)); err == nil {
						var er struct {
							Result     string             `json:"result"`
							TimeUpdate string             `json:"time_last_update_utc"`
							Rates      map[string]float64 `json:"rates"`
						}
						if json.Unmarshal(body, &er) == nil && er.Rates["CNY"] > 0 {
							cnyRate = er.Rates["CNY"]
							cnySrc = "实时国际外汇参考 (open.er-api)"
							cnyAt = er.TimeUpdate
							for _, k := range []string{"CNY", "JPY", "PHP", "EUR", "GBP", "CLP", "EGP"} {
								if v := er.Rates[k]; v > 0 {
									if _, exists := fxMap[k]; !exists {
										fxMap[k] = v
									}
								}
							}
							h.fxMu.Lock()
							h.fxCacheRate = cnyRate
							h.fxCacheSrc = cnySrc
							h.fxCacheAt = cnyAt
							h.fxCacheExp = now.Add(30 * time.Minute)
							h.fxMu.Unlock()
						}
					}
				}
			}
		}
	}

	if cnyRate > 0 {
		fxMap["CNY"] = cnyRate
	}
	return cnyRate, cnySrc, cnyAt, fxMap
}

func (h *ZovoHandler) FXRates(c *gin.Context) {
	if !h.zovo.IsConfigured() {
		okJSON(c, gin.H{"configured": false, "rates": []any{}})
		return
	}
	raw, err := h.zovo.GetFXRates(c.Request.Context(), c.Query("currency"))
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	c.Data(http.StatusOK, "application/json", []byte(`{"code":0,"msg":"ok","data":`+string(raw)+`}`))
}

func (h *ZovoHandler) DirectOrders(c *gin.Context) {
	if !h.zovo.IsConfigured() {
		okJSON(c, gin.H{"configured": false, "list": []any{}, "total": 0})
		return
	}
	page, _ := strconv.Atoi(c.DefaultQuery("page", "1"))
	pageSize, _ := strconv.Atoi(c.DefaultQuery("page_size", "20"))
	raw, err := h.zovo.ListDirectOrders(c.Request.Context(), page, pageSize)
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	c.Data(http.StatusOK, "application/json", []byte(`{"code":0,"msg":"ok","data":`+string(raw)+`}`))
}

func (h *ZovoHandler) GetCardRules(c *gin.Context) {
	if !h.zovo.IsConfigured() {
		okJSON(c, []any{})
		return
	}
	raw, err := h.zovo.GetCardRules(c.Request.Context(), c.Query("product"))
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	c.Data(http.StatusOK, "application/json", []byte(`{"code":0,"msg":"ok","data":`+string(raw)+`}`))
}

func (h *ZovoHandler) UpdateCardRules(c *gin.Context) {
	var rule zovocard.CardRuleConfig
	if err := c.ShouldBindJSON(&rule); err != nil {
		errJSON(c, http.StatusBadRequest, "参数错误")
		return
	}
	raw, err := h.zovo.UpdateCardRules(c.Request.Context(), rule)
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	writeAuditLog(h.db, c, "zovocard.update_card_rules", "zovocard", rule.Product, rule)
	c.Data(http.StatusOK, "application/json", []byte(`{"code":0,"msg":"ok","data":`+string(raw)+`}`))
}

func (h *ZovoHandler) ResetCardUsage(c *gin.Context) {
	var req struct {
		CardIDs []int64 `json:"card_ids"`
		Scope   string  `json:"scope"`
	}
	_ = c.ShouldBindJSON(&req)
	raw, err := h.zovo.ResetCardUsage(c.Request.Context(), req.CardIDs, req.Scope)
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	writeAuditLog(h.db, c, "zovocard.reset_card_usage", "zovocard", req.Scope, gin.H{"card_ids": req.CardIDs})
	c.Data(http.StatusOK, "application/json", []byte(`{"code":0,"msg":"ok","data":`+string(raw)+`}`))
}

// --- Global GPT Tax-Free Pricing & Card BIN Real FX ---

func (h *ZovoHandler) GPTPricing(c *gin.Context) {
	if !h.zovo.IsConfigured() {
		okJSON(c, gin.H{"configured": false, "prices": []any{}})
		return
	}
	plan := c.DefaultQuery("plan", "plus,pro_5x,pro_20x,pro_50x")
	country := c.Query("country")
	bin := c.DefaultQuery("bin", "lowest")
	raw, err := h.zovo.GetGPTPricing(c.Request.Context(), plan, country, bin)
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	c.Data(http.StatusOK, "application/json", []byte(`{"code":0,"msg":"ok","data":`+string(raw)+`}`))
}

func (h *ZovoHandler) CardBinRates(c *gin.Context) {
	if !h.zovo.IsConfigured() {
		okJSON(c, gin.H{"configured": false, "rates": []any{}})
		return
	}
	raw, err := h.zovo.GetCardBinRates(c.Request.Context(), c.Query("bin"), c.Query("currency"))
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	c.Data(http.StatusOK, "application/json", []byte(`{"code":0,"msg":"ok","data":`+string(raw)+`}`))
}

func (h *ZovoHandler) FXIntraday(c *gin.Context) {
	if !h.zovo.IsConfigured() {
		okJSON(c, gin.H{"configured": false, "ranking": []any{}})
		return
	}
	raw, err := h.zovo.GetFXIntraday(c.Request.Context(), c.Query("currency"))
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	c.Data(http.StatusOK, "application/json", []byte(`{"code":0,"msg":"ok","data":`+string(raw)+`}`))
}

// PublicPricingFX serves a cached read-only snapshot of global GPT tax-free pricing, BIN real FX, and intraday currency drops.
func (h *ZovoHandler) PublicPricingFX(c *gin.Context) {
	if !h.zovo.IsConfigured() {
		okJSON(c, gin.H{
			"configured": false,
			"active_env": h.zovo.ActiveEnv(),
			"pricing":    gin.H{"prices": []any{}},
			"card_bins":  gin.H{"rates": []any{}},
			"intraday":   gin.H{"ranking": []any{}},
		})
		return
	}
	ctx := c.Request.Context()
	plan := c.DefaultQuery("plan", "go,plus,pro_5x,pro_20x,pro_50x")
	bin := c.DefaultQuery("bin", "lowest")

	pricingRaw, pErr := h.zovo.GetGPTPricing(ctx, plan, "", bin)
	binsRaw, _ := h.zovo.GetCardBinRates(ctx, "", "")
	intradayRaw, _ := h.zovo.GetFXIntraday(ctx, "")
	if pErr != nil {
		errJSON(c, http.StatusBadGateway, pErr.Error())
		return
	}

	var pricingObj, binsObj, intradayObj any
	_ = json.Unmarshal(pricingRaw, &pricingObj)
	if len(binsRaw) > 0 {
		_ = json.Unmarshal(binsRaw, &binsObj)
	}
	if len(intradayRaw) > 0 {
		_ = json.Unmarshal(intradayRaw, &intradayObj)
	}
	okJSON(c, gin.H{
		"configured": true,
		"active_env": h.zovo.ActiveEnv(),
		"pricing":    pricingObj,
		"card_bins":  binsObj,
		"intraday":   intradayObj,
	})
}

// --- Static Residential Proxy IP Management ---

func (h *ZovoHandler) ProxyPlans(c *gin.Context) {
	if !h.zovo.IsConfigured() {
		okJSON(c, []any{})
		return
	}
	ispType, _ := strconv.Atoi(c.DefaultQuery("isp_type", "0"))
	plans, err := h.zovo.GetProxyPlans(c.Request.Context(), ispType)
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	okJSON(c, plans)
}

func (h *ZovoHandler) ProxyIPs(c *gin.Context) {
	if !h.zovo.IsConfigured() {
		okJSON(c, []any{})
		return
	}
	ips, err := h.zovo.ListProxyIPs(c.Request.Context())
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	okJSON(c, ips)
}

func (h *ZovoHandler) ProxyRenewQuote(c *gin.Context) {
	proxyID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || proxyID <= 0 {
		errJSON(c, http.StatusBadRequest, "无效代理 ID")
		return
	}
	quote, err := h.zovo.GetProxyRenewQuote(c.Request.Context(), proxyID)
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	okJSON(c, quote)
}

func (h *ZovoHandler) ProxyRenew(c *gin.Context) {
	proxyID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || proxyID <= 0 {
		errJSON(c, http.StatusBadRequest, "无效代理 ID")
		return
	}
	var req struct {
		ExpectedPrice float64 `json:"expected_price"`
		ExpectedDays  int     `json:"expected_days"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || req.ExpectedPrice <= 0 || req.ExpectedDays <= 0 {
		errJSON(c, http.StatusBadRequest, "请先获取续费报价再提交")
		return
	}
	cliReqID := fmt.Sprintf("renew-%d-%d", proxyID, time.Now().Unix())
	_, res, err := h.zovo.RenewProxyIP(c.Request.Context(), proxyID, zovocard.ProxyRenewRequest{
		ClientRequestID: cliReqID,
		ExpectedPrice:   req.ExpectedPrice,
		ExpectedDays:    req.ExpectedDays,
	})
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	if res.ExpireTime != "" {
		_ = h.db.Model(&model.ProxyOrderItem{}).Where("zovo_proxy_id = ?", proxyID).Update("expire_time", res.ExpireTime).Error
	}
	writeAuditLog(h.db, c, "zovocard.proxy_renew", "zovocard_proxy", strconv.FormatInt(proxyID, 10), res)
	okJSON(c, res)
}

func (h *ZovoHandler) ProxyDevices(c *gin.Context) {
	proxyID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	if err != nil || proxyID <= 0 {
		errJSON(c, http.StatusBadRequest, "无效代理 ID")
		return
	}
	devs, err := h.zovo.GetProxyDevices(c.Request.Context(), proxyID)
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	okJSON(c, devs)
}

func (h *ZovoHandler) ProxyOperateDevice(c *gin.Context) {
	proxyID, err := strconv.ParseInt(c.Param("id"), 10, 64)
	action := strings.ToLower(strings.TrimSpace(c.Param("action")))
	if err != nil || proxyID <= 0 || (action != "kick" && action != "ban" && action != "unban") {
		errJSON(c, http.StatusBadRequest, "无效操作参数（仅支持 kick / ban / unban）")
		return
	}
	var req struct {
		IP string `json:"ip"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.IP) == "" {
		errJSON(c, http.StatusBadRequest, "请提供设备 IP")
		return
	}
	devs, err := h.zovo.OperateProxyDevice(c.Request.Context(), proxyID, action, strings.TrimSpace(req.IP))
	if err != nil {
		errJSON(c, http.StatusBadGateway, err.Error())
		return
	}
	writeAuditLog(h.db, c, "zovocard.proxy_device_"+action, "zovocard_proxy", strconv.FormatInt(proxyID, 10), gin.H{"ip": req.IP})
	okJSON(c, devs)
}

// --- Webhook Receiver & Event Inbox ---

func (h *ZovoHandler) ReceiveWebhook(c *gin.Context) {
	rawBody, err := io.ReadAll(io.LimitReader(c.Request.Body, 1<<20))
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "read body failed"})
		return
	}
	sig := c.GetHeader("X-Signature")
	if err := h.redeem.HandleZovoWebhook(c.Request.Context(), rawBody, sig); err != nil {
		c.JSON(http.StatusUnauthorized, gin.H{"error": err.Error()})
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

func (h *ZovoHandler) ListWebhooks(c *gin.Context) {
	eventType := strings.TrimSpace(c.Query("event_type"))
	q := h.db.Model(&model.WebhookEventLog{}).Where("provider = ?", "zovocard")
	if eventType != "" && eventType != "all" {
		q = q.Where("event_type = ?", eventType)
	}
	var list []model.WebhookEventLog
	q.Order("id DESC").Limit(100).Find(&list)
	okJSON(c, gin.H{"list": list})
}
