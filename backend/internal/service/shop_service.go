package service

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"time"

	"github.com/shopspring/decimal"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"orbit-shop/backend/internal/config"
	"orbit-shop/backend/internal/crypto"
	"orbit-shop/backend/internal/model"
	"orbit-shop/backend/internal/notify"
	"orbit-shop/backend/internal/payment"
	"orbit-shop/backend/internal/zovocard"
)

var (
	ErrProductNotFound    = errors.New("商品不存在或已下架")
	ErrInsufficientStock  = errors.New("商品库存不足")
	ErrOrderNotFound      = errors.New("订单不存在或查单密码错误")
	ErrInvalidOrderParams = errors.New("下单参数无效")
)

type ShopService struct {
	db        *gorm.DB
	cfg       *config.Config
	payMgr    *payment.Manager
	zovo      *zovocard.Client
	notifyMgr *notify.Manager
}

func NewShopService(db *gorm.DB, cfg *config.Config, payMgr *payment.Manager, zovo *zovocard.Client) *ShopService {
	return &ShopService{db: db, cfg: cfg, payMgr: payMgr, zovo: zovo}
}

func (s *ShopService) SetNotifier(n *notify.Manager) {
	s.notifyMgr = n
}

// PublicProductDTO strictly whitelists customer-facing SKU fields.
// SECURITY: Never expose cost_cny, upstream_provider, orbit_product_code, card_max_usage, or proxy_plan_key to guests.
type PublicProductDTO struct {
	ID               uint   `json:"id"`
	Slug             string `json:"slug"`
	Title            string `json:"title"`
	Subtitle         string `json:"subtitle"`
	Category         string `json:"category"`
	BadgeText        string `json:"badge_text"`
	AccentColor      string `json:"accent_color"`
	PlanBadge        string `json:"plan_badge"`
	FulfillmentType  string `json:"fulfillment_type"`
	ServiceCode      string `json:"service_code"`
	PlanType         string `json:"plan_type"`
	PriceCNY         string `json:"price_cny"`
	OriginalPriceCNY string `json:"original_price_cny"`
	StockMode        string `json:"stock_mode"`
	DetailMarkdown   string `json:"detail_markdown"`
	NoticeMarkdown   string `json:"notice_markdown"`
	SupportMarkdown  string `json:"support_markdown"`
	ShowInRedeem     bool   `json:"show_in_redeem"`
	IsHot            bool   `json:"is_hot"`
	Enabled          bool   `json:"enabled"`
	SortOrder        int    `json:"sort_order"`
	Stock            int64  `json:"stock"`
}

func (s *ShopService) ListPublicProducts(ctx context.Context, category, search string) ([]PublicProductDTO, error) {
	q := s.db.WithContext(ctx).Model(&model.Product{}).Where("enabled = ?", true)
	if strings.TrimSpace(category) != "" && category != "all" && category != "全部商品" {
		q = q.Where("category = ?", category)
	}
	if strings.TrimSpace(search) != "" {
		like := "%" + strings.TrimSpace(search) + "%"
		q = q.Where("title LIKE ? OR subtitle LIKE ? OR plan_type LIKE ?", like, like, like)
	}
	var products []model.Product
	if err := q.Order("sort_order ASC, id ASC").Find(&products).Error; err != nil {
		return nil, err
	}
	return s.attachStock(ctx, products)
}

func (s *ShopService) GetPublicProductBySlug(ctx context.Context, slug string) (*PublicProductDTO, error) {
	var p model.Product
	if err := s.db.WithContext(ctx).Where("slug = ? AND enabled = ?", slug, true).First(&p).Error; err != nil {
		return nil, ErrProductNotFound
	}
	list, err := s.attachStock(ctx, []model.Product{p})
	if err != nil || len(list) == 0 {
		return nil, err
	}
	return &list[0], nil
}

func sanitizePublicCopy(s string) string {
	if s == "" {
		return ""
	}
	replacer := strings.NewReplacer(
		"ZovoCard 官方直充通道", "官方直充通道",
		"Orbitcard 官方直充通道", "官方直充通道",
		"ZovoCard ", "",
		"Orbitcard ", "",
		"ZovoCard", "平台",
		"Orbitcard", "平台",
		"Google Gemini Google AI ", "Google AI ",
		"Claude AI Claude ", "Claude ",
		"Grok (x.ai) Grok ", "Grok ",
		"Hermes (Nous) Hermes ", "Hermes ",
		"opencode.ai opencode ", "opencode ",
		"Devin AI Devin ", "Devin ",
	)
	return strings.TrimSpace(replacer.Replace(s))
}

func (s *ShopService) attachStock(ctx context.Context, products []model.Product) ([]PublicProductDTO, error) {
	ids := make([]uint, 0, len(products))
	for _, p := range products {
		ids = append(ids, p.ID)
	}
	stockMap := map[uint]int64{}
	if len(ids) > 0 {
		type row struct {
			ProductID uint
			Cnt       int64
		}
		var rows []row
		if err := s.db.WithContext(ctx).Model(&model.CDKCode{}).
			Select("product_id, COUNT(*) as cnt").
			Where("product_id IN ? AND status = ?", ids, "available").
			Group("product_id").
			Scan(&rows).Error; err != nil {
			return nil, err
		}
		for _, r := range rows {
			stockMap[r.ProductID] = r.Cnt
		}
	}

	out := make([]PublicProductDTO, 0, len(products))
	for _, p := range products {
		st := stockMap[p.ID]
		if p.StockMode == "auto_generate" || p.FulfillmentType == "proxy_ip" {
			st = 999
		}
		out = append(out, PublicProductDTO{
			ID:               p.ID,
			Slug:             p.Slug,
			Title:            sanitizePublicCopy(p.Title),
			Subtitle:         sanitizePublicCopy(p.Subtitle),
			Category:         p.Category,
			BadgeText:        p.BadgeText,
			AccentColor:      p.AccentColor,
			PlanBadge:        p.PlanBadge,
			FulfillmentType:  p.FulfillmentType,
			ServiceCode:      p.ServiceCode,
			PlanType:         p.PlanType,
			PriceCNY:         p.PriceCNY,
			OriginalPriceCNY: p.OriginalPriceCNY,
			StockMode:        p.StockMode,
			DetailMarkdown:   sanitizePublicCopy(p.DetailMarkdown),
			NoticeMarkdown:   sanitizePublicCopy(p.NoticeMarkdown),
			SupportMarkdown:  sanitizePublicCopy(p.SupportMarkdown),
			ShowInRedeem:     p.ShowInRedeem,
			IsHot:            p.IsHot,
			Enabled:          p.Enabled,
			SortOrder:        p.SortOrder,
			Stock:            st,
		})
	}
	return out, nil
}

// AgentProductDTO strictly whitelists wholesale reseller fields.
// SECURITY: Never expose true upstream cost_cny, upstream_provider, payment_region, or card pool internals to agents.
type AgentProductDTO struct {
	ID              uint   `json:"id"`
	Slug            string `json:"slug"`
	Title           string `json:"title"`
	Subtitle        string `json:"subtitle"`
	Category        string `json:"category"`
	BadgeText       string `json:"badge_text"`
	AccentColor     string `json:"accent_color"`
	PlanBadge       string `json:"plan_badge"`
	FulfillmentType string `json:"fulfillment_type"`
	ServiceCode     string `json:"service_code"`
	PlanType        string `json:"plan_type"`
	RetailPriceCNY  string `json:"retail_price_cny"`
	AgentPriceCNY   string `json:"agent_price_cny"`
	PricingMode     string `json:"pricing_mode"` // fixed | discount
	ProfitCNY       string `json:"profit_cny"`
	MarginPercent   string `json:"margin_percent"`
	StockMode       string `json:"stock_mode"`
	IsHot           bool   `json:"is_hot"`
	SortOrder       int    `json:"sort_order"`
	Stock           int64  `json:"stock"`
}

// ComputeAgentPrice applies exact per-product agent_price_cny first, falling back to agent's tier discount_percent.
func ComputeAgentPrice(prod *model.Product, agent *model.AgentAccount) (decimal.Decimal, string) {
	retail, err := decimal.NewFromString(strings.TrimSpace(prod.PriceCNY))
	if err != nil || retail.LessThanOrEqual(decimal.Zero) {
		retail = decimal.NewFromFloat(0.01)
	}
	if rawFixed := strings.TrimSpace(prod.AgentPriceCNY); rawFixed != "" {
		if fixed, fErr := decimal.NewFromString(rawFixed); fErr == nil && fixed.GreaterThan(decimal.Zero) {
			return fixed.Round(2), "fixed"
		}
	}
	discPct := decimal.NewFromInt(85)
	if agent != nil && strings.TrimSpace(agent.DiscountPercent) != "" {
		if d, dErr := decimal.NewFromString(strings.TrimSpace(agent.DiscountPercent)); dErr == nil && d.GreaterThan(decimal.Zero) && d.LessThanOrEqual(decimal.NewFromInt(100)) {
			discPct = d
		}
	}
	calc := retail.Mul(discPct).Div(decimal.NewFromInt(100)).Round(2)
	minPrice := decimal.NewFromFloat(0.01)
	if calc.LessThan(minPrice) {
		calc = minPrice
	}
	return calc, "discount"
}

func (s *ShopService) ListAgentProducts(ctx context.Context, agent *model.AgentAccount, category, search string) ([]AgentProductDTO, error) {
	q := s.db.WithContext(ctx).Model(&model.Product{}).Where("enabled = ?", true)
	if strings.TrimSpace(category) != "" && category != "all" && category != "全部商品" {
		q = q.Where("category = ?", category)
	}
	if strings.TrimSpace(search) != "" {
		like := "%" + strings.TrimSpace(search) + "%"
		q = q.Where("title LIKE ? OR subtitle LIKE ? OR plan_type LIKE ?", like, like, like)
	}
	var products []model.Product
	if err := q.Order("sort_order ASC, id ASC").Find(&products).Error; err != nil {
		return nil, err
	}

	ids := make([]uint, 0, len(products))
	for _, p := range products {
		ids = append(ids, p.ID)
	}
	stockMap := map[uint]int64{}
	if len(ids) > 0 {
		type row struct {
			ProductID uint
			Cnt       int64
		}
		var rows []row
		if err := s.db.WithContext(ctx).Model(&model.CDKCode{}).
			Select("product_id, COUNT(*) as cnt").
			Where("product_id IN ? AND status = ?", ids, "available").
			Group("product_id").
			Scan(&rows).Error; err != nil {
			return nil, err
		}
		for _, r := range rows {
			stockMap[r.ProductID] = r.Cnt
		}
	}

	out := make([]AgentProductDTO, 0, len(products))
	for _, p := range products {
		st := stockMap[p.ID]
		if p.StockMode == "auto_generate" || p.FulfillmentType == "proxy_ip" {
			st = 999
		}
		retail, _ := decimal.NewFromString(strings.TrimSpace(p.PriceCNY))
		agentPrice, mode := ComputeAgentPrice(&p, agent)
		profit := retail.Sub(agentPrice)
		marginPct := decimal.Zero
		if retail.GreaterThan(decimal.Zero) {
			marginPct = profit.Div(retail).Mul(decimal.NewFromInt(100)).Round(1)
		}
		out = append(out, AgentProductDTO{
			ID:              p.ID,
			Slug:            p.Slug,
			Title:           sanitizePublicCopy(p.Title),
			Subtitle:        sanitizePublicCopy(p.Subtitle),
			Category:        p.Category,
			BadgeText:       p.BadgeText,
			AccentColor:     p.AccentColor,
			PlanBadge:       p.PlanBadge,
			FulfillmentType: p.FulfillmentType,
			ServiceCode:     p.ServiceCode,
			PlanType:        p.PlanType,
			RetailPriceCNY:  retail.StringFixed(2),
			AgentPriceCNY:   agentPrice.StringFixed(2),
			PricingMode:     mode,
			ProfitCNY:       profit.StringFixed(2),
			MarginPercent:   marginPct.StringFixed(1),
			StockMode:       p.StockMode,
			IsHot:           p.IsHot,
			SortOrder:       p.SortOrder,
			Stock:           st,
		})
	}
	return out, nil
}

type CreateOrderInput struct {
	ProductID       uint                `json:"product_id"`
	Quantity        int                 `json:"quantity"`
	BuyerEmail      string              `json:"buyer_email"`
	QueryPassword   string              `json:"query_password"`
	PaymentProvider string              `json:"payment_provider"`
	PaymentChannel  string              `json:"payment_channel"`
	CouponCode      string              `json:"coupon_code"`
	Agent           *model.AgentAccount `json:"-"` // Server-only: populated exclusively by AgentHandler
}

type CouponPreviewDTO struct {
	Valid          bool   `json:"valid"`
	Code           string `json:"code"`
	Title          string `json:"title,omitempty"`
	DiscountAmount string `json:"discount_amount"`
	OriginalAmount string `json:"original_amount"`
	FinalAmount    string `json:"final_amount"`
	Message        string `json:"message,omitempty"`
}

func computeCouponDiscount(tx *gorm.DB, rawCode string, prod model.Product, subtotal decimal.Decimal, consume bool) (couponCode string, discount decimal.Decimal, couponTitle string, err error) {
	code := strings.ToUpper(strings.TrimSpace(rawCode))
	if code == "" {
		return "", decimal.Zero, "", nil
	}
	var c model.Coupon
	q := tx.Where("code = ?", code)
	if consume {
		q = q.Clauses(clause.Locking{Strength: "UPDATE"})
	}
	if qErr := q.First(&c).Error; qErr != nil {
		return "", decimal.Zero, "", errors.New("优惠码不存在")
	}
	if !c.Enabled {
		return "", decimal.Zero, "", errors.New("该优惠码已停用")
	}
	if c.ExpiresAt != nil && c.ExpiresAt.Before(time.Now().UTC()) {
		return "", decimal.Zero, "", errors.New("该优惠码已过期")
	}
	if c.MaxUses > 0 && c.UsedCount >= c.MaxUses {
		return "", decimal.Zero, "", errors.New("该优惠码已领完/达到使用上限")
	}
	if c.ProductID > 0 && c.ProductID != prod.ID {
		return "", decimal.Zero, "", errors.New("该优惠码不适用于当前商品")
	}
	if minAmt, mErr := decimal.NewFromString(strings.TrimSpace(c.MinAmountCNY)); mErr == nil && minAmt.GreaterThan(decimal.Zero) {
		if subtotal.LessThan(minAmt) {
			return "", decimal.Zero, "", fmt.Errorf("订单金额满 ¥%s 才可使用该优惠码", minAmt.StringFixed(2))
		}
	}
	val, vErr := decimal.NewFromString(strings.TrimSpace(c.DiscountValue))
	if vErr != nil || val.LessThanOrEqual(decimal.Zero) {
		return "", decimal.Zero, "", errors.New("优惠码配置无效")
	}
	if strings.ToLower(c.DiscountType) == "percent" {
		// e.g. 10 means 10% off (九折)
		if val.GreaterThan(decimal.NewFromInt(95)) {
			val = decimal.NewFromInt(95)
		}
		discount = subtotal.Mul(val).Div(decimal.NewFromInt(100)).Round(2)
	} else {
		discount = val.Round(2)
	}
	// Never reduce order below ¥0.01
	minPayable := decimal.NewFromFloat(0.01)
	if subtotal.Sub(discount).LessThan(minPayable) {
		discount = subtotal.Sub(minPayable)
		if discount.IsNegative() {
			discount = decimal.Zero
		}
	}
	if consume {
		if uErr := tx.Model(&model.Coupon{}).Where("id = ?", c.ID).
			UpdateColumn("used_count", gorm.Expr("used_count + 1")).Error; uErr != nil {
			return "", decimal.Zero, "", uErr
		}
	}
	return c.Code, discount, c.Title, nil
}

func (s *ShopService) ValidateCoupon(ctx context.Context, rawCode string, productID uint, quantity int) (*CouponPreviewDTO, error) {
	if quantity < 1 {
		quantity = 1
	}
	var prod model.Product
	if err := s.db.WithContext(ctx).Where("id = ? AND enabled = ?", productID, true).First(&prod).Error; err != nil {
		return nil, ErrProductNotFound
	}
	unitPrice, err := decimal.NewFromString(prod.PriceCNY)
	if err != nil {
		return nil, errors.New("商品价格无效")
	}
	subtotal := unitPrice.Mul(decimal.NewFromInt(int64(quantity)))
	code, disc, title, cErr := computeCouponDiscount(s.db.WithContext(ctx), rawCode, prod, subtotal, false)
	if cErr != nil {
		return &CouponPreviewDTO{
			Valid:          false,
			Code:           strings.ToUpper(strings.TrimSpace(rawCode)),
			DiscountAmount: "0.00",
			OriginalAmount: subtotal.StringFixed(2),
			FinalAmount:    subtotal.StringFixed(2),
			Message:        cErr.Error(),
		}, nil
	}
	finalAmt := subtotal.Sub(disc)
	return &CouponPreviewDTO{
		Valid:          true,
		Code:           code,
		Title:          title,
		DiscountAmount: disc.StringFixed(2),
		OriginalAmount: subtotal.StringFixed(2),
		FinalAmount:    finalAmt.StringFixed(2),
		Message:        fmt.Sprintf("已优惠 ¥%s", disc.StringFixed(2)),
	}, nil
}

type CreateOrderResult struct {
	Order       *model.ShopOrder        `json:"order"`
	Payment     *payment.CreateResponse `json:"payment"`
	AccessToken string                  `json:"access_token"`
}

func (s *ShopService) CreateOrder(ctx context.Context, in CreateOrderInput, clientIP string) (*CreateOrderResult, error) {
	maxQty := 20
	if in.Agent != nil {
		maxQty = 50
	}
	if in.ProductID == 0 || in.Quantity < 1 || in.Quantity > maxQty {
		return nil, ErrInvalidOrderParams
	}
	in.BuyerEmail = strings.TrimSpace(in.BuyerEmail)
	in.QueryPassword = strings.TrimSpace(in.QueryPassword)
	if in.BuyerEmail == "" || !strings.Contains(in.BuyerEmail, "@") {
		return nil, errors.New("请填写有效的接收邮箱")
	}
	if len(in.QueryPassword) < 4 {
		return nil, errors.New("查单密码至少 4 位")
	}

	provider, err := s.payMgr.GetProvider(in.PaymentProvider)
	if err != nil {
		return nil, fmt.Errorf("支付渠道不可用: %w", err)
	}

	pwHash, err := crypto.HashPassword(in.QueryPassword)
	if err != nil {
		return nil, err
	}

	orderNo := crypto.GenerateOrderNo("ORD")
	expiresAt := time.Now().UTC().Add(15 * time.Minute)
	var createdOrder model.ShopOrder

	err = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var prod model.Product
		if err := tx.Where("id = ? AND enabled = ?", in.ProductID, true).First(&prod).Error; err != nil {
			return ErrProductNotFound
		}

		// Server-side authoritative pricing using shopspring/decimal
		var unitPrice decimal.Decimal
		if in.Agent != nil {
			unitPrice, _ = ComputeAgentPrice(&prod, in.Agent)
		} else {
			var pErr error
			unitPrice, pErr = decimal.NewFromString(prod.PriceCNY)
			if pErr != nil || unitPrice.LessThanOrEqual(decimal.Zero) {
				return errors.New("商品价格配置无效")
			}
		}
		subtotal := unitPrice.Mul(decimal.NewFromInt(int64(in.Quantity)))
		couponCode := ""
		discountAmtStr := ""
		if in.Agent == nil && strings.TrimSpace(in.CouponCode) != "" {
			cc, disc, _, cErr := computeCouponDiscount(tx, in.CouponCode, prod, subtotal, true)
			if cErr != nil {
				return cErr
			}
			couponCode = cc
			discountAmtStr = disc.StringFixed(2)
			subtotal = subtotal.Sub(disc)
		}
		totalAmount := subtotal.StringFixed(2)
		unitCostStr := ""
		totalCostStr := ""
		if strings.TrimSpace(prod.CostCNY) != "" {
			if unitCost, cErr := decimal.NewFromString(strings.TrimSpace(prod.CostCNY)); cErr == nil && unitCost.GreaterThanOrEqual(decimal.Zero) {
				unitCostStr = unitCost.StringFixed(2)
				totalCostStr = unitCost.Mul(decimal.NewFromInt(int64(in.Quantity))).StringFixed(2)
			}
		}

		var reservedIDs []uint
		if prod.FulfillmentType != "proxy_ip" && prod.StockMode != "auto_generate" {
			var cdks []model.CDKCode
			q := tx.Where("product_id = ? AND status = ?", prod.ID, "available").Order("id ASC").Limit(in.Quantity)
			if s.cfg.DBDriver == "postgres" {
				q = q.Clauses(clause.Locking{Strength: "UPDATE", Options: "SKIP LOCKED"})
			}
			if err := q.Find(&cdks).Error; err != nil {
				return err
			}
			if len(cdks) < in.Quantity {
				return ErrInsufficientStock
			}
			for _, c := range cdks {
				reservedIDs = append(reservedIDs, c.ID)
			}
		}

		var agentID *uint
		agentName := ""
		if in.Agent != nil {
			aid := in.Agent.ID
			agentID = &aid
			agentName = in.Agent.Name
		}

		createdOrder = model.ShopOrder{
			OrderNo:           orderNo,
			ProductID:         prod.ID,
			ProductTitle:      prod.Title,
			Quantity:          in.Quantity,
			UnitPrice:         unitPrice.StringFixed(2),
			TotalAmount:       totalAmount,
			UnitCostCNY:       unitCostStr,
			TotalCostCNY:      totalCostStr,
			CouponCode:        couponCode,
			DiscountAmount:    discountAmtStr,
			AgentID:           agentID,
			AgentName:         agentName,
			BuyerEmail:        in.BuyerEmail,
			QueryPasswordHash: pwHash,
			PaymentProvider:   provider.Name(),
			PaymentChannel:    in.PaymentChannel,
			Status:            "pending_payment",
			ExpiresAt:         expiresAt,
			ClientIP:          clientIP,
		}
		if err := tx.Create(&createdOrder).Error; err != nil {
			return err
		}

		if len(reservedIDs) > 0 {
			if err := tx.Model(&model.CDKCode{}).
				Where("id IN ? AND status = ?", reservedIDs, "available").
				Updates(map[string]any{
					"status":         "reserved",
					"shop_order_id":  createdOrder.ID,
					"reserved_until": &expiresAt,
				}).Error; err != nil {
				return err
			}
		}
		return nil
	})
	if err != nil {
		return nil, err
	}

	accessToken := crypto.SignOrderAccessToken(s.cfg.MasterKey, createdOrder.OrderNo)
	notifyURL := fmt.Sprintf("%s/api/v1/webhooks/payment/%s", s.cfg.APIPublicURL, provider.Name())
	returnURL := fmt.Sprintf("%s/orders?order_no=%s&token=%s", s.cfg.AppBaseURL, createdOrder.OrderNo, accessToken)

	payResp, err := provider.CreatePayment(ctx, payment.CreateRequest{
		OrderNo:   createdOrder.OrderNo,
		Subject:   fmt.Sprintf("%s x%d", createdOrder.ProductTitle, createdOrder.Quantity),
		AmountCNY: createdOrder.TotalAmount,
		Channel:   in.PaymentChannel,
		NotifyURL: notifyURL,
		ReturnURL: returnURL,
		ClientIP:  clientIP,
	})
	if err != nil {
		// Payment creation failed -> expire order and release reserved CDKs immediately
		_ = s.CancelOrderAndRelease(ctx, createdOrder.OrderNo)
		return nil, fmt.Errorf("创建支付单失败: %w", err)
	}

	_ = s.db.WithContext(ctx).Model(&createdOrder).Updates(map[string]any{
		"pay_url": payResp.PayURL,
		"qr_code": payResp.QRCode,
	}).Error
	createdOrder.PayURL = payResp.PayURL
	createdOrder.QRCode = payResp.QRCode

	return &CreateOrderResult{
		Order:       &createdOrder,
		Payment:     payResp,
		AccessToken: accessToken,
	}, nil
}

// FulfillPaidOrder idempotently marks a ShopOrder as paid and binds/generates CDKs or purchases ZovoCard residential IPs.
func (s *ShopService) FulfillPaidOrder(ctx context.Context, orderNo, gatewayTradeNo, paidAmount string, skipAmountCheck bool) error {
	now := time.Now().UTC()
	var (
		needProxyFulfill bool
		proxyOrder       model.ShopOrder
		proxyProd        model.Product
		justDelivered    bool
		deliveredOrder   model.ShopOrder
	)

	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var order model.ShopOrder
		q := tx.Where("order_no = ?", orderNo)
		if s.cfg.DBDriver == "postgres" {
			q = q.Clauses(clause.Locking{Strength: "UPDATE"})
		}
		if err := q.First(&order).Error; err != nil {
			return err
		}

		// Idempotent: already delivered
		if order.Status == "delivered" {
			return nil
		}

		var prod model.Product
		if err := tx.First(&prod, order.ProductID).Error; err != nil {
			return err
		}

		// If already paid & non-proxy, idempotent no-op; if proxy_ip, retry proxy purchase idempotently
		if order.Status == "paid" {
			if prod.FulfillmentType == "proxy_ip" {
				needProxyFulfill = true
				proxyOrder = order
				proxyProd = prod
			}
			return nil
		}

		if !skipAmountCheck {
			if err := payment.VerifyExactAmount(order.TotalAmount, paidAmount); err != nil {
				return err
			}
		}

		if prod.FulfillmentType == "proxy_ip" {
			if err := tx.Model(&model.Product{}).Where("id = ?", prod.ID).
				UpdateColumn("sold_count", gorm.Expr("sold_count + ?", order.Quantity)).Error; err != nil {
				return err
			}
			if err := tx.Model(&order).Updates(map[string]any{
				"status":           "paid",
				"gateway_trade_no": gatewayTradeNo,
				"paid_at":          &now,
			}).Error; err != nil {
				return err
			}
			needProxyFulfill = true
			proxyOrder = order
			proxyProd = prod
			return nil
		}

		// Check already-reserved CDKs attached to this order
		var reserved []model.CDKCode
		if err := tx.Where("shop_order_id = ? AND status = ?", order.ID, "reserved").Find(&reserved).Error; err != nil {
			return err
		}

		needed := order.Quantity - len(reserved)
		// Activate reserved CDKs so they become usable (status='available' for redemption, bound to shop_order_id)
		if len(reserved) > 0 {
			ids := make([]uint, 0, len(reserved))
			for _, c := range reserved {
				ids = append(ids, c.ID)
			}
			if err := tx.Model(&model.CDKCode{}).Where("id IN ?", ids).Updates(map[string]any{
				"status":         "available",
				"reserved_until": nil,
			}).Error; err != nil {
				return err
			}
		}

		// If more CDKs are needed (e.g. auto_generate mode or late callback after reservation expired)
		if needed > 0 {
			if prod.StockMode == "auto_generate" {
				for i := 0; i < needed; i++ {
					code, err := crypto.GenerateCDK(prod.CDKPrefix)
					if err != nil {
						return err
					}
					if err := tx.Create(&model.CDKCode{
						Code:        code,
						ProductID:   prod.ID,
						BatchNo:     "AUTO-" + order.OrderNo,
						Status:      "available",
						ShopOrderID: &order.ID,
						Note:        "支付成功自动生成",
					}).Error; err != nil {
						return err
					}
				}
			} else {
				var extra []model.CDKCode
				eq := tx.Where("product_id = ? AND status = ? AND shop_order_id IS NULL", prod.ID, "available").Order("id ASC").Limit(needed)
				if s.cfg.DBDriver == "postgres" {
					eq = eq.Clauses(clause.Locking{Strength: "UPDATE", Options: "SKIP LOCKED"})
				}
				if err := eq.Find(&extra).Error; err != nil {
					return err
				}
				for _, c := range extra {
					if err := tx.Model(&model.CDKCode{}).Where("id = ?", c.ID).Updates(map[string]any{
						"shop_order_id":  order.ID,
						"reserved_until": nil,
					}).Error; err != nil {
						return err
					}
				}
			}
		}

		if err := tx.Model(&model.Product{}).Where("id = ?", prod.ID).
			UpdateColumn("sold_count", gorm.Expr("sold_count + ?", order.Quantity)).Error; err != nil {
			return err
		}

		if err := tx.Model(&order).Updates(map[string]any{
			"status":           "delivered",
			"gateway_trade_no": gatewayTradeNo,
			"paid_at":          &now,
			"delivered_at":     &now,
		}).Error; err != nil {
			return err
		}
		justDelivered = true
		order.Status = "delivered"
		order.GatewayTradeNo = gatewayTradeNo
		deliveredOrder = order
		return nil
	})
	if err != nil {
		return err
	}

	// Execute ZovoCard static residential proxy purchase outside the DB lock (idempotent via Idempotency-Key)
	if needProxyFulfill {
		if s.zovo == nil || !s.zovo.IsConfigured() {
			return errors.New("订单已标记付款，但 ZovoCard 通道尚未配置，无法自动采购家宽 IP")
		}
		if strings.TrimSpace(proxyProd.ProxyPlanKey) == "" {
			return errors.New("商品未配置家宽套餐标识 proxy_plan_key")
		}
		ips, pErr := s.zovo.CreateProxyOrder(ctx, proxyProd.ProxyPlanKey, proxyOrder.Quantity, "proxy-"+proxyOrder.OrderNo)
		if pErr != nil {
			return fmt.Errorf("采购 ZovoCard 家宽 IP 失败（订单已保留已付状态，可安全重试）: %w", pErr)
		}
		deliverTime := time.Now().UTC()
		var plainProxies []model.ProxyOrderItem
		if txErr := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
			for _, ip := range ips {
				item := model.ProxyOrderItem{
					ShopOrderID:   proxyOrder.ID,
					OrderNo:       proxyOrder.OrderNo,
					BuyerEmail:    proxyOrder.BuyerEmail,
					ZovoProxyID:   ip.ID,
					PlanKey:       ip.PlanKey,
					ISPLocationCN: ip.ISPLocationCN,
					ISPLocation:   ip.ISPLocation,
					Days:          ip.Days,
					RawIP:         crypto.EncryptField(s.cfg.MasterKey, ip.IP),
					DirectIP:      crypto.EncryptField(s.cfg.MasterKey, ip.DirectIP),
					ExpireTime:    ip.ExpireTime,
					Status:        "active",
				}
				var existing model.ProxyOrderItem
				if tx.Where("shop_order_id = ? AND zovo_proxy_id = ?", proxyOrder.ID, ip.ID).First(&existing).Error != nil {
					if err := tx.Create(&item).Error; err != nil {
						return err
					}
				}
				plainCopy := item
				plainCopy.RawIP = ip.IP
				plainCopy.DirectIP = ip.DirectIP
				plainProxies = append(plainProxies, plainCopy)
			}
			return tx.Model(&model.ShopOrder{}).Where("id = ?", proxyOrder.ID).Updates(map[string]any{
				"status":       "delivered",
				"delivered_at": &deliverTime,
			}).Error
		}); txErr != nil {
			return txErr
		}
		if s.notifyMgr != nil {
			proxyOrder.Status = "delivered"
			s.notifyMgr.SendOrderDeliveryEmailAsync(proxyOrder, nil, plainProxies)
			s.notifyMgr.AlertOrderPaidAsync(proxyOrder)
		}
		return nil
	}

	if justDelivered && s.notifyMgr != nil {
		var rows []model.CDKCode
		_ = s.db.WithContext(ctx).Where("shop_order_id = ?", deliveredOrder.ID).Order("id ASC").Find(&rows).Error
		codes := make([]string, 0, len(rows))
		for _, r := range rows {
			codes = append(codes, r.Code)
		}
		s.notifyMgr.SendOrderDeliveryEmailAsync(deliveredOrder, codes, nil)
		s.notifyMgr.AlertOrderPaidAsync(deliveredOrder)
	}

	return nil
}

type RefundOrderResult struct {
	Order           model.ShopOrder `json:"order"`
	VoidedCDKs      int64           `json:"voided_cdks"`
	AlreadyUsedCDKs int64           `json:"already_used_cdks"`
}

// RefundOrderAndRecycleCDKs marks a paid/delivered order refunded and voids any unredeemed CDKs attached to it.
func (s *ShopService) RefundOrderAndRecycleCDKs(ctx context.Context, orderNo, reason string, voidUnusedCDKs bool) (*RefundOrderResult, error) {
	now := time.Now().UTC()
	var res RefundOrderResult
	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var order model.ShopOrder
		if err := tx.Where("order_no = ?", strings.TrimSpace(orderNo)).First(&order).Error; err != nil {
			return ErrOrderNotFound
		}
		if order.Status == "refunded" {
			res.Order = order
			return nil
		}
		if order.Status != "paid" && order.Status != "delivered" {
			return errors.New("仅已支付或已发货订单支持标记退款")
		}

		var usedCount int64
		_ = tx.Model(&model.CDKCode{}).Where("shop_order_id = ? AND status IN ?", order.ID, []string{"used", "redeeming"}).Count(&usedCount).Error
		res.AlreadyUsedCDKs = usedCount

		if voidUnusedCDKs {
			upd := tx.Model(&model.CDKCode{}).
				Where("shop_order_id = ? AND status IN ?", order.ID, []string{"available", "reserved"}).
				Updates(map[string]any{
					"status": "void",
					"note":   "订单退款作废:" + order.OrderNo,
				})
			if upd.Error != nil {
				return upd.Error
			}
			res.VoidedCDKs = upd.RowsAffected
		}

		if err := tx.Model(&order).Updates(map[string]any{
			"status":        "refunded",
			"refunded_at":   &now,
			"refund_reason": strings.TrimSpace(reason),
		}).Error; err != nil {
			return err
		}
		order.Status = "refunded"
		order.RefundedAt = &now
		order.RefundReason = strings.TrimSpace(reason)
		res.Order = order
		return nil
	})
	if err != nil {
		return nil, err
	}
	return &res, nil
}

func (s *ShopService) CancelOrderAndRelease(ctx context.Context, orderNo string) error {
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var order model.ShopOrder
		if err := tx.Where("order_no = ? AND status = ?", orderNo, "pending_payment").First(&order).Error; err != nil {
			return nil
		}
		if err := tx.Model(&model.CDKCode{}).
			Where("shop_order_id = ? AND status = ?", order.ID, "reserved").
			Updates(map[string]any{
				"status":         "available",
				"shop_order_id":  nil,
				"reserved_until": nil,
			}).Error; err != nil {
			return err
		}
		return tx.Model(&order).Update("status", "expired").Error
	})
}

func (s *ShopService) ReleaseExpiredOrders(ctx context.Context) (int, error) {
	now := time.Now().UTC()
	var expired []model.ShopOrder
	if err := s.db.WithContext(ctx).Where("status = ? AND expires_at < ?", "pending_payment", now).Limit(100).Find(&expired).Error; err != nil {
		return 0, err
	}
	count := 0
	for _, o := range expired {
		if err := s.CancelOrderAndRelease(ctx, o.OrderNo); err == nil {
			count++
		}
	}
	return count, nil
}

type OrderDetailDTO struct {
	Order      model.ShopOrder        `json:"order"`
	CDKs       []string               `json:"cdks"`
	ProxyItems []model.ProxyOrderItem `json:"proxy_items,omitempty"`
}

func (s *ShopService) QueryOrderByNo(ctx context.Context, orderNo, queryPassword, accessToken string) (*OrderDetailDTO, error) {
	var order model.ShopOrder
	if err := s.db.WithContext(ctx).Where("order_no = ?", strings.TrimSpace(orderNo)).First(&order).Error; err != nil {
		return nil, ErrOrderNotFound
	}
	authorized := false
	if accessToken != "" && crypto.VerifyOrderAccessToken(s.cfg.MasterKey, order.OrderNo, accessToken) {
		authorized = true
	} else if queryPassword != "" && crypto.VerifyPassword(order.QueryPasswordHash, queryPassword) {
		authorized = true
	}
	if !authorized {
		return nil, ErrOrderNotFound
	}
	return s.buildOrderDetailDTO(ctx, order)
}

func (s *ShopService) QueryOrdersByEmail(ctx context.Context, email, queryPassword string) ([]OrderDetailDTO, error) {
	email = strings.TrimSpace(email)
	if email == "" || queryPassword == "" {
		return nil, ErrOrderNotFound
	}
	var orders []model.ShopOrder
	if err := s.db.WithContext(ctx).Where("buyer_email = ?", email).Order("created_at DESC").Limit(20).Find(&orders).Error; err != nil {
		return nil, err
	}
	var out []OrderDetailDTO
	for _, o := range orders {
		if crypto.VerifyPassword(o.QueryPasswordHash, queryPassword) {
			dto, err := s.buildOrderDetailDTO(ctx, o)
			if err == nil {
				out = append(out, *dto)
			}
		}
	}
	if len(out) == 0 {
		return nil, ErrOrderNotFound
	}
	return out, nil
}

func (s *ShopService) buildOrderDetailDTO(ctx context.Context, order model.ShopOrder) (*OrderDetailDTO, error) {
	var cdks []string
	var proxyItems []model.ProxyOrderItem
	if order.Status == "delivered" || order.Status == "paid" {
		var rows []model.CDKCode
		if err := s.db.WithContext(ctx).Where("shop_order_id = ?", order.ID).Order("id ASC").Find(&rows).Error; err != nil {
			return nil, err
		}
		for _, r := range rows {
			cdks = append(cdks, r.Code)
		}

		if err := s.db.WithContext(ctx).Where("shop_order_id = ?", order.ID).Order("id ASC").Find(&proxyItems).Error; err == nil && len(proxyItems) > 0 {
			for i := range proxyItems {
				proxyItems[i].RawIP = crypto.DecryptField(s.cfg.MasterKey, proxyItems[i].RawIP)
				proxyItems[i].DirectIP = crypto.DecryptField(s.cfg.MasterKey, proxyItems[i].DirectIP)
			}
			// Per ZovoCard Proxy API §4.3: always refresh latest direct_ip before presenting to customer
			if s.zovo != nil && s.zovo.IsConfigured() {
				if liveIPs, lErr := s.zovo.ListProxyIPs(ctx); lErr == nil && len(liveIPs) > 0 {
					byID := make(map[int64]zovocard.ProxyIP, len(liveIPs))
					for _, ip := range liveIPs {
						byID[ip.ID] = ip
					}
					for i := range proxyItems {
						if live, ok := byID[proxyItems[i].ZovoProxyID]; ok {
							changed := false
							if live.DirectIP != "" && live.DirectIP != proxyItems[i].DirectIP {
								proxyItems[i].DirectIP = live.DirectIP
								changed = true
							}
							if live.ExpireTime != "" && live.ExpireTime != proxyItems[i].ExpireTime {
								proxyItems[i].ExpireTime = live.ExpireTime
								changed = true
							}
							if changed {
								_ = s.db.WithContext(ctx).Model(&model.ProxyOrderItem{}).Where("id = ?", proxyItems[i].ID).Updates(map[string]any{
									"direct_ip":   crypto.EncryptField(s.cfg.MasterKey, proxyItems[i].DirectIP),
									"expire_time": proxyItems[i].ExpireTime,
								}).Error
							}
						}
					}
				}
			}
		}
	}
	return &OrderDetailDTO{Order: order, CDKs: cdks, ProxyItems: proxyItems}, nil
}
