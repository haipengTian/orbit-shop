package payment

import (
	"context"
	"crypto/rand"
	"crypto/rsa"
	"crypto/x509"
	"encoding/pem"
	"net/url"
	"testing"
)

func TestEpaySignAndVerify(t *testing.T) {
	p, err := NewEpayProvider(EpayConfig{
		GatewayURL: "https://pay.example.test",
		PID:        "10086",
		Key:        "secret_key_abc",
	})
	if err != nil {
		t.Fatalf("new epay: %v", err)
	}

	resp, err := p.CreatePayment(context.Background(), CreateRequest{
		OrderNo:   "ORD-20261220-001",
		Subject:   "GPT Plus",
		AmountCNY: "115.00",
		Channel:   "wxpay",
		NotifyURL: "https://shop.test/api/v1/webhooks/payment/epay",
		ReturnURL: "https://shop.test/orders",
	})
	if err != nil || resp.PayURL == "" {
		t.Fatalf("create payment failed: %v", err)
	}

	notifyParams := map[string]string{
		"pid":          "10086",
		"trade_no":     "EPAY999888",
		"out_trade_no": "ORD-20261220-001",
		"type":         "wxpay",
		"name":         "GPT Plus",
		"money":        "115.00",
		"trade_status": "TRADE_SUCCESS",
	}
	sign := SignEpayParams(notifyParams, "secret_key_abc")
	vals := url.Values{}
	for k, v := range notifyParams {
		vals.Set(k, v)
	}
	vals.Set("sign", sign)
	vals.Set("sign_type", "MD5")

	res, err := p.VerifyNotify(context.Background(), vals)
	if err != nil || !res.Paid || res.OrderNo != "ORD-20261220-001" {
		t.Fatalf("verify notify failed: %v %#v", err, res)
	}
	if err := VerifyExactAmount("115.00", res.PaidAmount); err != nil {
		t.Fatalf("amount check failed: %v", err)
	}
	if err := VerifyExactAmount("115.00", "114.99"); err == nil {
		t.Fatalf("expected amount mismatch error")
	}

	// Tampered money must fail signature verification
	vals.Set("money", "0.01")
	if _, err := p.VerifyNotify(context.Background(), vals); err == nil {
		t.Fatalf("expected signature verification failure on tampered money")
	}
}

func TestAlipayRSA2SignAndVerify(t *testing.T) {
	priv, err := rsa.GenerateKey(rand.Reader, 2048)
	if err != nil {
		t.Fatalf("gen rsa key: %v", err)
	}
	privPEM := pem.EncodeToMemory(&pem.Block{Type: "RSA PRIVATE KEY", Bytes: x509.MarshalPKCS1PrivateKey(priv)})
	pubBytes, _ := x509.MarshalPKIXPublicKey(&priv.PublicKey)
	pubPEM := pem.EncodeToMemory(&pem.Block{Type: "PUBLIC KEY", Bytes: pubBytes})

	p, err := NewAlipayF2FProvider(AlipayF2FConfig{
		AppID:           "2026000001",
		PrivateKeyPEM:   string(privPEM),
		AlipayPublicPEM: string(pubPEM),
	})
	if err != nil {
		t.Fatalf("new alipay: %v", err)
	}

	notify := map[string]string{
		"app_id":       "2026000001",
		"out_trade_no": "ORD-ALI-001",
		"trade_no":     "2026122000001",
		"total_amount": "115.00",
		"trade_status": "TRADE_SUCCESS",
	}
	sig, err := SignAlipayRSA2(notify, priv)
	if err != nil {
		t.Fatalf("sign: %v", err)
	}
	vals := url.Values{}
	for k, v := range notify {
		vals.Set(k, v)
	}
	vals.Set("sign", sig)
	vals.Set("sign_type", "RSA2")

	res, err := p.VerifyNotify(context.Background(), vals)
	if err != nil || !res.Paid || res.PaidAmount != "115.00" {
		t.Fatalf("verify notify failed: %v %#v", err, res)
	}
}
