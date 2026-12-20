package service

import (
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"

	"orbit-shop/backend/internal/config"
	"orbit-shop/backend/internal/model"
	"orbit-shop/backend/internal/orbitcard"
	"orbit-shop/backend/internal/payment"
)

func setupTestEnv(t *testing.T, orbitBaseURL string) (*ShopService, *RedeemService, *model.Product) {
	t.Helper()
	cfg := &config.Config{
		AppEnv:                     "development",
		AppBaseURL:                 "http://127.0.0.1:3012",
		APIPublicURL:               "http://127.0.0.1:8080",
		DBDriver:                   "sqlite",
		DBDSN:                      ":memory:",
		MasterKey:                  "test-master-key-1234567890",
		AdminInitUsername:          "admin",
		AdminInitPassword:          "Admin@123456",
		OrbitcardBaseURL:           orbitBaseURL,
		OrbitcardAPIKey:            "ak_test",
		OrbitcardAPISecret:         "sk_test",
		SubscriptionMaxConcurrency: 5,
	}
	db, err := model.InitDB(cfg)
	if err != nil {
		t.Fatalf("init db: %v", err)
	}
	orbitClient, err := orbitcard.NewClient(orbitcard.Config{
		BaseURL:   orbitBaseURL,
		APIKey:    cfg.OrbitcardAPIKey,
		APISecret: cfg.OrbitcardAPISecret,
	})
	if err != nil {
		t.Fatalf("init orbit: %v", err)
	}
	payMgr := payment.NewManager(db, cfg.MasterKey)
	shopSvc := NewShopService(db, cfg, payMgr)
	redeemSvc := NewRedeemService(db, cfg, orbitClient)

	var prod model.Product
	if err := db.Where("slug = ?", "gpt-plus-ph").First(&prod).Error; err != nil {
		t.Fatalf("find seeded product: %v", err)
	}
	// Put a single-use card into pool
	db.Create(&model.CardPoolItem{
		OrbitCardID:  42001,
		ProductCode:  prod.OrbitProductCode,
		MaskedCardNo: "5370****8899",
		Status:       "active",
		SingleUse:    true,
		MaxUsage:     1,
	})
	return shopSvc, redeemSvc, &prod
}

func TestEndToEndBuyAndRedeemWithCaptchaFlow(t *testing.T) {
	var pollCount atomic.Int32
	mockOrbit := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/api/open/v1/createSubscription":
			w.WriteHeader(http.StatusCreated)
			_, _ = w.Write([]byte(`{
				"code": 0, "msg": "ok",
				"data": {
					"task_no": "SUB-TEST-001",
					"client_order_no": "CLIENT-1",
					"plan_type": "gpt-plus",
					"service_fee": "0.15",
					"currency": "USDT",
					"fee_status": "frozen",
					"billing_policy": "reserve_v1",
					"upstream_status": "pending",
					"status": "running",
					"subscription_succeeded": null
				}
			}`))
		case "/api/open/v1/getSubscription":
			n := pollCount.Add(1)
			if n == 1 {
				_, _ = w.Write([]byte(`{
					"code": 0, "msg": "ok",
					"data": {
						"orderId": "SUB-TEST-001",
						"task_no": "SUB-TEST-001",
						"status": "processing",
						"upstream_status": "processing",
						"task_status": "running",
						"stage": "awaiting_captcha",
						"captcha": {
							"id": "cap_999",
							"status": "pending",
							"url": "https://verify.example.com/v1/cap_999#access=secret-ticket",
							"expires_at": "2026-12-31T23:59:59Z"
						},
						"subscription_succeeded": null,
						"fee_status": "frozen"
					}
				}`))
				return
			}
			_, _ = w.Write([]byte(`{
				"code": 0, "msg": "ok",
				"data": {
					"orderId": "SUB-TEST-001",
					"task_no": "SUB-TEST-001",
					"status": "succeeded",
					"upstream_status": "succeeded",
					"task_status": "succeeded",
					"targetEmail": "buyer@example.com",
					"payment": {"amount": 19.99, "currency": "USD"},
					"subscription_succeeded": true,
					"subscriptionCancelled": true,
					"fee_status": "settled"
				}
			}`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer mockOrbit.Close()

	shopSvc, redeemSvc, prod := setupTestEnv(t, mockOrbit.URL)
	ctx := context.Background()

	// 1. Guest buys 1 CDK using manual_mock provider
	orderRes, err := shopSvc.CreateOrder(ctx, CreateOrderInput{
		ProductID:       prod.ID,
		Quantity:        1,
		BuyerEmail:      "buyer@example.com",
		QueryPassword:   "pass1234",
		PaymentProvider: "manual_mock",
		PaymentChannel:  "mock",
	}, "127.0.0.1")
	if err != nil {
		t.Fatalf("create order: %v", err)
	}
	if orderRes.Order.TotalAmount != "115.00" {
		t.Fatalf("unexpected total: %s", orderRes.Order.TotalAmount)
	}

	// 2. Payment callback fulfills order idempotently (even if called twice!)
	if err := shopSvc.FulfillPaidOrder(ctx, orderRes.Order.OrderNo, "TRADE-1", "115.00", false); err != nil {
		t.Fatalf("fulfill paid order: %v", err)
	}
	if err := shopSvc.FulfillPaidOrder(ctx, orderRes.Order.OrderNo, "TRADE-1", "115.00", false); err != nil {
		t.Fatalf("idempotent second fulfill failed: %v", err)
	}

	// 3. Guest queries order and retrieves delivered CDK
	queried, err := shopSvc.QueryOrderByNo(ctx, orderRes.Order.OrderNo, "pass1234", "")
	if err != nil || len(queried.CDKs) != 1 {
		t.Fatalf("query delivered cdk failed: %v %#v", err, queried)
	}
	cdk := queried.CDKs[0]

	// 4. Guest submits CDK + ChatGPT Session JSON on Redeem Console
	sessionPayload := json.RawMessage(`{"user":{"id":"u1","email":"buyer@example.com"},"accessToken":"tok_abc123"}`)
	subRes, err := redeemSvc.SubmitRedemption(ctx, SubmitRedeemInput{
		ProductID:   prod.ID,
		CDKCode:     cdk,
		SessionJSON: sessionPayload,
	}, "127.0.0.1")
	if err != nil || subRes.Order.OrbitTaskNo != "SUB-TEST-001" {
		t.Fatalf("submit redemption failed: %v %#v", err, subRes)
	}

	// 5. First poll receives awaiting_captcha with ephemeral captcha URL
	poll1, err := redeemSvc.PollRedemption(ctx, subRes.Order.ClientOrderNo)
	if err != nil || poll1.Order.Status != "awaiting_captcha" || poll1.Captcha == nil || poll1.Captcha.URL == nil {
		t.Fatalf("expected awaiting_captcha on first poll, got: %v %#v", err, poll1)
	}

	// 6. Second poll receives succeeded -> CDK becomes 'used' and single-use card becomes 'consumed'
	poll2, err := redeemSvc.PollRedemption(ctx, subRes.Order.ClientOrderNo)
	if err != nil || poll2.Order.Status != "succeeded" {
		t.Fatalf("expected succeeded on second poll, got: %v %#v", err, poll2)
	}

	var cdkRow model.CDKCode
	redeemSvc.db.Where("code = ?", cdk).First(&cdkRow)
	if cdkRow.Status != "used" {
		t.Fatalf("expected cdk status=used, got %s", cdkRow.Status)
	}
	var cardRow model.CardPoolItem
	redeemSvc.db.Where("orbit_card_id = ?", 42001).First(&cardRow)
	if cardRow.Status != "consumed" || cardRow.UsageCount != 1 {
		t.Fatalf("expected single-use card consumed with usage=1, got status=%s usage=%d", cardRow.Status, cardRow.UsageCount)
	}
}
