package payment

import (
	"context"
	"crypto"
	"crypto/rand"
	"crypto/rsa"
	"crypto/sha256"
	"crypto/x509"
	"encoding/base64"
	"encoding/json"
	"encoding/pem"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"sort"
	"strings"
	"time"
)

type AlipayF2FConfig struct {
	AppID           string `json:"app_id"`
	PrivateKeyPEM   string `json:"private_key_pem"`
	AlipayPublicPEM string `json:"alipay_public_pem"`
	GatewayURL      string `json:"gateway_url"` // default https://openapi.alipay.com/gateway.do
}

type AlipayF2FProvider struct {
	cfg        AlipayF2FConfig
	privateKey *rsa.PrivateKey
	publicKey  *rsa.PublicKey
	httpClient *http.Client
}

func NewAlipayF2FProvider(cfg AlipayF2FConfig) (*AlipayF2FProvider, error) {
	cfg.AppID = strings.TrimSpace(cfg.AppID)
	cfg.GatewayURL = strings.TrimSpace(cfg.GatewayURL)
	if cfg.GatewayURL == "" {
		cfg.GatewayURL = "https://openapi.alipay.com/gateway.do"
	}
	if cfg.AppID == "" || strings.TrimSpace(cfg.PrivateKeyPEM) == "" || strings.TrimSpace(cfg.AlipayPublicPEM) == "" {
		return nil, errors.New("alipay app_id, private_key_pem, and alipay_public_pem are required")
	}

	priv, err := parseRSAPrivateKey(cfg.PrivateKeyPEM)
	if err != nil {
		return nil, fmt.Errorf("parse alipay private key: %w", err)
	}
	pub, err := parseRSAPublicKey(cfg.AlipayPublicPEM)
	if err != nil {
		return nil, fmt.Errorf("parse alipay public key: %w", err)
	}
	return &AlipayF2FProvider{
		cfg:        cfg,
		privateKey: priv,
		publicKey:  pub,
		httpClient: &http.Client{Timeout: 15 * time.Second},
	}, nil
}

func (p *AlipayF2FProvider) Name() string { return "alipay_f2f" }

func (p *AlipayF2FProvider) CreatePayment(ctx context.Context, req CreateRequest) (*CreateResponse, error) {
	bizContent, err := json.Marshal(map[string]any{
		"out_trade_no":    req.OrderNo,
		"total_amount":    req.AmountCNY,
		"subject":         req.Subject,
		"timeout_express": "15m",
	})
	if err != nil {
		return nil, err
	}

	loc := time.FixedZone("CST", 8*3600)
	params := map[string]string{
		"app_id":      p.cfg.AppID,
		"method":      "alipay.trade.precreate",
		"format":      "JSON",
		"charset":     "utf-8",
		"sign_type":   "RSA2",
		"timestamp":   time.Now().In(loc).Format("2006-01-02 15:04:05"),
		"version":     "1.0",
		"notify_url":  req.NotifyURL,
		"biz_content": string(bizContent),
	}

	sign, err := SignAlipayRSA2(params, p.privateKey)
	if err != nil {
		return nil, err
	}

	form := url.Values{}
	for k, v := range params {
		form.Set(k, v)
	}
	form.Set("sign", sign)

	httpReq, err := http.NewRequestWithContext(ctx, http.MethodPost, p.cfg.GatewayURL, strings.NewReader(form.Encode()))
	if err != nil {
		return nil, err
	}
	httpReq.Header.Set("Content-Type", "application/x-www-form-urlencoded;charset=utf-8")

	resp, err := p.httpClient.Do(httpReq)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	body, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return nil, err
	}

	var parsed struct {
		Response struct {
			Code    string `json:"code"`
			Msg     string `json:"msg"`
			SubMsg  string `json:"sub_msg"`
			QRCode  string `json:"qr_code"`
			TradeNo string `json:"out_trade_no"`
		} `json:"alipay_trade_precreate_response"`
	}
	if err := json.Unmarshal(body, &parsed); err != nil {
		return nil, fmt.Errorf("decode alipay precreate response: %w", err)
	}
	if parsed.Response.Code != "10000" || parsed.Response.QRCode == "" {
		return nil, fmt.Errorf("alipay precreate failed (%s): %s %s", parsed.Response.Code, parsed.Response.Msg, parsed.Response.SubMsg)
	}

	return &CreateResponse{
		QRCode: parsed.Response.QRCode,
		Mode:   "qrcode",
	}, nil
}

func (p *AlipayF2FProvider) VerifyNotify(_ context.Context, values url.Values) (*NotifyResult, error) {
	signB64 := strings.TrimSpace(values.Get("sign"))
	if signB64 == "" {
		return nil, ErrInvalidSignature
	}
	params := make(map[string]string, len(values))
	for k, vals := range values {
		if k == "sign" || k == "sign_type" || len(vals) == 0 {
			continue
		}
		params[k] = vals[0]
	}
	if err := VerifyAlipayRSA2(params, signB64, p.publicKey); err != nil {
		return nil, ErrInvalidSignature
	}
	if params["app_id"] != "" && params["app_id"] != p.cfg.AppID {
		return nil, ErrInvalidSignature
	}

	status := params["trade_status"]
	return &NotifyResult{
		OrderNo:        params["out_trade_no"],
		GatewayTradeNo: params["trade_no"],
		PaidAmount:     params["total_amount"],
		Paid:           status == "TRADE_SUCCESS" || status == "TRADE_FINISHED",
		AckBody:        "success",
	}, nil
}

func buildAlipaySignContent(params map[string]string) string {
	keys := make([]string, 0, len(params))
	for k, v := range params {
		if k == "sign" || v == "" {
			continue
		}
		keys = append(keys, k)
	}
	sort.Strings(keys)
	parts := make([]string, 0, len(keys))
	for _, k := range keys {
		parts = append(parts, k+"="+params[k])
	}
	return strings.Join(parts, "&")
}

func SignAlipayRSA2(params map[string]string, priv *rsa.PrivateKey) (string, error) {
	content := buildAlipaySignContent(params)
	hash := sha256.Sum256([]byte(content))
	sig, err := rsa.SignPKCS1v15(rand.Reader, priv, crypto.SHA256, hash[:])
	if err != nil {
		return "", err
	}
	return base64.StdEncoding.EncodeToString(sig), nil
}

func VerifyAlipayRSA2(params map[string]string, signB64 string, pub *rsa.PublicKey) error {
	sig, err := base64.StdEncoding.DecodeString(signB64)
	if err != nil {
		return err
	}
	content := buildAlipaySignContent(params)
	hash := sha256.Sum256([]byte(content))
	return rsa.VerifyPKCS1v15(pub, crypto.SHA256, hash[:], sig)
}

func parseRSAPrivateKey(pemText string) (*rsa.PrivateKey, error) {
	trimmed := strings.TrimSpace(pemText)
	if !strings.Contains(trimmed, "BEGIN") {
		trimmed = "-----BEGIN PRIVATE KEY-----\n" + trimmed + "\n-----END PRIVATE KEY-----"
	}
	block, _ := pem.Decode([]byte(trimmed))
	if block == nil {
		return nil, errors.New("invalid PEM block")
	}
	if key, err := x509.ParsePKCS8PrivateKey(block.Bytes); err == nil {
		if rsaKey, ok := key.(*rsa.PrivateKey); ok {
			return rsaKey, nil
		}
	}
	return x509.ParsePKCS1PrivateKey(block.Bytes)
}

func parseRSAPublicKey(pemText string) (*rsa.PublicKey, error) {
	trimmed := strings.TrimSpace(pemText)
	if !strings.Contains(trimmed, "BEGIN") {
		trimmed = "-----BEGIN PUBLIC KEY-----\n" + trimmed + "\n-----END PUBLIC KEY-----"
	}
	block, _ := pem.Decode([]byte(trimmed))
	if block == nil {
		return nil, errors.New("invalid PEM block")
	}
	pub, err := x509.ParsePKIXPublicKey(block.Bytes)
	if err != nil {
		return nil, err
	}
	rsaPub, ok := pub.(*rsa.PublicKey)
	if !ok {
		return nil, errors.New("not an RSA public key")
	}
	return rsaPub, nil
}
