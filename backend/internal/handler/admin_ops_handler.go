package handler

import (
	"bytes"
	"encoding/csv"
	"net/http"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/shopspring/decimal"

	"orbit-shop/backend/internal/model"
	"orbit-shop/backend/internal/notify"
)

// --- Site Settings (Public Announcement, Support, Terms + Encrypted SMTP & Alerts) ---

func (h *AdminHandler) GetSiteSettings(c *gin.Context) {
	okJSON(c, h.notifyMgr.GetAdminSettings(c.Request.Context()))
}

func (h *AdminHandler) UpdateSiteSettings(c *gin.Context) {
	var in notify.AdminSiteSettingsDTO
	if err := c.ShouldBindJSON(&in); err != nil {
		errJSON(c, http.StatusBadRequest, "配置参数格式无效")
		return
	}
	updated, err := h.notifyMgr.SaveAdminSettings(c.Request.Context(), in)
	if err != nil {
		errJSON(c, http.StatusInternalServerError, "保存站点设置失败: "+err.Error())
		return
	}
	writeAuditLog(h.db, c, "site_settings.update", "site_settings", "default", gin.H{
		"smtp_enabled":   updated.Ops.SMTPEnabled,
		"notify_enabled": updated.Ops.NotifyEnabled,
		"announcement":   updated.Public.AnnouncementEnabled,
	})
	okJSON(c, updated)
}

func (h *AdminHandler) TestSMTPEmail(c *gin.Context) {
	var req struct {
		ToEmail string `json:"to_email"`
	}
	if err := c.ShouldBindJSON(&req); err != nil || strings.TrimSpace(req.ToEmail) == "" {
		errJSON(c, http.StatusBadRequest, "请填写有效的测试收件邮箱")
		return
	}
	if err := h.notifyMgr.SendTestEmail(c.Request.Context(), req.ToEmail); err != nil {
		errJSON(c, http.StatusBadGateway, "测试发信失败: "+err.Error())
		return
	}
	okJSON(c, gin.H{"sent": true})
}

func (h *AdminHandler) TestAdminAlert(c *gin.Context) {
	if err := h.notifyMgr.SendTestAlert(c.Request.Context()); err != nil {
		errJSON(c, http.StatusBadGateway, "测试告警推送失败: "+err.Error())
		return
	}
	okJSON(c, gin.H{"sent": true})
}

// --- Coupons CRUD ---

func (h *AdminHandler) ListCoupons(c *gin.Context) {
	var list []model.Coupon
	h.db.Order("id DESC").Find(&list)
	okJSON(c, gin.H{"list": list})
}

func (h *AdminHandler) UpsertCoupon(c *gin.Context) {
	var in struct {
		Code          string  `json:"code"`
		Title         string  `json:"title"`
		DiscountType  string  `json:"discount_type"` // fixed | percent
		DiscountValue string  `json:"discount_value"`
		MinAmountCNY  string  `json:"min_amount_cny"`
		MaxUses       int     `json:"max_uses"`
		ProductID     uint    `json:"product_id"`
		ExpiresAt     *string `json:"expires_at"`
		Enabled       bool    `json:"enabled"`
	}
	if err := c.ShouldBindJSON(&in); err != nil {
		errJSON(c, http.StatusBadRequest, "优惠券参数错误")
		return
	}
	code := strings.ToUpper(strings.TrimSpace(in.Code))
	if len(code) < 3 || len(code) > 64 {
		errJSON(c, http.StatusBadRequest, "优惠码长度需在 3-64 位之间")
		return
	}
	discType := strings.ToLower(strings.TrimSpace(in.DiscountType))
	if discType != "fixed" && discType != "percent" {
		discType = "fixed"
	}
	discVal, err := decimal.NewFromString(strings.TrimSpace(in.DiscountValue))
	if err != nil || discVal.LessThanOrEqual(decimal.Zero) {
		errJSON(c, http.StatusBadRequest, "优惠面额/折扣比例必须大于 0")
		return
	}
	if discType == "percent" && discVal.GreaterThan(decimal.NewFromInt(95)) {
		errJSON(c, http.StatusBadRequest, "百分比优惠比例不能超过 95%")
		return
	}
	minAmt := "0.00"
	if strings.TrimSpace(in.MinAmountCNY) != "" {
		if d, err := decimal.NewFromString(strings.TrimSpace(in.MinAmountCNY)); err == nil && !d.IsNegative() {
			minAmt = d.StringFixed(2)
		}
	}
	var exp *time.Time
	if in.ExpiresAt != nil && strings.TrimSpace(*in.ExpiresAt) != "" {
		raw := strings.TrimSpace(*in.ExpiresAt)
		for _, layout := range []string{time.RFC3339, "2006-01-02T15:04", "2006-01-02 15:04:05", "2006-01-02"} {
			if t, pErr := time.Parse(layout, raw); pErr == nil {
				utc := t.UTC()
				exp = &utc
				break
			}
		}
	}

	coupon := model.Coupon{
		Code:          code,
		Title:         strings.TrimSpace(in.Title),
		DiscountType:  discType,
		DiscountValue: discVal.StringFixed(2),
		MinAmountCNY:  minAmt,
		MaxUses:       in.MaxUses,
		ProductID:     in.ProductID,
		ExpiresAt:     exp,
		Enabled:       in.Enabled,
	}

	if idParam := c.Param("id"); idParam != "" {
		id, _ := strconv.Atoi(idParam)
		coupon.ID = uint(id)
		if err := h.db.Model(&model.Coupon{}).Where("id = ?", coupon.ID).
			Select("code", "title", "discount_type", "discount_value", "min_amount_cny", "max_uses", "product_id", "expires_at", "enabled").
			Updates(&coupon).Error; err != nil {
			errJSON(c, http.StatusBadRequest, "更新优惠券失败: "+err.Error())
			return
		}
		writeAuditLog(h.db, c, "coupon.update", "coupon", idParam, gin.H{"code": code})
		okJSON(c, coupon)
		return
	}

	if err := h.db.Create(&coupon).Error; err != nil {
		errJSON(c, http.StatusBadRequest, "创建优惠券失败（可能优惠码已存在）")
		return
	}
	writeAuditLog(h.db, c, "coupon.create", "coupon", strconv.Itoa(int(coupon.ID)), gin.H{"code": code})
	okJSON(c, coupon)
}

func (h *AdminHandler) DeleteCoupon(c *gin.Context) {
	id, _ := strconv.Atoi(c.Param("id"))
	if id <= 0 {
		errJSON(c, http.StatusBadRequest, "无效优惠券 ID")
		return
	}
	_ = h.db.Delete(&model.Coupon{}, id).Error
	writeAuditLog(h.db, c, "coupon.delete", "coupon", c.Param("id"), nil)
	okJSON(c, gin.H{"deleted": true})
}

// --- Order Refund & CDK Recycling ---

func (h *AdminHandler) RefundShopOrder(c *gin.Context) {
	orderNo := c.Param("orderNo")
	var req struct {
		Reason         string `json:"reason"`
		VoidUnusedCDKs *bool  `json:"void_unused_cdks"`
	}
	_ = c.ShouldBindJSON(&req)
	voidCDKs := true
	if req.VoidUnusedCDKs != nil {
		voidCDKs = *req.VoidUnusedCDKs
	}
	res, err := h.shop.RefundOrderAndRecycleCDKs(c.Request.Context(), orderNo, req.Reason, voidCDKs)
	if err != nil {
		errJSON(c, http.StatusBadRequest, err.Error())
		return
	}
	writeAuditLog(h.db, c, "shop_order.refund", "shop_order", orderNo, gin.H{
		"reason":            req.Reason,
		"voided_cdks":       res.VoidedCDKs,
		"already_used_cdks": res.AlreadyUsedCDKs,
	})
	okJSON(c, res)
}

// --- CSV Exports (UTF-8 BOM for direct Excel Chinese compatibility) ---

func (h *AdminHandler) ExportOrdersCSV(c *gin.Context) {
	q := h.db.Model(&model.ShopOrder{})
	if status := c.Query("status"); status != "" && status != "all" {
		q = q.Where("status = ?", status)
	}
	if search := strings.TrimSpace(c.Query("search")); search != "" {
		q = q.Where("order_no LIKE ? OR buyer_email LIKE ? OR gateway_trade_no LIKE ?", "%"+search+"%", "%"+search+"%", "%"+search+"%")
	}
	var orders []model.ShopOrder
	q.Order("id DESC").Limit(2000).Find(&orders)

	var buf bytes.Buffer
	buf.Write([]byte{0xEF, 0xBB, 0xBF}) // UTF-8 BOM
	w := csv.NewWriter(&buf)
	_ = w.Write([]string{
		"订单号", "商品名称", "数量", "单价(CNY)", "实付总额(CNY)", "优惠码", "优惠减免(CNY)",
		"成本(CNY)", "预估毛利(CNY)", "买家邮箱", "支付渠道", "三方交易号", "状态", "创建时间", "发货时间",
	})
	for _, o := range orders {
		profitStr := ""
		if strings.TrimSpace(o.TotalCostCNY) != "" {
			if rev, err1 := decimal.NewFromString(o.TotalAmount); err1 == nil {
				if cost, err2 := decimal.NewFromString(o.TotalCostCNY); err2 == nil {
					profitStr = rev.Sub(cost).StringFixed(2)
				}
			}
		}
		deliv := ""
		if o.DeliveredAt != nil {
			deliv = o.DeliveredAt.Format("2006-01-02 15:04:05")
		}
		_ = w.Write([]string{
			o.OrderNo, o.ProductTitle, strconv.Itoa(o.Quantity), o.UnitPrice, o.TotalAmount,
			o.CouponCode, o.DiscountAmount, o.TotalCostCNY, profitStr, o.BuyerEmail,
			o.PaymentProvider, o.GatewayTradeNo, o.Status, o.CreatedAt.Format("2006-01-02 15:04:05"), deliv,
		})
	}
	w.Flush()
	writeAuditLog(h.db, c, "shop_order.export_csv", "shop_order", "batch", gin.H{"rows": len(orders)})
	c.Header("Content-Disposition", `attachment; filename="guapi-orders-`+time.Now().Format("20060102-150405")+`.csv"`)
	c.Data(http.StatusOK, "text/csv; charset=utf-8", buf.Bytes())
}

func (h *AdminHandler) ExportCDKsCSV(c *gin.Context) {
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
	var cdks []model.CDKCode
	q.Order("id DESC").Limit(5000).Find(&cdks)

	var buf bytes.Buffer
	buf.Write([]byte{0xEF, 0xBB, 0xBF})
	w := csv.NewWriter(&buf)
	_ = w.Write([]string{"卡密(CDK)", "所属商品", "批次号", "状态", "备注", "生成时间"})
	for _, k := range cdks {
		title := ""
		if k.Product != nil {
			title = k.Product.Title
		}
		_ = w.Write([]string{k.Code, title, k.BatchNo, k.Status, k.Note, k.CreatedAt.Format("2006-01-02 15:04:05")})
	}
	w.Flush()
	writeAuditLog(h.db, c, "cdk.export_csv", "cdk", "batch", gin.H{"rows": len(cdks)})
	c.Header("Content-Disposition", `attachment; filename="guapi-cdks-`+time.Now().Format("20060102-150405")+`.csv"`)
	c.Data(http.StatusOK, "text/csv; charset=utf-8", buf.Bytes())
}
