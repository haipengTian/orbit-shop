package handler

import (
	"net/http"
	"net/url"
	"strings"

	"github.com/gin-gonic/gin"

	"orbit-shop/backend/internal/notify"
	"orbit-shop/backend/internal/payment"
	"orbit-shop/backend/internal/service"
)

type ShopHandler struct {
	shop      *service.ShopService
	payMgr    *payment.Manager
	notifyMgr *notify.Manager
}

func NewShopHandler(shop *service.ShopService, payMgr *payment.Manager, notifyMgr *notify.Manager) *ShopHandler {
	return &ShopHandler{shop: shop, payMgr: payMgr, notifyMgr: notifyMgr}
}

func (h *ShopHandler) GetSiteConfig(c *gin.Context) {
	okJSON(c, h.notifyMgr.GetPublicConfig(c.Request.Context()))
}

func (h *ShopHandler) ValidateCoupon(c *gin.Context) {
	var req struct {
		Code      string `json:"code"`
		ProductID uint   `json:"product_id"`
		Quantity  int    `json:"quantity"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || req.ProductID == 0 {
		errJSON(c, http.StatusBadRequest, "优惠码校验参数无效")
		return
	}
	res, err := h.shop.ValidateCoupon(c.Request.Context(), req.Code, req.ProductID, req.Quantity)
	if err != nil {
		errJSON(c, http.StatusBadRequest, err.Error())
		return
	}
	okJSON(c, res)
}

func (h *ShopHandler) ListProducts(c *gin.Context) {
	list, err := h.shop.ListPublicProducts(c.Request.Context(), c.Query("category"), c.Query("search"))
	if err != nil {
		errJSON(c, http.StatusInternalServerError, "加载商品失败")
		return
	}
	okJSON(c, gin.H{"list": list})
}

func (h *ShopHandler) GetProduct(c *gin.Context) {
	prod, err := h.shop.GetPublicProductBySlug(c.Request.Context(), c.Param("slug"))
	if err != nil {
		errJSON(c, http.StatusNotFound, err.Error())
		return
	}
	okJSON(c, prod)
}

func (h *ShopHandler) ListPaymentChannels(c *gin.Context) {
	list, err := h.payMgr.ListEnabledPublic()
	if err != nil {
		errJSON(c, http.StatusInternalServerError, "获取支付方式失败")
		return
	}
	okJSON(c, gin.H{"list": list})
}

func (h *ShopHandler) CreateOrder(c *gin.Context) {
	var in service.CreateOrderInput
	if err := c.ShouldBindJSON(&in); err != nil {
		errJSON(c, http.StatusBadRequest, "下单参数格式错误")
		return
	}
	res, err := h.shop.CreateOrder(c.Request.Context(), in, c.ClientIP())
	if err != nil {
		errJSON(c, http.StatusBadRequest, err.Error())
		return
	}
	okJSON(c, res)
}

func (h *ShopHandler) QueryOrder(c *gin.Context) {
	var req struct {
		OrderNo       string `json:"order_no"`
		BuyerEmail    string `json:"buyer_email"`
		QueryPassword string `json:"query_password"`
		AccessToken   string `json:"access_token"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		errJSON(c, http.StatusBadRequest, "查询参数错误")
		return
	}
	if strings.TrimSpace(req.OrderNo) != "" {
		dto, err := h.shop.QueryOrderByNo(c.Request.Context(), req.OrderNo, req.QueryPassword, req.AccessToken)
		if err != nil {
			errJSON(c, http.StatusNotFound, err.Error())
			return
		}
		okJSON(c, gin.H{"orders": []service.OrderDetailDTO{*dto}})
		return
	}
	orders, err := h.shop.QueryOrdersByEmail(c.Request.Context(), req.BuyerEmail, req.QueryPassword)
	if err != nil {
		errJSON(c, http.StatusNotFound, err.Error())
		return
	}
	okJSON(c, gin.H{"orders": orders})
}

func (h *ShopHandler) PaymentWebhook(c *gin.Context) {
	providerName := c.Param("provider")
	provider, err := h.payMgr.GetProvider(providerName)
	if err != nil {
		c.String(http.StatusBadRequest, "provider disabled")
		return
	}

	values := url.Values{}
	for k, v := range c.Request.URL.Query() {
		values[k] = v
	}
	if c.Request.Method == http.MethodPost {
		_ = c.Request.ParseForm()
		for k, v := range c.Request.PostForm {
			values[k] = v
		}
	}

	res, err := provider.VerifyNotify(c.Request.Context(), values)
	if err != nil {
		c.String(http.StatusBadRequest, "fail")
		return
	}
	if res.Paid {
		if err := h.shop.FulfillPaidOrder(c.Request.Context(), res.OrderNo, res.GatewayTradeNo, res.PaidAmount, false); err != nil {
			c.String(http.StatusBadRequest, "fail")
			return
		}
	}
	c.String(http.StatusOK, res.AckBody)
}
