package service

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"orbit-shop/backend/internal/config"
	"orbit-shop/backend/internal/crypto"
	"orbit-shop/backend/internal/model"
	"orbit-shop/backend/internal/notify"
	"orbit-shop/backend/internal/orbitcard"
	"orbit-shop/backend/internal/payment"
	"orbit-shop/backend/internal/zovocard"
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
	shopSvc := NewShopService(db, cfg, payMgr, nil)
	redeemSvc := NewRedeemService(db, cfg, orbitClient, nil)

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

func TestZovoCardDirectRedeemWebhookAndProxyFulfillment(t *testing.T) {
	var rechargedAmt float64
	mockZovo := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.Method == http.MethodPost && r.URL.Path == "/gpt-direct/preflight":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"email":"zovo-buyer@example.com","preflight_token":"pf_tok_1","pricing_version":9}}`))
		case r.Method == http.MethodGet && r.URL.Path == "/cards/77":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"card_id":"c77","status":"ACTIVE","available_amount":5.0,"min_recharge":10.0}}`))
		case r.Method == http.MethodPost && r.URL.Path == "/cards/recharge":
			var body struct {
				Amount float64 `json:"amount"`
			}
			_ = json.NewDecoder(r.Body).Decode(&body)
			rechargedAmt = body.Amount
			_, _ = w.Write([]byte(`{"code":0,"msg":"充值成功"}`))
		case r.Method == http.MethodPost && r.URL.Path == "/gpt-direct/orders":
			w.WriteHeader(http.StatusAccepted)
			_, _ = w.Write([]byte(`{"code":0,"msg":"accepted","data":{"id":9001,"plan":"plus_auto","status":"queued","stage":"queued","service_fee_minor":15,"currency":"PHP"}}`))
		case r.Method == http.MethodPost && r.URL.Path == "/proxy/orders":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":[{"id":1201,"ip":"198.65.71.160:8022:u1:p1","direct_ip":"old-gw.example.net:8001:u1:p1","isp_location":"US-New","isp_location_cn":"美洲-美国-新上架IP","plan_key":"usnew3607560","days":30,"price":4.5,"expire_time":"2027-01-26 16:00:00"}]}`))
		case r.Method == http.MethodGet && r.URL.Path == "/proxy/ips":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":[{"id":1201,"ip":"198.65.71.160:8022:u1:p1","direct_ip":"fresh-gw.example.net:8001:u1:p1","isp_location":"US-New","isp_location_cn":"美洲-美国-新上架IP","plan_key":"usnew3607560","days":30,"price":4.5,"expire_time":"2027-01-26 16:00:00"}]}`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer mockZovo.Close()

	cfg := &config.Config{
		AppEnv:                     "development",
		AppBaseURL:                 "http://127.0.0.1:3012",
		APIPublicURL:               "http://127.0.0.1:8080",
		DBDriver:                   "sqlite",
		DBDSN:                      ":memory:",
		MasterKey:                  "test-master-key-1234567890",
		AdminInitUsername:          "admin",
		AdminInitPassword:          "Admin@123456",
		SubscriptionMaxConcurrency: 5,
	}
	db, err := model.InitDB(cfg)
	if err != nil {
		t.Fatalf("init db: %v", err)
	}
	zovoClient := zovocard.NewClient(zovocard.StoredConfig{
		Enabled:           true,
		ActiveEnv:         "sandbox",
		SandboxAPIKey:     "sk_sbx_123",
		SandboxWebhookSec: "whsec_sbx_999",
	})
	zovoClient.SetOverrideBaseURL(mockZovo.URL)

	orbitClient, _ := orbitcard.NewClient(orbitcard.Config{})
	payMgr := payment.NewManager(db, cfg.MasterKey)
	shopSvc := NewShopService(db, cfg, payMgr, zovoClient)
	redeemSvc := NewRedeemService(db, cfg, orbitClient, zovoClient)
	ctx := context.Background()

	// 1. ZovoCard GPT Plus Auto product + pooled card #77
	zovoProd := model.Product{
		Slug:                "zovo-gpt-plus-auto",
		Title:               "GPT Plus 半价优先（ZovoCard）",
		UpstreamProvider:    "zovocard",
		FulfillmentType:     "subscription",
		ServiceCode:         "gpt",
		PlanType:            "plus_auto",
		PaymentRegion:       "PH",
		PaymentCurrency:     "PHP",
		PriceCNY:            "88.00",
		CardMode:            "pool_or_create",
		OrbitProductCode:    "P5378OX",
		InitialCardAmount:   "20.00",
		RequiredCardBalance: "16.00",
		CardMaxUsage:        3,
		AutoRechargeCard:    true,
		MinRechargeAmount:   "10.00",
		ReuseAccountCard:    true,
		StockMode:           "auto_generate",
		CDKPrefix:           "ZOVO",
		Enabled:             true,
	}
	db.Create(&zovoProd)
	db.Create(&model.CardPoolItem{
		UpstreamProvider: "zovocard", OrbitCardID: 77, ProductCode: "P5378OX", Status: "active", MaxUsage: 3,
	})
	cdk := model.CDKCode{Code: "ZOVO-TEST-9999", ProductID: zovoProd.ID, Status: "available"}
	db.Create(&cdk)

	// Submit redemption -> preflight + cardDetail ($5.00 < $16.00) -> auto recharge $11.00 -> create direct order 9001
	subRes, err := redeemSvc.SubmitRedemption(ctx, SubmitRedeemInput{
		ProductID:   zovoProd.ID,
		CDKCode:     cdk.Code,
		SessionJSON: json.RawMessage(`{"accessToken":"tok_z","user":{"email":"zovo-buyer@example.com"}}`),
	}, "127.0.0.1")
	if err != nil || subRes.Order.ZovoOrderID != 9001 || rechargedAmt != 11.0 {
		t.Fatalf("zovo submit unexpected: err=%v recharged=%.2f res=%+v", err, rechargedAmt, subRes)
	}

	// Simulate signed ZovoCard gpt_direct.completed webhook
	whBody := []byte(`{"type":"gpt_direct.completed","event_id":"gpt_direct.completed:9001","order_id":9001,"client_request_id":"` + subRes.Order.ClientOrderNo + `","status":"completed","stage":"completed","final_amount_minor":49107,"currency":"PHP","service_fee_minor":15,"service_fee_status":"settled"}`)
	mac := hmac.New(sha256.New, []byte("whsec_sbx_999"))
	mac.Write(whBody)
	sig := hex.EncodeToString(mac.Sum(nil))
	if err := redeemSvc.HandleZovoWebhook(ctx, whBody, sig); err != nil {
		t.Fatalf("zovo webhook failed: %v", err)
	}

	var updatedOrd model.RedemptionOrder
	db.First(&updatedOrd, subRes.Order.ID)
	if updatedOrd.Status != "succeeded" || updatedOrd.PaymentAmount != "491.07" {
		t.Fatalf("expected webhook to finalize succeeded, got %+v", updatedOrd)
	}
	var updatedCard model.CardPoolItem
	db.Where("upstream_provider = ? AND orbit_card_id = ?", "zovocard", 77).First(&updatedCard)
	if updatedCard.UsageCount != 1 || updatedCard.Status != "active" {
		t.Fatalf("expected zovo card usage=1 active, got %+v", updatedCard)
	}

	// 2. Static residential proxy IP product purchase + automatic fulfillment + live direct_ip refresh
	proxyProd := model.Product{
		Slug:             "us-isp-30d",
		Title:            "美国独享静态住宅家宽 IP（30天）",
		UpstreamProvider: "zovocard",
		FulfillmentType:  "proxy_ip",
		ServiceCode:      "proxy",
		PlanType:         "usnew3607560",
		ProxyPlanKey:     "usnew3607560",
		ProxyISPType:     0,
		ProxyDays:        30,
		PriceCNY:         "39.00",
		Enabled:          true,
	}
	db.Create(&proxyProd)

	ordRes, err := shopSvc.CreateOrder(ctx, CreateOrderInput{
		ProductID:       proxyProd.ID,
		Quantity:        1,
		BuyerEmail:      "proxy-buyer@example.com",
		QueryPassword:   "pass1234",
		PaymentProvider: "manual_mock",
		PaymentChannel:  "mock",
	}, "127.0.0.1")
	if err != nil {
		t.Fatalf("create proxy order: %v", err)
	}
	if err := shopSvc.FulfillPaidOrder(ctx, ordRes.Order.OrderNo, "MOCK-PROXY-1", "39.00", false); err != nil {
		t.Fatalf("fulfill proxy order: %v", err)
	}
	detail, err := shopSvc.QueryOrderByNo(ctx, ordRes.Order.OrderNo, "pass1234", "")
	if err != nil || len(detail.ProxyItems) != 1 || detail.ProxyItems[0].DirectIP != "fresh-gw.example.net:8001:u1:p1" {
		t.Fatalf("expected live refreshed direct_ip, got err=%v detail=%+v", err, detail)
	}

	// Verify RawIP & DirectIP are encrypted at rest in DB
	var rawRow model.ProxyOrderItem
	db.First(&rawRow, detail.ProxyItems[0].ID)
	if !strings.HasPrefix(rawRow.RawIP, "enc:v1:") || !strings.HasPrefix(rawRow.DirectIP, "enc:v1:") {
		t.Fatalf("expected encrypted proxy IPs in DB, got raw=%q direct=%q", rawRow.RawIP, rawRow.DirectIP)
	}
}

func TestSecurityHardeningAndCheckCDK(t *testing.T) {
	cfg := &config.Config{
		AppEnv:            "development",
		DBDriver:          "sqlite",
		DBDSN:             ":memory:",
		MasterKey:         "unit-test-strong-master-key-abcdef123456",
		AdminInitUsername: "admin",
		AdminInitPassword: "Admin@123456",
	}
	db, err := model.InitDB(cfg)
	if err != nil {
		t.Fatalf("init db: %v", err)
	}
	zovoClient := zovocard.NewClient(zovocard.StoredConfig{
		Enabled:        true,
		ActiveEnv:      "production",
		ProdAPIKey:     "sk_prod_test",
		ProdWebhookSec: "whsec_key_level, whsec_general_level",
	})
	orbitClient, _ := orbitcard.NewClient(orbitcard.Config{})
	payMgr := payment.NewManager(db, cfg.MasterKey)
	shopSvc := NewShopService(db, cfg, payMgr, zovoClient)
	redeemSvc := NewRedeemService(db, cfg, orbitClient, zovoClient)
	ctx := context.Background()

	// 1. PublicProductDTO strips internal cost, payment_region, & upstream vendor names
	p := model.Product{
		Slug:             "secret-cost-test",
		Title:            "Google Gemini Google AI Plus 自助直充",
		Subtitle:         "ZovoCard 官方直充通道 · 付款秒发卡密",
		PriceCNY:         "120.00",
		CostCNY:          "88.50",
		UpstreamProvider: "zovocard",
		OrbitProductCode: "P5378OX",
		PaymentRegion:    "TR",
		CardMaxUsage:     3,
		ProxyPlanKey:     "secret_plan_key",
		Enabled:          true,
		ShowInRedeem:     true,
		ServiceCode:      "gpt",
		PlanType:         "plus",
		PlanBadge:        "Plus",
	}
	db.Create(&p)
	pubList, err := shopSvc.ListPublicProducts(ctx, "", "")
	if err != nil || len(pubList) == 0 {
		t.Fatalf("ListPublicProducts failed: %v", err)
	}
	rawJSON, _ := json.Marshal(pubList)
	jsonStr := string(rawJSON)
	for _, forbidden := range []string{"cost_cny", "88.50", "upstream_provider", "orbit_product_code", "P5378OX", "card_max_usage", "proxy_plan_key", "secret_plan_key", "payment_region", "ZovoCard", "Orbitcard"} {
		if strings.Contains(jsonStr, forbidden) {
			t.Fatalf("public product JSON leaked internal field %q: %s", forbidden, jsonStr)
		}
	}

	// 2. CheckCDKInfo auto-detect
	db.Create(&model.CDKCode{Code: "GUAPI-AUTO-123456", ProductID: p.ID, Status: "available"})
	chk, err := redeemSvc.CheckCDKInfo(ctx, "guapi-auto-123456")
	if err != nil || !chk.Valid || chk.ProductID != p.ID || chk.PlanBadge != "Plus" {
		t.Fatalf("CheckCDKInfo unexpected: err=%v res=%+v", err, chk)
	}
	chkMiss, _ := redeemSvc.CheckCDKInfo(ctx, "GUAPI-MISSING-0000")
	if chkMiss.Valid || chkMiss.Status != "not_found" {
		t.Fatalf("expected not_found, got %+v", chkMiss)
	}

	// 3. Dual comma-separated ZovoCard webhook secret verification
	whBody := []byte(`{"type":"balance_change","event_id":"dual-sec-1","amount":10,"currency":"USD"}`)
	mac2 := hmac.New(sha256.New, []byte("whsec_general_level"))
	mac2.Write(whBody)
	sig2 := hex.EncodeToString(mac2.Sum(nil))
	if err := redeemSvc.HandleZovoWebhook(ctx, whBody, sig2); err != nil {
		t.Fatalf("expected 2nd comma-separated webhook secret to verify, got: %v", err)
	}
	if err := redeemSvc.HandleZovoWebhook(ctx, whBody, "deadbeef"); err == nil {
		t.Fatalf("expected invalid webhook signature to fail")
	}

	// 4. PurgeSensitiveEphemeralData clears old OTPs (>10m) & expired admin sessions
	oldTime := time.Now().UTC().Add(-15 * time.Minute)
	freshTime := time.Now().UTC().Add(-2 * time.Minute)
	db.Create(&model.WebhookEventLog{Provider: "zovocard", EventKey: "otp-old", EventType: "card_3ds_otp", OTP: "111222", CreatedAt: oldTime})
	db.Create(&model.WebhookEventLog{Provider: "zovocard", EventKey: "otp-fresh", EventType: "card_3ds_otp", OTP: "333444", CreatedAt: freshTime})
	db.Create(&model.AdminSession{AdminID: 1, TokenHash: "expired-hash", ExpiresAt: oldTime})
	db.Create(&model.AdminSession{AdminID: 1, TokenHash: "valid-hash", ExpiresAt: time.Now().UTC().Add(time.Hour)})

	redeemSvc.PurgeSensitiveEphemeralData(ctx)

	var oldLog, freshLog model.WebhookEventLog
	db.Where("event_key = ?", "otp-old").First(&oldLog)
	db.Where("event_key = ?", "otp-fresh").First(&freshLog)
	if oldLog.OTP != "" || freshLog.OTP != "333444" {
		t.Fatalf("expected old OTP cleared and fresh OTP kept, got old=%q fresh=%q", oldLog.OTP, freshLog.OTP)
	}
	var sessionCount int64
	db.Model(&model.AdminSession{}).Count(&sessionCount)
	if sessionCount != 1 {
		t.Fatalf("expected 1 remaining active admin session, got %d", sessionCount)
	}

	// 5. Redeem access token HMAC sign/verify
	tok := crypto.SignRedeemAccessToken(cfg.MasterKey, "SUB-2026-ABCDEF")
	if !crypto.VerifyRedeemAccessToken(cfg.MasterKey, "SUB-2026-ABCDEF", tok) {
		t.Fatalf("expected valid redeem token to verify")
	}
	if crypto.VerifyRedeemAccessToken(cfg.MasterKey, "SUB-2026-OTHER", tok) {
		t.Fatalf("expected cross-order redeem token to be rejected")
	}
}

func TestAutoUpstreamRoutingBalanceAndLowestPrice(t *testing.T) {
	orbitWallet := "50.00"
	orbitPlusPrice := "17.00"
	zovoWallet := 50.00
	zovoPlusPrice := 15.35

	mockOrbit := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/api/open/v1/getAccountBalance":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"available_balance":"` + orbitWallet + `","frozen_balance":"0.00","total_balance":"` + orbitWallet + `"}}`))
		case "/api/open/v1/getProductCode":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"list":[{"product_code":"OC446619","bin":"446619","network":"VISA","min_initial_amount":"20.00","min_retained_balance":"0.00","open_card_fee":"2.00","open_card_inventory_mode":"unlimited","gpt_plan_prices":[{"id":"gpt-plus","name":"Plus","price":"` + orbitPlusPrice + `","currency":"USD"}]}]}}`))
		case "/api/open/v1/getSubscriptionPlans":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"enabled":true,"plans":[{"type":"gpt-plus","name":"Plus","service_fee":"0.15","fee_configured":true}]}}`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer mockOrbit.Close()

	mockZovo := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/balance":
			_, _ = w.Write([]byte(jsonSprintf(`{"code":0,"msg":"ok","data":{"balance":%.2f,"spendable_balance":%.2f,"currency":"USD"}}`, zovoWallet, zovoWallet)))
		case "/products":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":[{"product_code":"XL537872","network":"MASTERCARD","open_fee":1.5,"recharge_fee":0,"min_amount":10,"google_chatgpt_blocked":false}]}`))
		case "/gpt-direct/plans":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"registry":[{"key":"plus","product":"gpt","service_fee_usd_minor":15,"purchasable":true}],"payment_regions":[{"country":"PH","currency":"PHP"}]}}`))
		case "/pricing/gpt":
			_, _ = w.Write([]byte(jsonSprintf(`{"code":0,"msg":"ok","data":{"prices":[{"country_code":"PH","currency":"PHP","plan":"plus","usd_amount":%.2f,"card_price":{"bin":"446619","usd_amount":%.2f}}]}}`, zovoPlusPrice, zovoPlusPrice)))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer mockZovo.Close()

	cfg := &config.Config{
		AppEnv:            "development",
		DBDriver:          "sqlite",
		DBDSN:             ":memory:",
		MasterKey:         "unit-test-strong-master-key-abcdef123456",
		AdminInitUsername: "admin",
		AdminInitPassword: "Admin@123456",
	}
	db, err := model.InitDB(cfg)
	if err != nil {
		t.Fatalf("init db: %v", err)
	}
	orbitClient, _ := orbitcard.NewClient(orbitcard.Config{
		BaseURL: mockOrbit.URL, APIKey: "oc_live_test", APISecret: "oc_secret_test",
	})
	zovoClient := zovocard.NewClient(zovocard.StoredConfig{
		Enabled: true, ActiveEnv: "production", ProdAPIKey: "sk_prod_test",
	})
	zovoClient.SetOverrideBaseURL(mockZovo.URL)
	redeemSvc := NewRedeemService(db, cfg, orbitClient, zovoClient)
	ctx := context.Background()

	prod := &model.Product{
		UpstreamProvider:  "auto",
		ServiceCode:       "chatgpt",
		PlanType:          "gpt-plus",
		PaymentRegion:     "PH",
		CardMode:          "pool_or_create",
		InitialCardAmount: "20.00",
		CardMaxUsage:      3,
		AutoRechargeCard:  true,
		MinRechargeAmount: "10.00",
	}

	// Case 1: Both eligible, Zovo cheaper ($15.35 + $0.50 + $0.15 = $16.00) vs Orbit ($17.00 + $0.67 + $0.15 = $17.82) -> ZovoCard
	d1 := redeemSvc.EvaluateAutoRoute(ctx, prod)
	if d1.SelectedProvider != "zovocard" || len(d1.Order) != 2 {
		t.Fatalf("case 1 expected zovocard cheaper winner, got %+v", d1)
	}

	// Case 2: Both eligible, Orbit cheaper ($15.00) vs Zovo ($19.00) -> Orbitcard
	orbitPlusPrice = "15.00"
	zovoPlusPrice = 19.00
	zovoClient.UpdateConfig(zovoClient.Config()) // flush FX cache
	d2 := redeemSvc.EvaluateAutoRoute(ctx, prod)
	if d2.SelectedProvider != "orbitcard" || len(d2.Order) != 2 {
		t.Fatalf("case 2 expected orbitcard cheaper winner, got %+v", d2)
	}

	// Case 3: Zovo cheaper ($15.35), BUT Zovo wallet only $5.35 (cannot afford!), Orbit has $50 -> Orbitcard!
	orbitPlusPrice = "17.50"
	zovoPlusPrice = 15.35
	zovoWallet = 5.35
	zovoClient.UpdateConfig(zovoClient.Config())
	d3 := redeemSvc.EvaluateAutoRoute(ctx, prod)
	if d3.SelectedProvider != "orbitcard" || d3.Zovo.CanFulfill || !d3.Orbit.CanFulfill {
		t.Fatalf("case 3 expected orbitcard fallback when zovo balance low, got %+v", d3)
	}

	// Case 4: Orbit balance $1.00 (cannot afford!), Zovo has $50 -> ZovoCard!
	orbitWallet = "1.00"
	zovoWallet = 50.00
	zovoClient.UpdateConfig(zovoClient.Config())
	d4 := redeemSvc.EvaluateAutoRoute(ctx, prod)
	if d4.SelectedProvider != "zovocard" || d4.Orbit.CanFulfill || !d4.Zovo.CanFulfill {
		t.Fatalf("case 4 expected zovocard when orbit balance low, got %+v", d4)
	}
}

func jsonSprintf(format string, args ...any) string {
	return fmt.Sprintf(format, args...)
}

func TestCouponsRefundAndSiteSettingsEncryption(t *testing.T) {
	cfg := &config.Config{
		AppEnv:            "development",
		AppBaseURL:        "https://ai.thpvip.com",
		APIPublicURL:      "https://ai.thpvip.com",
		DBDriver:          "sqlite",
		DBDSN:             ":memory:",
		MasterKey:         "unit-test-strong-master-key-abcdef123456",
		AdminInitUsername: "admin",
		AdminInitPassword: "Admin@123456",
	}
	db, err := model.InitDB(cfg)
	if err != nil {
		t.Fatalf("init db: %v", err)
	}
	payMgr := payment.NewManager(db, cfg.MasterKey)
	notifyMgr := notify.NewManager(db, cfg.MasterKey, cfg.AppBaseURL)
	shopSvc := NewShopService(db, cfg, payMgr, nil)
	shopSvc.SetNotifier(notifyMgr)
	ctx := context.Background()

	// 1. Site settings encrypted save + secret masking + masked preservation on re-save
	saved, err := notifyMgr.SaveAdminSettings(ctx, notify.AdminSiteSettingsDTO{
		Public: notify.PublicSiteConfig{
			SiteName:            "瓜皮发卡",
			AnnouncementEnabled: true,
			AnnouncementText:    "春节活动 9 折优惠码 GUAPI90",
			AnnouncementTone:    "promo",
			SupportEnabled:      true,
			SupportWeChat:       "guapi_kf",
		},
		Ops: notify.SecretOpsConfig{
			SMTPEnabled:            true,
			SMTPHost:               "smtp.example.com",
			SMTPPort:               465,
			SMTPUsername:           "bot@example.com",
			SMTPPassword:           "super-secret-smtp-pass-999",
			SMTPFromEmail:          "bot@example.com",
			NotifyEnabled:          true,
			TelegramBotToken:       "123456:ABCDEF-bot-token-xyz",
			TelegramChatID:         "998877",
			LowBalanceThresholdUSD: 25,
		},
	})
	if err != nil {
		t.Fatalf("SaveAdminSettings failed: %v", err)
	}
	if strings.Contains(saved.Ops.SMTPPassword, "super-secret") || strings.Contains(saved.Ops.TelegramBotToken, "ABCDEF") {
		t.Fatalf("expected masked secrets in admin DTO, got %+v", saved.Ops)
	}
	pub := notifyMgr.GetPublicConfig(ctx)
	if !pub.AnnouncementEnabled || pub.SupportWeChat != "guapi_kf" {
		t.Fatalf("unexpected public config: %+v", pub)
	}

	// 2. Coupon validation + checkout discount + order refund & CDK voiding
	prod := model.Product{
		Slug:         "coupon-test-plus",
		Title:        "ChatGPT Plus 测试",
		PriceCNY:     "100.00",
		CostCNY:      "80.00",
		ServiceCode:  "chatgpt",
		PlanType:     "gpt-plus",
		StockMode:    "auto_generate",
		CDKPrefix:    "CPN",
		Enabled:      true,
		IsHot:        true,
		ShowInRedeem: true,
	}
	db.Create(&prod)

	db.Create(&model.Coupon{
		Code:          "GUAPI15",
		Title:         "立减15元",
		DiscountType:  "fixed",
		DiscountValue: "15.00",
		MinAmountCNY:  "50.00",
		MaxUses:       2,
		Enabled:       true,
	})

	prev, err := shopSvc.ValidateCoupon(ctx, "guapi15", prod.ID, 1)
	if err != nil || !prev.Valid || prev.DiscountAmount != "15.00" || prev.FinalAmount != "85.00" {
		t.Fatalf("ValidateCoupon unexpected: err=%v prev=%+v", err, prev)
	}

	ordRes, err := shopSvc.CreateOrder(ctx, CreateOrderInput{
		ProductID:       prod.ID,
		Quantity:        1,
		BuyerEmail:      "coupon-buyer@example.com",
		QueryPassword:   "pass1234",
		PaymentProvider: "manual_mock",
		PaymentChannel:  "mock",
		CouponCode:      "guapi15",
	}, "127.0.0.1")
	if err != nil || ordRes.Order.TotalAmount != "85.00" || ordRes.Order.CouponCode != "GUAPI15" || ordRes.Order.DiscountAmount != "15.00" {
		t.Fatalf("CreateOrder with coupon unexpected: err=%v order=%+v", err, ordRes)
	}

	if err := shopSvc.FulfillPaidOrder(ctx, ordRes.Order.OrderNo, "MOCK-CPN-1", "85.00", false); err != nil {
		t.Fatalf("FulfillPaidOrder failed: %v", err)
	}

	// Refund order & verify attached unused CDK is voided
	refRes, err := shopSvc.RefundOrderAndRecycleCDKs(ctx, ordRes.Order.OrderNo, "客户协商退款", true)
	if err != nil || refRes.Order.Status != "refunded" || refRes.VoidedCDKs != 1 || refRes.AlreadyUsedCDKs != 0 {
		t.Fatalf("RefundOrderAndRecycleCDKs unexpected: err=%v res=%+v", err, refRes)
	}
	var cdk model.CDKCode
	db.Where("shop_order_id = ?", ordRes.Order.ID).First(&cdk)
	if cdk.Status != "void" {
		t.Fatalf("expected refunded order CDK to be void, got %s", cdk.Status)
	}
}

func TestAgentPricingAndWholesaleOrder(t *testing.T) {
	cfg := &config.Config{
		AppEnv:            "development",
		AppBaseURL:        "http://127.0.0.1:3012",
		APIPublicURL:      "http://127.0.0.1:8080",
		DBDriver:          "sqlite",
		DBDSN:             ":memory:",
		MasterKey:         "test-master-key-1234567890",
		AdminInitUsername: "admin",
		AdminInitPassword: "Admin@123456",
	}
	db, err := model.InitDB(cfg)
	if err != nil {
		t.Fatalf("init db: %v", err)
	}
	payMgr := payment.NewManager(db, cfg.MasterKey)
	shopSvc := NewShopService(db, cfg, payMgr, nil)
	ctx := context.Background()

	fixedProd := model.Product{
		Slug:          "agent-fixed-prod",
		Title:         "ChatGPT Plus 直充",
		PriceCNY:      "133.00",
		AgentPriceCNY: "110.00",
		CostCNY:       "95.00",
		ServiceCode:   "chatgpt",
		PlanType:      "gpt-plus",
		StockMode:     "auto_generate",
		CDKPrefix:     "AGT",
		Enabled:       true,
	}
	discProd := model.Product{
		Slug:        "agent-disc-prod",
		Title:       "Claude Pro 直充",
		PriceCNY:    "200.00",
		CostCNY:     "145.00",
		ServiceCode: "claude",
		PlanType:    "pro",
		StockMode:   "auto_generate",
		CDKPrefix:   "CLD",
		Enabled:     true,
	}
	db.Create(&fixedProd)
	db.Create(&discProd)

	agent := model.AgentAccount{
		Name:            "老王核心总代",
		Code:            "AG-TEST-8888",
		TierName:        "核心总代",
		DiscountPercent: "85",
		Enabled:         true,
	}
	db.Create(&agent)

	items, err := shopSvc.ListAgentProducts(ctx, &agent, "", "")
	if err != nil {
		t.Fatalf("ListAgentProducts failed: %v", err)
	}
	var gotFixed, gotDisc *AgentProductDTO
	for i := range items {
		if items[i].Slug == "agent-fixed-prod" {
			gotFixed = &items[i]
		}
		if items[i].Slug == "agent-disc-prod" {
			gotDisc = &items[i]
		}
	}
	if gotFixed == nil || gotFixed.AgentPriceCNY != "110.00" || gotFixed.PricingMode != "fixed" || gotFixed.ProfitCNY != "23.00" {
		t.Fatalf("fixed agent price mismatch: %+v", gotFixed)
	}
	if gotDisc == nil || gotDisc.AgentPriceCNY != "170.00" || gotDisc.PricingMode != "discount" || gotDisc.ProfitCNY != "30.00" {
		t.Fatalf("discount agent price mismatch: %+v", gotDisc)
	}

	// Agent wholesale order uses authoritative server-side agent price (2 * 110.00 = 220.00)
	ordRes, err := shopSvc.CreateOrder(ctx, CreateOrderInput{
		ProductID:       fixedProd.ID,
		Quantity:        2,
		BuyerEmail:      "agent-wang@example.com",
		QueryPassword:   "wang1234",
		PaymentProvider: "manual_mock",
		PaymentChannel:  "mock",
		Agent:           &agent,
	}, "127.0.0.1")
	if err != nil {
		t.Fatalf("agent CreateOrder failed: %v", err)
	}
	if ordRes.Order.UnitPrice != "110.00" || ordRes.Order.TotalAmount != "220.00" || ordRes.Order.AgentID == nil || *ordRes.Order.AgentID != agent.ID || ordRes.Order.AgentName != agent.Name {
		t.Fatalf("unexpected agent order pricing/attribution: %+v", ordRes.Order)
	}
}

func TestPromoEligibilityAndHalfPriceAutoRouteBoost(t *testing.T) {
	// Mock Orbitcard: normal Plus costs $16.00 (open fee $2 / 3 + $0.15 = $16.82)
	mockOrbit := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/api/open/v1/getAccountBalance":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"available_balance":"50.00"}}`))
		case "/api/open/v1/getProductCode":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"list":[{"product_code":"OC1","open_card_fee":"2.00","min_initial_amount":"10.00","gpt_plan_prices":[{"id":"gpt-plus","name":"Plus","price":"16.00","currency":"USD"}]}]}}`))
		case "/api/open/v1/getSubscriptionPlans":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"enabled":true,"plans":[{"type":"gpt-plus","service_fee":"0.15"}]}}`))
		case "/api/open/v1/getSubscriptionPaymentRegions":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"plan_type":"gpt-plus","payment_regions":[{"code":"PH","default":true}]}}`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer mockOrbit.Close()

	// Mock ZovoCard: normal Plus costs $19.00, BUT session has half-price promo -> ~$9.50 + $0.50 + $0.15 = $10.15!
	mockZovo := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.Method == http.MethodGet && r.URL.Path == "/balance":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"balance":50.0,"spendable_balance":50.0}}`))
		case r.Method == http.MethodGet && r.URL.Path == "/products":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":[{"product_code":"ZV1","open_fee":1.5,"recharge_fee":0,"min_amount":10}]}`))
		case r.Method == http.MethodGet && r.URL.Path == "/gpt-direct/plans":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"registry":[{"key":"plus","service_fee_usd_minor":15,"purchasable":true}],"payment_regions":[{"country":"PH","currency":"PHP"}]}}`))
		case r.Method == http.MethodGet && r.URL.Path == "/pricing/gpt":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"prices":[{"country_code":"PH","currency":"PHP","plan":"plus","usd_amount":19.0}]}}`))
		case r.Method == http.MethodPost && r.URL.Path == "/gpt-direct/preflight":
			var body struct {
				Product string `json:"product"`
			}
			_ = json.NewDecoder(r.Body).Decode(&body)
			if body.Product == "grok" {
				_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"email":"grok@example.com","currentPlan":"free","promotions":{"premium_monthly_half":{"eligible":true,"discount_percent":50},"super_monthly_half":{"eligible":false}}}}`))
				return
			}
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"email":"lucky@example.com","currentPlan":"free","promotions":{"plus_half":{"eligible":true,"discount_percent":50,"amount_minor":500,"list_amount_minor":1000}}}}`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer mockZovo.Close()

	cfg := &config.Config{
		AppEnv:            "development",
		DBDriver:          "sqlite",
		DBDSN:             ":memory:",
		MasterKey:         "test-master-key-1234567890",
		AdminInitUsername: "admin",
		AdminInitPassword: "Admin@123456",
	}
	db, err := model.InitDB(cfg)
	if err != nil {
		t.Fatalf("init db: %v", err)
	}
	orbitClient, _ := orbitcard.NewClient(orbitcard.Config{
		BaseURL:   mockOrbit.URL,
		APIKey:    "ak_test",
		APISecret: "sk_test",
	})
	zovoClient := zovocard.NewClient(zovocard.StoredConfig{
		Enabled:       true,
		ActiveEnv:     "sandbox",
		SandboxAPIKey: "sk_sbx",
	})
	zovoClient.SetOverrideBaseURL(mockZovo.URL)
	redeemSvc := NewRedeemService(db, cfg, orbitClient, zovoClient)
	ctx := context.Background()

	// 1. Check GPT half-price eligibility
	gptRes, err := redeemSvc.CheckPromoEligibility(ctx, "gpt", json.RawMessage(`{"accessToken":"tok","user":{"email":"lucky@example.com"}}`))
	if err != nil || !gptRes.Eligible || gptRes.DiscountPercent != 50 || gptRes.AccountEmail != "lu***y@example.com" {
		t.Fatalf("unexpected GPT promo check: err=%v res=%+v", err, gptRes)
	}

	// 2. Check Grok first-month half-price eligibility
	grokRes, err := redeemSvc.CheckPromoEligibility(ctx, "grok", json.RawMessage(`"eyJgrok_sso_token"`))
	if err != nil || !grokRes.Eligible || grokRes.DiscountPercent != 50 {
		t.Fatalf("unexpected Grok promo check: err=%v res=%+v", err, grokRes)
	}

	// 3. Auto-route without session -> Orbitcard ($16.82) beats ZovoCard ($19.65)
	prod := model.Product{
		UpstreamProvider: "auto",
		ServiceCode:      "chatgpt",
		PlanType:         "gpt-plus",
		PaymentRegion:    "AUTO",
		CardMode:         "pool_or_create",
		CardMaxUsage:     3,
	}
	noSess := redeemSvc.EvaluateAutoRoute(ctx, &prod)
	if noSess.SelectedProvider != "orbitcard" {
		t.Fatalf("without session expected orbitcard ($16.82 < $19.65), got %+v", noSess)
	}

	// 4. Auto-route WITH half-price-eligible session -> ZovoCard plus_auto ($10.15) beats Orbitcard ($16.82)!
	withSess := redeemSvc.EvaluateAutoRouteForSession(ctx, &prod, json.RawMessage(`{"accessToken":"tok","user":{"email":"lucky@example.com"}}`))
	if withSess.SelectedProvider != "zovocard" || withSess.Zovo.PlanKey != "plus_auto" || withSess.Zovo.TotalCostUSD >= noSess.Orbit.TotalCostUSD {
		t.Fatalf("with half-price session expected zovocard plus_auto winner, got %+v", withSess)
	}
}

func TestCodexCreditsDualChannelMappingAndLivePricing(t *testing.T) {
	if got := toZovoGPTPlan("gpt-credits-500"); got != "credit500" {
		t.Fatalf("expected gpt-credits-500 -> credit500, got %q", got)
	}
	if got := toOrbitGPTPlan("credit500"); got != "gpt-credits-500" {
		t.Fatalf("expected credit500 -> gpt-credits-500, got %q", got)
	}
	if got := toZovoGPTPlan("gpt-credits-25000"); got != "credit25000" {
		t.Fatalf("expected gpt-credits-25000 -> credit25000, got %q", got)
	}

	mockOrbit := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch r.URL.Path {
		case "/api/open/v1/getAccountBalance":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"available_balance":"50.00"}}`))
		case "/api/open/v1/getProductCode":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"list":[{"product_code":"OC446619","open_card_fee":"2.00","min_initial_amount":"10.00","gpt_plan_prices":[]}]}}`))
		case "/api/open/v1/getSubscriptionPlans":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"enabled":true,"plans":[{"type":"gpt-credits-500","service_fee":"0.15"}]}}`))
		case "/api/open/v1/getSubscriptionPaymentRegions":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"plan_type":"gpt-credits-500","payment_regions":[{"code":"PH","default":true}]}}`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer mockOrbit.Close()

	// ZovoCard lists credit500 at PHP 1130.00 (113000 minor) and FX PHP/USD = 65.0 -> 1130/65 * 1.015 = $17.65
	mockZovo := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.Method == http.MethodGet && r.URL.Path == "/balance":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"balance":90.0,"spendable_balance":90.0}}`))
		case r.Method == http.MethodGet && r.URL.Path == "/products":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":[{"product_code":"XL537872","open_fee":1.5,"recharge_fee":0,"min_amount":10}]}`))
		case r.Method == http.MethodGet && r.URL.Path == "/gpt-direct/plans":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"registry":[{"key":"credit500","checkout_currency":"PHP","checkout_amount_minor":113000,"service_fee_usd_minor":15,"purchasable":true}],"payment_regions":[{"country":"PH","currency":"PHP"}]}}`))
		case r.Method == http.MethodGet && r.URL.Path == "/pricing/gpt":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"prices":[]}}`))
		case r.Method == http.MethodGet && r.URL.Path == "/fx/rates":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"rates":[{"currency":"PHP","units_per_usd":65.0}]}}`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer mockZovo.Close()

	cfg := &config.Config{
		AppEnv:            "development",
		DBDriver:          "sqlite",
		DBDSN:             ":memory:",
		MasterKey:         "test-master-key-1234567890",
		AdminInitUsername: "admin",
		AdminInitPassword: "Admin@123456",
	}
	db, err := model.InitDB(cfg)
	if err != nil {
		t.Fatalf("init db: %v", err)
	}
	orbitClient, _ := orbitcard.NewClient(orbitcard.Config{
		BaseURL: mockOrbit.URL, APIKey: "ak_test", APISecret: "sk_test",
	})
	zovoClient := zovocard.NewClient(zovocard.StoredConfig{
		Enabled: true, ActiveEnv: "sandbox", SandboxAPIKey: "sk_sbx",
	})
	zovoClient.SetOverrideBaseURL(mockZovo.URL)
	redeemSvc := NewRedeemService(db, cfg, orbitClient, zovoClient)

	prod := &model.Product{
		UpstreamProvider:    "auto",
		ServiceCode:         "chatgpt",
		PlanType:            "gpt-credits-500",
		PaymentRegion:       "AUTO",
		RequiredCardBalance: "16.00", // stale default from GPT Plus!
		CardMode:            "pool_or_create",
		CardMaxUsage:        3,
		AutoRechargeCard:    true,
		MinRechargeAmount:   "10.00",
	}

	decision := redeemSvc.EvaluateAutoRoute(context.Background(), prod)
	// Both channels must now be eligible, region must resolve to PH (never AUTO), and plan price must reflect ~$17.65 instead of stale $16.00!
	if !decision.Orbit.CanFulfill || !decision.Zovo.CanFulfill {
		t.Fatalf("expected BOTH Orbitcard and ZovoCard eligible for gpt-credits-500, got %+v", decision)
	}
	if decision.Orbit.Region != "PH" || decision.Zovo.Region != "PH" {
		t.Fatalf("expected resolved region PH (never AUTO), got orbit=%q zovo=%q", decision.Orbit.Region, decision.Zovo.Region)
	}
	if decision.Zovo.PlanKey != "credit500" || decision.Orbit.PlanKey != "gpt-credits-500" {
		t.Fatalf("unexpected mapped plan keys: orbit=%q zovo=%q", decision.Orbit.PlanKey, decision.Zovo.PlanKey)
	}
	if decision.Orbit.PlanPriceUSD < 17.5 || decision.Zovo.PlanPriceUSD < 17.5 {
		t.Fatalf("expected live PHP->USD credit500 price (~$17.65) overriding stale $16.00, got orbit=$%.2f zovo=$%.2f", decision.Orbit.PlanPriceUSD, decision.Zovo.PlanPriceUSD)
	}
	// Zovo ($17.65 + $0.50 + $0.15 = $18.30) beats Orbit ($17.65 + $0.67 + $0.15 = $18.47)
	if decision.SelectedProvider != "zovocard" {
		t.Fatalf("expected zovocard lower open-fee winner, got %+v", decision)
	}
	routedOrbit := buildRoutedProduct(*prod, decision.Orbit)
	if parseFloatDefault(routedOrbit.RequiredCardBalance, 0) < 18.0 {
		t.Fatalf("expected routed orbit required_card_balance raised above $18.00, got %q", routedOrbit.RequiredCardBalance)
	}
}

func TestGeminiAutoLowestRegionResolution(t *testing.T) {
	mockZovo := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		if r.URL.Path == "/gpt-direct/plans" && r.URL.Query().Get("product") == "gemini" {
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"payment_regions":[
				{"country":"US","currency":"USD","gemini_plans":{"ai_pro_monthly":{"currency":"USD","amount_micros":19990000,"usd_approx_minor":1999}}},
				{"country":"JP","currency":"JPY","gemini_plans":{"ai_pro_monthly":{"currency":"JPY","amount_micros":2900000000,"usd_approx_minor":1847}}},
				{"country":"TR","currency":"TRY","gemini_plans":{"ai_pro_monthly":{"currency":"TRY","amount_micros":869990000,"usd_approx_minor":1689}}},
				{"country":"EG","currency":"EGP","gemini_plans":{"ai_pro_monthly":{"currency":"EGP","amount_micros":939990000,"usd_approx_minor":1747}}}
			]}}`))
			return
		}
		w.WriteHeader(http.StatusNotFound)
	}))
	defer mockZovo.Close()

	cfg := &config.Config{
		AppEnv:            "development",
		DBDriver:          "sqlite",
		DBDSN:             ":memory:",
		MasterKey:         "test-master-key-1234567890",
		AdminInitUsername: "admin",
		AdminInitPassword: "Admin@123456",
	}
	db, err := model.InitDB(cfg)
	if err != nil {
		t.Fatalf("init db: %v", err)
	}
	zovoClient := zovocard.NewClient(zovocard.StoredConfig{
		Enabled: true, ActiveEnv: "sandbox", SandboxAPIKey: "sk_sbx",
	})
	zovoClient.SetOverrideBaseURL(mockZovo.URL)
	redeemSvc := NewRedeemService(db, cfg, nil, zovoClient)

	cc, cur, usd := redeemSvc.resolveLiveLowestRegionForZovoGemini(context.Background(), "ai_pro_monthly")
	if cc != "TR" || cur != "TRY" || usd != 16.89 {
		t.Fatalf("expected Gemini lowest region TR/TRY/$16.89, got cc=%q cur=%q usd=%.2f", cc, cur, usd)
	}
}
