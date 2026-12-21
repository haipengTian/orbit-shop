package payment

import (
	"context"
	"crypto/md5"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"fmt"
	"net/url"
	"sort"
	"strings"
)

type EpayConfig struct {
	GatewayURL   string `json:"gateway_url"` // e.g. https://pay.example.com
	PID          string `json:"pid"`
	Key          string `json:"key"`
	EnableAlipay string `json:"enable_alipay,omitempty"` // "true" | "false" (default true)
	EnableWxpay  string `json:"enable_wxpay,omitempty"`  // "true" | "false" (default true)
}

func (c EpayConfig) EnabledChannels() []string {
	var channels []string
	if strings.ToLower(strings.TrimSpace(c.EnableAlipay)) != "false" {
		channels = append(channels, "alipay")
	}
	if strings.ToLower(strings.TrimSpace(c.EnableWxpay)) != "false" {
		channels = append(channels, "wxpay")
	}
	if len(channels) == 0 {
		return []string{"alipay"}
	}
	return channels
}

type EpayProvider struct {
	cfg EpayConfig
}

func NewEpayProvider(cfg EpayConfig) (*EpayProvider, error) {
	cfg.GatewayURL = strings.TrimRight(strings.TrimSpace(cfg.GatewayURL), "/")
	cfg.PID = strings.TrimSpace(cfg.PID)
	cfg.Key = strings.TrimSpace(cfg.Key)
	if cfg.GatewayURL == "" || cfg.PID == "" || cfg.Key == "" {
		return nil, errors.New("epay gateway_url, pid, and key are required")
	}
	return &EpayProvider{cfg: cfg}, nil
}

func (p *EpayProvider) Name() string { return "epay" }

// SignEpayParams implements the standard Rainbow Epay MD5 signature protocol.
func SignEpayParams(params map[string]string, key string) string {
	keys := make([]string, 0, len(params))
	for k, v := range params {
		if k == "sign" || k == "sign_type" || strings.TrimSpace(v) == "" {
			continue
		}
		keys = append(keys, k)
	}
	sort.Strings(keys)

	parts := make([]string, 0, len(keys))
	for _, k := range keys {
		parts = append(parts, fmt.Sprintf("%s=%s", k, params[k]))
	}
	raw := strings.Join(parts, "&") + key
	sum := md5.Sum([]byte(raw))
	return hex.EncodeToString(sum[:])
}

func (p *EpayProvider) CreatePayment(_ context.Context, req CreateRequest) (*CreateResponse, error) {
	channel := req.Channel
	if channel != "wxpay" {
		channel = "alipay"
	}
	params := map[string]string{
		"pid":          p.cfg.PID,
		"type":         channel,
		"out_trade_no": req.OrderNo,
		"notify_url":   req.NotifyURL,
		"return_url":   req.ReturnURL,
		"name":         req.Subject,
		"money":        req.AmountCNY,
	}
	sign := SignEpayParams(params, p.cfg.Key)

	q := url.Values{}
	for k, v := range params {
		q.Set(k, v)
	}
	q.Set("sign", sign)
	q.Set("sign_type", "MD5")

	return &CreateResponse{
		PayURL: p.cfg.GatewayURL + "/submit.php?" + q.Encode(),
		Mode:   "redirect",
	}, nil
}

func (p *EpayProvider) VerifyNotify(_ context.Context, values url.Values) (*NotifyResult, error) {
	gotSign := strings.ToLower(strings.TrimSpace(values.Get("sign")))
	if gotSign == "" {
		return nil, ErrInvalidSignature
	}
	params := make(map[string]string, len(values))
	for k, vals := range values {
		if len(vals) > 0 {
			params[k] = vals[0]
		}
	}
	expected := SignEpayParams(params, p.cfg.Key)
	if subtle.ConstantTimeCompare([]byte(expected), []byte(gotSign)) != 1 {
		return nil, ErrInvalidSignature
	}
	if params["pid"] != "" && params["pid"] != p.cfg.PID {
		return nil, ErrInvalidSignature
	}

	return &NotifyResult{
		OrderNo:        params["out_trade_no"],
		GatewayTradeNo: params["trade_no"],
		PaidAmount:     params["money"],
		Paid:           params["trade_status"] == "TRADE_SUCCESS",
		AckBody:        "success",
	}, nil
}
