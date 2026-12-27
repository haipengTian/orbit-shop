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

type DirectCredential struct {
	Mode        string `json:"mode"` // session | access_token | mailbox
	Session     string `json:"session,omitempty"`
	AccessToken string `json:"accessToken,omitempty"`
	Email       string `json:"email,omitempty"`
	Password    string `json:"password,omitempty"`
}

type PreflightRequest struct {
	Product         string           `json:"product,omitempty"`
	Plan            string           `json:"plan,omitempty"`
	Credential      DirectCredential `json:"credential"`
	PaymentCountry  string           `json:"payment_country,omitempty"`
	PaymentCurrency string           `json:"payment_currency,omitempty"`
}

type PreflightResponse struct {
	Email              string          `json:"email"`
	CurrentPlan        string          `json:"currentPlan"`
	CredentialMode     string          `json:"credentialMode"`
	PreflightToken     string          `json:"preflight_token"`
	PreflightExpiresAt string          `json:"preflight_expires_at"`
	PaymentCountry     string          `json:"payment_country"`
	PaymentCurrency    string          `json:"payment_currency"`
	PricingVersion     int             `json:"pricing_version,omitempty"`
	QuoteError         string          `json:"quote_error"`
	BlockingReason     string          `json:"blocking_reason"`
	Quotes             json.RawMessage `json:"quotes,omitempty"`
	Promotions         json.RawMessage `json:"promotions,omitempty"`
}

type CreateDirectOrderRequest struct {
	CardID           int64            `json:"card_id,omitempty"`
	RawCard          string           `json:"raw_card,omitempty"`
	Product          string           `json:"product,omitempty"`
	Plan             string           `json:"plan"`
	PaymentCountry   string           `json:"payment_country,omitempty"`
	PaymentCurrency  string           `json:"payment_currency,omitempty"`
	PaymentProxy     string           `json:"payment_proxy,omitempty"`
	Credential       DirectCredential `json:"credential"`
	PreflightToken   string           `json:"preflight_token,omitempty"`
	ClientRequestID  string           `json:"client_request_id"`
	PricingVersion   int              `json:"pricing_version,omitempty"`
	NoAutoCardSwitch bool             `json:"no_auto_card_switch,omitempty"`
	PriceOverrideUSD int              `json:"price_override_usd,omitempty"`
}

type DirectOrderSummary struct {
	ID                int64   `json:"id"`
	Product           string  `json:"product"`
	Plan              string  `json:"plan"`
	Source            string  `json:"source"`
	Status            string  `json:"status"`
	Stage             string  `json:"stage"`
	Message           string  `json:"message"`
	UserMessage       string  `json:"user_message"`
	AccountEmail      string  `json:"account_email"`
	CardID            int64   `json:"card_id"`
	ServiceFeeMinor   int64   `json:"service_fee_minor"`
	ServiceFeeStatus  string  `json:"service_fee_status"`
	QuotedAmountMinor int64   `json:"quoted_amount_minor"`
	FinalAmountMinor  int64   `json:"final_amount_minor"`
	Currency          string  `json:"currency"`
	RenewalStatus     string  `json:"renewal_status"`
	CaptchaKind       string  `json:"captcha_kind"`
	CaptchaState      string  `json:"captcha_state"`
	CaptchaExpiresAt  *string `json:"captcha_expires_at"`
	ClientRequestID   string  `json:"client_request_id"`
	ErrorCode         string  `json:"error_code"`
	FailureReason     string  `json:"failure_reason"`
	CreatedAt         string  `json:"created_at"`
	UpdatedAt         string  `json:"updated_at"`
}

type DirectOrderDetailResponse struct {
	Order     DirectOrderSummary `json:"order"`
	Events    json.RawMessage    `json:"events,omitempty"`
	CardUsage json.RawMessage    `json:"card_usage,omitempty"`
}

type NativeCaptchaParams struct {
	PaymentIntentID string `json:"paymentIntentId"`
	PublishableKey  string `json:"publishableKey"`
	ClientSecret    string `json:"clientSecret"`
	Last4           string `json:"last4"`
	ExpiresAt       int64  `json:"expiresAt"` // unix ms
}

type NativeCaptchaCompleteResponse struct {
	ID           int64  `json:"id"`
	Status       string `json:"status"`
	Stage        string `json:"stage"`
	UserMessage  string `json:"user_message"`
	Granted      bool   `json:"granted"`
	RetryAllowed bool   `json:"retry_allowed"`
	AttemptsLeft *int   `json:"attempts_left"`
	Exhausted    bool   `json:"exhausted"`
	Expired      bool   `json:"expired"`
	PIStatus     string `json:"pi_status"`
}

type CardRuleConfig struct {
	Product          string `json:"product"`
	CountFailures    bool   `json:"count_failures"`
	LightMaxUses     int    `json:"light_max_uses"`
	Pro20MaxUses     int    `json:"pro20_max_uses"`
	SelectMode       string `json:"select_mode"`
	StrictSelect     bool   `json:"strict_select"`
	AutoSwitchOnFail bool   `json:"auto_switch_on_fail"`
	MaxAutoSwitches  int    `json:"max_auto_switches"`
}

func (c *Client) GetDirectPlans(ctx context.Context, product string) (json.RawMessage, error) {
	q := url.Values{}
	if product != "" {
		q.Set("product", product)
	}
	var raw json.RawMessage
	_, err := c.Do(ctx, http.MethodGet, "/gpt-direct/plans", q, nil, "", 20*time.Second, &raw)
	return raw, err
}

func (c *Client) Preflight(ctx context.Context, req PreflightRequest) (*PreflightResponse, error) {
	var out PreflightResponse
	if _, err := c.Do(ctx, http.MethodPost, "/gpt-direct/preflight", nil, req, "", 40*time.Second, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) CreateDirectOrder(ctx context.Context, req CreateDirectOrderRequest, idempotencyKey string) (*DirectOrderSummary, error) {
	var out DirectOrderSummary
	if _, err := c.Do(ctx, http.MethodPost, "/gpt-direct/orders", nil, req, idempotencyKey, 45*time.Second, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) GetDirectOrder(ctx context.Context, orderID int64) (*DirectOrderDetailResponse, error) {
	var out DirectOrderDetailResponse
	if _, err := c.Do(ctx, http.MethodGet, fmt.Sprintf("/gpt-direct/orders/%d", orderID), nil, nil, "", 20*time.Second, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) ListDirectOrders(ctx context.Context, page, pageSize int) (json.RawMessage, error) {
	q := url.Values{}
	if page > 0 {
		q.Set("page", strconv.Itoa(page))
	}
	if pageSize > 0 {
		q.Set("page_size", strconv.Itoa(pageSize))
	}
	var raw json.RawMessage
	_, err := c.Do(ctx, http.MethodGet, "/gpt-direct/orders", q, nil, "", 20*time.Second, &raw)
	return raw, err
}

func (c *Client) CancelDirectOrder(ctx context.Context, orderID int64) error {
	_, err := c.Do(ctx, http.MethodPost, fmt.Sprintf("/gpt-direct/orders/%d/cancel", orderID), nil, map[string]any{}, "", 20*time.Second, nil)
	return err
}

func (c *Client) CancelRenewal(ctx context.Context, orderID int64) (json.RawMessage, error) {
	var raw json.RawMessage
	_, err := c.Do(ctx, http.MethodPost, fmt.Sprintf("/gpt-direct/orders/%d/cancel-renewal", orderID), nil, map[string]any{}, "", 30*time.Second, &raw)
	return raw, err
}

func (c *Client) GetNativeCaptchaParams(ctx context.Context, orderID int64) (*NativeCaptchaParams, error) {
	var out NativeCaptchaParams
	if _, err := c.Do(ctx, http.MethodGet, fmt.Sprintf("/gpt-direct/orders/%d/native-captcha/params", orderID), nil, nil, "", 20*time.Second, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) CompleteNativeCaptcha(ctx context.Context, orderID int64) (*NativeCaptchaCompleteResponse, error) {
	var out NativeCaptchaCompleteResponse
	if _, err := c.Do(ctx, http.MethodPost, fmt.Sprintf("/gpt-direct/orders/%d/native-captcha/complete", orderID), nil, map[string]any{}, "", 30*time.Second, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) GetCardRules(ctx context.Context, product string) (json.RawMessage, error) {
	q := url.Values{}
	if product != "" {
		q.Set("product", product)
	}
	var raw json.RawMessage
	_, err := c.Do(ctx, http.MethodGet, "/gpt-direct/card-rules", q, nil, "", 20*time.Second, &raw)
	return raw, err
}

func (c *Client) UpdateCardRules(ctx context.Context, rule CardRuleConfig) (json.RawMessage, error) {
	var raw json.RawMessage
	_, err := c.Do(ctx, http.MethodPut, "/gpt-direct/card-rules", nil, rule, "", 20*time.Second, &raw)
	return raw, err
}

func (c *Client) ResetCardUsage(ctx context.Context, cardIDs []int64, scope string) (json.RawMessage, error) {
	if scope == "" {
		scope = "failed"
	}
	payload := map[string]any{"card_ids": cardIDs, "scope": scope}
	var raw json.RawMessage
	_, err := c.Do(ctx, http.MethodPost, "/gpt-direct/cards/reset-usage", nil, payload, "", 20*time.Second, &raw)
	return raw, err
}
