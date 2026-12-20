package orbitcard

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"
)

func TestBuildCanonicalRequestAndSign(t *testing.T) {
	body := []byte(`{"product_code":"YK537SAVE","amount":"100.00"}`)
	sum := sha256.Sum256(body)
	expectedHash := hex.EncodeToString(sum[:])

	canonical := BuildCanonicalRequest(
		"ak_live_123",
		"1700000000",
		"nonce_abc_1234567890",
		"POST",
		"orbitcard.cc",
		"/api/open/v1/createCard",
		"",
		body,
		"idem-order-001",
	)

	lines := strings.Split(canonical, "\n")
	if len(lines) != 10 {
		t.Fatalf("expected strictly 10 lines, got %d: %q", len(lines), canonical)
	}
	if strings.HasSuffix(canonical, "\n") {
		t.Fatalf("canonical request must not have trailing newline")
	}
	if lines[0] != CanonicalVersion || lines[7] != "" || lines[8] != expectedHash || lines[9] != "idem-order-001" {
		t.Fatalf("unexpected canonical lines: %#v", lines)
	}

	// Verify empty idempotency key still keeps 10 lines
	canonicalRead := BuildCanonicalRequest(
		"ak_live_123",
		"1700000000",
		"nonce_abc_1234567890",
		"POST",
		"orbitcard.cc",
		"/api/open/v1/getAccountBalance",
		"",
		[]byte("{}"),
		"",
	)
	readLines := strings.Split(canonicalRead, "\n")
	if len(readLines) != 10 || readLines[7] != "" || readLines[9] != "" {
		t.Fatalf("expected 10 lines with empty query and idempotency_key, got %#v", readLines)
	}

	sig := Sign("super-secret", canonical)
	if len(sig) != 64 || sig != strings.ToLower(sig) {
		t.Fatalf("expected 64-char lowercase hex signature, got %q", sig)
	}
}

func TestClientDoRawSignatureVerification(t *testing.T) {
	const (
		testKey    = "ak_test_key"
		testSecret = "sk_test_secret"
		testNonce  = "fixed_nonce_123456789012"
		testIdem   = "idem-key-12345678"
	)
	fixedTime := time.Unix(1760000000, 0).UTC()
	rawBody := []byte(`{"b":2,"a":1}`) // intentionally unsorted keys to verify raw byte signing

	var serverHost string
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		gotBody, err := io.ReadAll(r.Body)
		if err != nil {
			t.Fatalf("read body: %v", err)
		}
		if string(gotBody) != string(rawBody) {
			t.Fatalf("body modified: got %s want %s", gotBody, rawBody)
		}

		expectedCanonical := BuildCanonicalRequest(
			testKey,
			"1760000000",
			testNonce,
			"POST",
			serverHost,
			"/api/open/v1/createCard",
			"",
			rawBody,
			testIdem,
		)
		expectedSig := Sign(testSecret, expectedCanonical)
		if gotSig := r.Header.Get("X-Signature"); gotSig != expectedSig {
			t.Fatalf("signature mismatch: got %s want %s", gotSig, expectedSig)
		}
		if r.Header.Get("X-API-Key") != testKey || r.Header.Get("Idempotency-Key") != testIdem {
			t.Fatalf("missing required headers")
		}

		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{"code":0,"msg":"ok","data":{"order_no":"OC-1","card_id":42,"status":"success","completed":true}}`))
	}))
	defer srv.Close()

	serverHost = strings.TrimPrefix(srv.URL, "http://")
	client, err := NewClient(Config{
		BaseURL:   srv.URL,
		APIKey:    testKey,
		APISecret: testSecret,
	})
	if err != nil {
		t.Fatalf("new client: %v", err)
	}
	client.nowFunc = func() time.Time { return fixedTime }
	client.nonceFunc = func() (string, error) { return testNonce, nil }

	resp, err := client.CreateCardRaw(context.Background(), rawBody, testIdem)
	if err != nil {
		t.Fatalf("create card raw: %v", err)
	}
	outcome, order := ClassifyCreateCard(resp, err)
	if outcome != CreateCardSuccess || order == nil || order.CardID != 42 {
		t.Fatalf("expected success with card_id=42, got %s %#v", outcome, order)
	}
}

func TestClassifyCreateCardScenarios(t *testing.T) {
	makeResp := func(status int, body string) *APIResponse {
		var env Envelope
		_ = json.Unmarshal([]byte(body), &env)
		return &APIResponse{HTTPStatus: status, Envelope: &env}
	}

	cases := []struct {
		name string
		resp *APIResponse
		err  error
		want CreateCardOutcome
	}{
		{
			name: "final success",
			resp: makeResp(200, `{"code":0,"msg":"ok","data":{"order_no":"OC-1","card_id":101,"status":"success","completed":true}}`),
			want: CreateCardSuccess,
		},
		{
			name: "pending confirm with completed false",
			resp: makeResp(200, `{"code":0,"msg":"ok","data":{"order_no":"OC-1","status":"pending_confirm","completed":false,"retry_after_seconds":5}}`),
			want: CreateCardWaitingConfirmation,
		},
		{
			name: "terminal refunded",
			resp: makeResp(200, `{"code":0,"msg":"ok","data":{"order_no":"OC-2","status":"refunded","completed":true}}`),
			want: CreateCardFinalFailure,
		},
		{
			name: "success without valid card id must NOT fulfill",
			resp: makeResp(200, `{"code":0,"msg":"ok","data":{"order_no":"OC-3","status":"success","completed":true}}`),
			want: CreateCardWaitingConfirmation,
		},
		{
			name: "idempotency conflict 409 requires reconcile",
			resp: makeResp(409, `{"code":30004,"msg":"idempotency key conflict","data":null}`),
			want: CreateCardReconcileRequired,
		},
		{
			name: "network timeout requires reconcile",
			err:  errors.New("context deadline exceeded"),
			want: CreateCardReconcileRequired,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, _ := ClassifyCreateCard(tc.resp, tc.err)
			if got != tc.want {
				t.Fatalf("got %s, want %s", got, tc.want)
			}
		})
	}
}

func TestGetSubscriptionCaptchaParsing(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		_, _ = w.Write([]byte(`{
			"code": 0,
			"msg": "ok",
			"message": "查询完成",
			"data": {
				"orderId": "SUB-20260918-0001",
				"task_no": "SUB-20260918-0001",
				"status": "processing",
				"upstream_status": "processing",
				"task_status": "running",
				"stage": "awaiting_captcha",
				"captcha": {
					"id": "cap_example",
					"status": "pending",
					"url": "https://verify.example.com/api/v1/captcha/verify/cap_example#access=ticket-123",
					"expires_at": "2026-09-18T10:08:00Z"
				},
				"subscription_succeeded": null,
				"fee_status": "frozen"
			}
		}`))
	}))
	defer srv.Close()

	client, _ := NewClient(Config{BaseURL: srv.URL, APIKey: "k", APISecret: "s"})
	detail, _, err := client.GetSubscription(context.Background(), GetSubscriptionRequest{TaskNo: "SUB-20260918-0001"})
	if err != nil {
		t.Fatalf("get subscription: %v", err)
	}
	if detail.Stage != "awaiting_captcha" || detail.Captcha == nil || detail.Captcha.URL == nil {
		t.Fatalf("expected captcha payload, got %#v", detail)
	}
	if !strings.Contains(*detail.Captcha.URL, "#access=ticket-123") {
		t.Fatalf("captcha fragment ticket lost: %s", *detail.Captcha.URL)
	}
	if detail.SubscriptionSucceeded != nil {
		t.Fatalf("expected nil subscription_succeeded while processing")
	}
}
