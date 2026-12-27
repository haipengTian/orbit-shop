package zovocard

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
)

func TestClientEnvSwitchAndAsync202AndErrors(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if r.Header.Get("X-API-Key") != "sk_test_sandbox" {
			w.WriteHeader(http.StatusUnauthorized)
			_, _ = w.Write([]byte(`{"code":401,"error_code":"invalid_api_key","msg":"API Key 无效"}`))
			return
		}
		switch r.URL.Path {
		case "/balance":
			_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"balance":128.5,"spendable_balance":128.5,"account_reserve_amount":0,"currency":"USD"}}`))
		case "/gpt-direct/orders":
			w.WriteHeader(http.StatusAccepted)
			_, _ = w.Write([]byte(`{"code":0,"msg":"accepted","data":{"id":981,"plan":"plus","status":"queued","stage":"queued","client_request_id":"req-1"}}`))
		case "/cards/recharge":
			w.WriteHeader(http.StatusBadRequest)
			_, _ = w.Write([]byte(`{"code":400,"error_code":"amount_below_min","msg":"低于最低充值额"}`))
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer srv.Close()

	cli := NewClient(StoredConfig{
		Enabled:       true,
		ActiveEnv:     "sandbox",
		SandboxAPIKey: "sk_test_sandbox",
		ProdAPIKey:    "sk_test_prod",
	})
	cli.SetOverrideBaseURL(srv.URL)

	ctx := context.Background()
	bal, err := cli.GetBalance(ctx)
	if err != nil || bal.SpendableBalance != 128.5 {
		t.Fatalf("unexpected balance: %+v err=%v", bal, err)
	}

	// HTTP 202 accepted should succeed without error
	ord, err := cli.CreateDirectOrder(ctx, CreateDirectOrderRequest{
		CardID:          10,
		Plan:            "plus",
		Credential:      DirectCredential{Mode: "session", Session: "{}"},
		ClientRequestID: "req-1",
	}, "idem-1")
	if err != nil || ord.ID != 981 || ord.Status != "queued" {
		t.Fatalf("expected 202 order queued, got %+v err=%v", ord, err)
	}

	// Error response should expose structured error_code
	_, err = cli.RechargeCard(ctx, 10, 5.0, "idem-rc-1")
	var apiErr *APIError
	if !errors.As(err, &apiErr) || apiErr.ErrorCode != "amount_below_min" || apiErr.HTTPStatus != 400 {
		t.Fatalf("expected structured APIError amount_below_min, got %v", err)
	}

	// Switching to production updates effective key & base URL
	cli.UpdateConfig(StoredConfig{
		Enabled:       true,
		ActiveEnv:     "production",
		SandboxAPIKey: "sk_test_sandbox",
		ProdAPIKey:    "sk_test_prod",
	})
	if cli.ActiveEnv() != "production" || cli.Config().EffectiveAPIKey() != "sk_test_prod" {
		t.Fatalf("expected production env after switch")
	}
}

func TestVerifyWebhookSignature(t *testing.T) {
	secret := "whsec_demo_12345"
	body := []byte(`{"type":"gpt_direct.completed","event_id":"gpt_direct.completed:981"}`)
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write(body)
	sig := hex.EncodeToString(mac.Sum(nil))

	if !VerifyWebhookSignature(secret, body, sig) {
		t.Fatalf("expected valid webhook signature")
	}
	if VerifyWebhookSignature(secret, body, "deadbeef") {
		t.Fatalf("expected invalid signature to fail")
	}
}
