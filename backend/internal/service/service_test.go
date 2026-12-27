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

func TestThreeUseCardWithAutoRechargeAndStickyRenewal(t *testing.T) {
	var (
		subSeq          atomic.Int32
		card51001Bal    = "20.00"
		rechargeAmounts []string
	)
	mockOrbit := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/api/open/v1/cardDetail":
			var req orbitcard.CardDetailRequest
			_ = json.NewDecoder(r.Body).Decode(&req)
			bal := "20.00"
			if req.CardID == 51001 {
				bal = card51001Bal
			}
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"status":"ACTIVE","available_amount":"` + bal + `","min_retained_balance":"0.00"}}`))
		case "/api/open/v1/rechargeCard":
			var req orbitcard.CardFundRequest
			_ = json.NewDecoder(r.Body).Decode(&req)
			rechargeAmounts = append(rechargeAmounts, req.Amount)
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"order_no":"RC-1","amount":"` + req.Amount + `","status":"success"}}`))
		case "/api/open/v1/createSubscription":
			n := subSeq.Add(1)
			w.WriteHeader(http.StatusCreated)
			_, _ = w.Write([]byte(`{
				"code": 0, "msg": "ok",
				"data": {
					"task_no": "SUB-3X-` + string(rune('0'+n)) + `",
					"plan_type": "gpt-plus",
					"service_fee": "0.15",
					"fee_status": "settled",
					"upstream_status": "succeeded",
					"status": "succeeded",
					"subscription_succeeded": true,
					"subscriptionCancelled": true
				}
			}`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer mockOrbit.Close()

	_, redeemSvc, prod := setupTestEnv(t, mockOrbit.URL)
	ctx := context.Background()

	// Remove default test card 42001, configure product for 3x reuse + auto-recharge ($16 required, $10 min top-up)
	redeemSvc.db.Where("orbit_card_id = ?", 42001).Delete(&model.CardPoolItem{})
	redeemSvc.db.Model(prod).Updates(map[string]any{
		"orbit_product_code":    "OC446619",
		"initial_card_amount":   "20.00",
		"required_card_balance": "16.00",
		"card_max_usage":        3,
		"single_use_card":       false,
		"auto_recharge_card":    true,
		"min_recharge_amount":   "10.00",
		"reuse_account_card":    true,
	})

	// Seed card #51001 with max_usage=3 and fresh card #51002 with max_usage=3
	redeemSvc.db.Create(&model.CardPoolItem{
		OrbitCardID: 51001, ProductCode: "OC446619", Status: "active", SingleUse: false, MaxUsage: 3,
	})

	var cdks []model.CDKCode
	redeemSvc.db.Where("product_id = ? AND status = ?", prod.ID, "available").Order("id ASC").Find(&cdks)
	if len(cdks) < 4 {
		t.Fatalf("expected at least 4 seeded cdks, got %d", len(cdks))
	}

	// 1st charge: alice@example.com -> card #51001 has $20.00 >= $16.00 -> NO recharge needed
	res1, err := redeemSvc.SubmitRedemption(ctx, SubmitRedeemInput{
		ProductID:   prod.ID,
		CDKCode:     cdks[0].Code,
		SessionJSON: json.RawMessage(`{"user":{"email":"alice@example.com"},"accessToken":"tok1"}`),
	}, "127.0.0.1")
	if err != nil || res1.Order.OrbitCardID != 51001 || res1.Order.CardRechargedAmount != "" {
		t.Fatalf("1st charge unexpected: err=%v order=%+v", err, res1)
	}

	// 2nd charge: bob@example.com -> card #51001 now has $4.65 -> deficit $11.35 (> min $10) -> auto-recharges $11.35
	card51001Bal = "4.65"
	res2, err := redeemSvc.SubmitRedemption(ctx, SubmitRedeemInput{
		ProductID:   prod.ID,
		CDKCode:     cdks[1].Code,
		SessionJSON: json.RawMessage(`{"user":{"email":"bob@example.com"},"accessToken":"tok2"}`),
	}, "127.0.0.1")
	if err != nil || res2.Order.OrbitCardID != 51001 || res2.Order.CardRechargedAmount != "11.35" {
		t.Fatalf("2nd charge unexpected: err=%v order=%+v", err, res2)
	}

	// Add a brand new unused card #51002 into pool BEFORE Alice's 3rd renewal!
	// Because reuse_account_card=true, Alice should STICK to #51001 even though #51002 has usage_count=0!
	redeemSvc.db.Create(&model.CardPoolItem{
		OrbitCardID: 51002, ProductCode: "OC446619", Status: "active", SingleUse: false, MaxUsage: 3,
	})
	// Set #51001 balance to $12.00 -> deficit $4.00 < min_recharge_amount $10.00 -> must top up $10.00!
	card51001Bal = "12.00"
	res3, err := redeemSvc.SubmitRedemption(ctx, SubmitRedeemInput{
		ProductID:   prod.ID,
		CDKCode:     cdks[2].Code,
		SessionJSON: json.RawMessage(`{"user":{"email":"alice@example.com"},"accessToken":"tok3"}`),
	}, "127.0.0.1")
	if err != nil || res3.Order.OrbitCardID != 51001 || res3.Order.CardRechargedAmount != "10.00" {
		t.Fatalf("3rd sticky renewal unexpected: err=%v order=%+v", err, res3)
	}

	var c1 model.CardPoolItem
	redeemSvc.db.Where("orbit_card_id = ?", 51001).First(&c1)
	if c1.Status != "consumed" || c1.UsageCount != 3 {
		t.Fatalf("expected #51001 consumed after 3 charges, got status=%s usage=%d", c1.Status, c1.UsageCount)
	}

	// 4th charge: charlie@example.com -> #51001 is consumed, must allocate #51002!
	res4, err := redeemSvc.SubmitRedemption(ctx, SubmitRedeemInput{
		ProductID:   prod.ID,
		CDKCode:     cdks[3].Code,
		SessionJSON: json.RawMessage(`{"user":{"email":"charlie@example.com"},"accessToken":"tok4"}`),
	}, "127.0.0.1")
	if err != nil || res4.Order.OrbitCardID != 51002 {
		t.Fatalf("4th charge expected card #51002, got err=%v order=%+v", err, res4)
	}
	if len(rechargeAmounts) != 2 || rechargeAmounts[0] != "11.35" || rechargeAmounts[1] != "10.00" {
		t.Fatalf("unexpected recharge amounts: %v", rechargeAmounts)
	}
}
