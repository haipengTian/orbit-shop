package zovocard

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"strconv"
	"time"
)

type ProxyPlan struct {
	PlanKey       string  `json:"plan_key"`
	ISPLocationCN string  `json:"isp_location_cn"`
	ISPLocation   string  `json:"isp_location"`
	Days          int     `json:"days"`
	Price         float64 `json:"price"`
	ISPType       int     `json:"isp_type"`
}

type ProxyIP struct {
	ID            int64   `json:"id"`
	CreatedAt     string  `json:"created_at"`
	UserID        int64   `json:"user_id"`
	ProductType   string  `json:"product_type"`
	IP            string  `json:"ip"`
	DirectIP      string  `json:"direct_ip"`
	ISPLocation   string  `json:"isp_location"`
	ISPLocationCN string  `json:"isp_location_cn"`
	PlanKey       string  `json:"plan_key"`
	Days          int     `json:"days"`
	Price         float64 `json:"price"`
	ExpireTime    string  `json:"expire_time"`
	Remark        string  `json:"remark"`
	RenewalStatus string  `json:"renewal_status,omitempty"`
}

type ProxyRenewQuote struct {
	ProxyID           int64   `json:"proxy_id"`
	Days              int     `json:"days"`
	Price             float64 `json:"price"`
	CurrentExpireTime string  `json:"current_expire_time"`
}

type ProxyRenewRequest struct {
	ClientRequestID string  `json:"client_request_id"`
	ExpectedPrice   float64 `json:"expected_price"`
	ExpectedDays    int     `json:"expected_days"`
}

type ProxyRenewResult struct {
	OrderID    int64   `json:"order_id"`
	Status     string  `json:"status"` // succeeded | paid | review | refunded
	Days       int     `json:"days"`
	Price      float64 `json:"price"`
	ExpireTime string  `json:"expire_time"`
}

type ProxyDevices struct {
	Connected []string `json:"connected"`
	Banned    []string `json:"banned"`
}

func (c *Client) GetProxyPlans(ctx context.Context, ispType int) ([]ProxyPlan, error) {
	q := url.Values{}
	q.Set("isp_type", strconv.Itoa(ispType))
	raw, err := c.DoCachedGET(ctx, "/proxy/plans", q, 10*time.Minute)
	if err != nil {
		return nil, err
	}
	var plans []ProxyPlan
	if err := json.Unmarshal(raw, &plans); err != nil {
		return nil, err
	}
	return plans, nil
}

// CreateProxyOrder purchases 1-100 static residential IPs. Per doc, upstream takes up to ~60s so timeout is 95s.
func (c *Client) CreateProxyOrder(ctx context.Context, planKey string, num int, idempotencyKey string) ([]ProxyIP, error) {
	payload := map[string]any{"plan_key": planKey, "num": num}
	var out []ProxyIP
	if _, err := c.Do(ctx, http.MethodPost, "/proxy/orders", nil, payload, idempotencyKey, 95*time.Second, &out); err != nil {
		return nil, err
	}
	return out, nil
}

func (c *Client) ListProxyIPs(ctx context.Context) ([]ProxyIP, error) {
	var out []ProxyIP
	if _, err := c.Do(ctx, http.MethodGet, "/proxy/ips", nil, nil, "", 25*time.Second, &out); err != nil {
		return nil, err
	}
	return out, nil
}

func (c *Client) GetProxyRenewQuote(ctx context.Context, proxyID int64) (*ProxyRenewQuote, error) {
	var out ProxyRenewQuote
	if _, err := c.Do(ctx, http.MethodGet, fmt.Sprintf("/proxy/ips/%d/renew-quote", proxyID), nil, nil, "", 20*time.Second, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) RenewProxyIP(ctx context.Context, proxyID int64, req ProxyRenewRequest) (*APIResponse, *ProxyRenewResult, error) {
	var out ProxyRenewResult
	resp, err := c.Do(ctx, http.MethodPost, fmt.Sprintf("/proxy/ips/%d/renew", proxyID), nil, req, "", 45*time.Second, &out)
	return resp, &out, err
}

func (c *Client) GetProxyDevices(ctx context.Context, proxyID int64) (*ProxyDevices, error) {
	var out ProxyDevices
	if _, err := c.Do(ctx, http.MethodGet, fmt.Sprintf("/proxy/ips/%d/devices", proxyID), nil, nil, "", 20*time.Second, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) OperateProxyDevice(ctx context.Context, proxyID int64, action, ip string) (*ProxyDevices, error) {
	var out ProxyDevices
	payload := map[string]any{"ip": ip}
	if _, err := c.Do(ctx, http.MethodPost, fmt.Sprintf("/proxy/ips/%d/devices/%s", proxyID, action), nil, payload, "", 25*time.Second, &out); err != nil {
		return nil, err
	}
	return &out, nil
}
