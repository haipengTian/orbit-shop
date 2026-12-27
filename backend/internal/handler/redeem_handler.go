package handler

import (
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"orbit-shop/backend/internal/model"
	"orbit-shop/backend/internal/orbitcard"
	"orbit-shop/backend/internal/service"
	"orbit-shop/backend/internal/zovocard"
)

type RedeemHandler struct {
	db     *gorm.DB
	redeem *service.RedeemService
	orbit  *orbitcard.Client
	zovo   *zovocard.Client
}

func NewRedeemHandler(db *gorm.DB, redeem *service.RedeemService, orbit *orbitcard.Client, zovo *zovocard.Client) *RedeemHandler {
	return &RedeemHandler{db: db, redeem: redeem, orbit: orbit, zovo: zovo}
}

func (h *RedeemHandler) GetMeta(c *gin.Context) {
	var products []model.Product
	_ = h.db.Where("enabled = ? AND show_in_redeem = ? AND fulfillment_type != ?", true, true, "proxy_ip").
		Order("sort_order ASC, id ASC").Find(&products).Error

	type redeemPlan struct {
		ProductID         uint   `json:"product_id"`
		Title             string `json:"title"`
		PlanBadge         string `json:"plan_badge"`
		UpstreamProvider  string `json:"upstream_provider"`
		ServiceCode       string `json:"service_code"`
		PlanType          string `json:"plan_type"`
		PaymentRegion     string `json:"payment_region"`
		PaymentCurrency   string `json:"payment_currency"`
		SeatConfiguration string `json:"seat_configuration"`
	}
	plans := make([]redeemPlan, 0, len(products))
	for _, p := range products {
		badge := p.PlanBadge
		if badge == "" {
			badge = p.PlanType
		}
		prov := p.UpstreamProvider
		if prov == "" {
			prov = "orbitcard"
		}
		plans = append(plans, redeemPlan{
			ProductID:         p.ID,
			Title:             p.Title,
			PlanBadge:         badge,
			UpstreamProvider:  prov,
			ServiceCode:       p.ServiceCode,
			PlanType:          p.PlanType,
			PaymentRegion:     p.PaymentRegion,
			PaymentCurrency:   p.PaymentCurrency,
			SeatConfiguration: p.SeatConfiguration,
		})
	}

	okJSON(c, gin.H{
		"connected":        h.orbit.IsConfigured() || (h.zovo != nil && h.zovo.IsConfigured()),
		"orbit_configured": h.orbit.IsConfigured(),
		"zovo_configured":  h.zovo != nil && h.zovo.IsConfigured(),
		"plans":            plans,
	})
}

func (h *RedeemHandler) Submit(c *gin.Context) {
	var in service.SubmitRedeemInput
	if err := c.ShouldBindJSON(&in); err != nil {
		errJSON(c, http.StatusBadRequest, "提交参数格式错误，请确认 Session 为有效 JSON")
		return
	}
	dto, err := h.redeem.SubmitRedemption(c.Request.Context(), in, c.ClientIP())
	if err != nil {
		errJSON(c, http.StatusBadRequest, err.Error())
		return
	}
	okJSON(c, dto)
}

func (h *RedeemHandler) GetOrderStatus(c *gin.Context) {
	orderNo := strings.TrimSpace(c.Param("orderNo"))
	if orderNo == "" {
		errJSON(c, http.StatusBadRequest, "缺少订单号")
		return
	}
	dto, err := h.redeem.PollRedemption(c.Request.Context(), orderNo)
	if err != nil {
		errJSON(c, http.StatusNotFound, err.Error())
		return
	}
	okJSON(c, dto)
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
	if strings.TrimSpace(req.OrderNo) != "" {
		dto, err := h.redeem.PollRedemption(c.Request.Context(), req.OrderNo)
		if err != nil {
			errJSON(c, http.StatusNotFound, err.Error())
			return
		}
		okJSON(c, dto)
		return
	}
	if strings.TrimSpace(req.CDKCode) != "" {
		dto, err := h.redeem.LookupByCDK(c.Request.Context(), req.CDKCode)
		if err != nil {
			errJSON(c, http.StatusNotFound, err.Error())
			return
		}
		okJSON(c, dto)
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
	params, err := h.redeem.GetZovoCaptchaParams(c.Request.Context(), orderNo)
	if err != nil {
		errJSON(c, http.StatusBadRequest, err.Error())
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
	res, err := h.redeem.CompleteZovoCaptcha(c.Request.Context(), orderNo)
	if err != nil {
		errJSON(c, http.StatusBadRequest, err.Error())
		return
	}
	okJSON(c, res)
}
