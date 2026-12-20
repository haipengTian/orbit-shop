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
	"orbit-shop/backend/internal/payment"
)

var (
	ErrProductNotFound    = errors.New("商品不存在或已下架")
	ErrInsufficientStock  = errors.New("商品库存不足")
	ErrOrderNotFound      = errors.New("订单不存在或查单密码错误")
	ErrInvalidOrderParams = errors.New("下单参数无效")
)

type ShopService struct {
	db     *gorm.DB
	cfg    *config.Config
	payMgr *payment.Manager
}

func NewShopService(db *gorm.DB, cfg *config.Config, payMgr *payment.Manager) *ShopService {
	return &ShopService{db: db, cfg: cfg, payMgr: payMgr}
}

type PublicProductDTO struct {
	model.Product
	Stock int64 `json:"stock"`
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
		if p.StockMode == "auto_generate" {
			st = 999
		}
		out = append(out, PublicProductDTO{Product: p, Stock: st})
	}
	return out, nil
}

type CreateOrderInput struct {
	ProductID       uint   `json:"product_id"`
	Quantity        int    `json:"quantity"`
	BuyerEmail      string `json:"buyer_email"`
	QueryPassword   string `json:"query_password"`
	PaymentProvider string `json:"payment_provider"`
	PaymentChannel  string `json:"payment_channel"`
}

type CreateOrderResult struct {
	Order       *model.ShopOrder        `json:"order"`
	Payment     *payment.CreateResponse `json:"payment"`
	AccessToken string                  `json:"access_token"`
}

func (s *ShopService) CreateOrder(ctx context.Context, in CreateOrderInput, clientIP string) (*CreateOrderResult, error) {
	if in.ProductID == 0 || in.Quantity < 1 || in.Quantity > 20 {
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
		unitPrice, err := decimal.NewFromString(prod.PriceCNY)
		if err != nil || unitPrice.LessThanOrEqual(decimal.Zero) {
			return errors.New("商品价格配置无效")
		}
		totalAmount := unitPrice.Mul(decimal.NewFromInt(int64(in.Quantity))).StringFixed(2)

		var reservedIDs []uint
		if prod.StockMode != "auto_generate" {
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

		createdOrder = model.ShopOrder{
			OrderNo:           orderNo,
			ProductID:         prod.ID,
			ProductTitle:      prod.Title,
			Quantity:          in.Quantity,
			UnitPrice:         unitPrice.StringFixed(2),
			TotalAmount:       totalAmount,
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

// FulfillPaidOrder idempotently marks a ShopOrder as paid and binds/generates CDKs in one DB transaction.
func (s *ShopService) FulfillPaidOrder(ctx context.Context, orderNo, gatewayTradeNo, paidAmount string, skipAmountCheck bool) error {
	now := time.Now().UTC()
	return s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		var order model.ShopOrder
		q := tx.Where("order_no = ?", orderNo)
		if s.cfg.DBDriver == "postgres" {
			q = q.Clauses(clause.Locking{Strength: "UPDATE"})
		}
		if err := q.First(&order).Error; err != nil {
			return err
		}

		// Idempotent: already paid/delivered
		if order.Status == "delivered" || order.Status == "paid" {
			return nil
		}

		if !skipAmountCheck {
			if err := payment.VerifyExactAmount(order.TotalAmount, paidAmount); err != nil {
				return err
			}
		}

		var prod model.Product
		if err := tx.First(&prod, order.ProductID).Error; err != nil {
			return err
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

		return tx.Model(&order).Updates(map[string]any{
			"status":           "delivered",
			"gateway_trade_no": gatewayTradeNo,
			"paid_at":          &now,
			"delivered_at":     &now,
		}).Error
	})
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
	Order model.ShopOrder `json:"order"`
	CDKs  []string        `json:"cdks"`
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
	if order.Status == "delivered" || order.Status == "paid" {
		var rows []model.CDKCode
		if err := s.db.WithContext(ctx).Where("shop_order_id = ?", order.ID).Order("id ASC").Find(&rows).Error; err != nil {
			return nil, err
		}
		for _, r := range rows {
			cdks = append(cdks, r.Code)
		}
	}
	return &OrderDetailDTO{Order: order, CDKs: cdks}, nil
}
