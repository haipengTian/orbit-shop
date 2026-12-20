package orbitcard

import (
	"context"
	"encoding/json"
	"time"
)

type SubscriptionPlan struct {
	Type                 string `json:"type"`
	Name                 string `json:"name"`
	Category             string `json:"category,omitempty"`
	ServiceCode          string `json:"service_code,omitempty"`
	RequiresSeatQuantity bool   `json:"requires_seat_quantity,omitempty"`
	SeatConfiguration    string `json:"seat_configuration,omitempty"`
	ServiceFee           string `json:"service_fee"`
	FeeConfigured        bool   `json:"fee_configured"`
}

func (p SubscriptionPlan) EffectiveServiceCode() string {
	if p.ServiceCode == "" {
		return "chatgpt"
	}
	return p.ServiceCode
}

type SubscriptionPlansData struct {
	Enabled  bool               `json:"enabled"`
	TierID   int64              `json:"tier_id"`
	TierName string             `json:"tier_name"`
	Plans    []SubscriptionPlan `json:"plans"`
}

type PaymentRegion struct {
	Code    string `json:"code"`
	Default bool   `json:"default"`
}

type PaymentRegionsData struct {
	PlanType       string          `json:"plan_type"`
	PaymentRegions []PaymentRegion `json:"payment_regions"`
}

type CreateSubscriptionRequest struct {
	ServiceCode       string          `json:"service_code,omitempty"`
	ClientOrderNo     string          `json:"client_order_no"`
	PlanType          string          `json:"plan_type"`
	PaymentRegion     string          `json:"payment_region,omitempty"`
	SeatConfiguration string          `json:"seat_configuration,omitempty"`
	SeatQuantity      int             `json:"seat_quantity,omitempty"`
	CardID            int64           `json:"card_id"`
	SessionJSON       json.RawMessage `json:"session_json"`
	Authorized        bool            `json:"authorized"`
	MaxServiceFee     string          `json:"max_service_fee,omitempty"`
}

type RequestError struct {
	Code               string `json:"code,omitempty"`
	Source             string `json:"source,omitempty"`
	Message            string `json:"message,omitempty"`
	SubmissionOutcome  string `json:"submission_outcome,omitempty"` // rejected | unknown
	UpstreamHTTPStatus int    `json:"upstream_http_status,omitempty"`
	UpstreamCode       any    `json:"upstream_code,omitempty"`
	RetryAfterSeconds  int    `json:"retry_after_seconds,omitempty"`
}

type SubscriptionOrderSummary struct {
	TaskNo                string        `json:"task_no"`
	ClientOrderNo         string        `json:"client_order_no"`
	ServiceCode           string        `json:"service_code,omitempty"`
	PlanType              string        `json:"plan_type"`
	PaymentRegion         string        `json:"payment_region,omitempty"`
	SeatConfiguration     string        `json:"seat_configuration,omitempty"`
	SeatQuantity          int           `json:"seat_quantity,omitempty"`
	ServiceFee            string        `json:"service_fee"`
	Currency              string        `json:"currency"`
	FeeStatus             string        `json:"fee_status"`
	BillingPolicy         string        `json:"billing_policy"`
	UpstreamStatus        string        `json:"upstream_status"`
	ResultSource          string        `json:"result_source"`
	UpstreamHTTPStatus    int           `json:"upstream_http_status,omitempty"`
	UpstreamCode          any           `json:"upstream_code,omitempty"`
	UpstreamMessage       string        `json:"upstream_message,omitempty"`
	Status                string        `json:"status"` // queued | running | succeeded | failed
	Stage                 string        `json:"stage,omitempty"`
	SubscriptionSucceeded *bool         `json:"subscription_succeeded"`
	SubscriptionCancelled *bool         `json:"subscriptionCancelled"`
	ErrorCode             string        `json:"error_code"`
	RequestError          *RequestError `json:"request_error,omitempty"`
	CreatedAt             string        `json:"created_at"`
	UpdatedAt             string        `json:"updated_at"`
	ProcessedAt           *string       `json:"processed_at"`
}

type SubscriptionCaptcha struct {
	ID        string  `json:"id"`
	Status    string  `json:"status"` // pending | submitted
	URL       *string `json:"url"`
	ExpiresAt string  `json:"expires_at"`
}

type SubscriptionPayment struct {
	Amount   float64 `json:"amount"`
	Currency string  `json:"currency"`
}

type SubscriptionDetail struct {
	OrderID               string               `json:"orderId"`
	TaskNo                string               `json:"task_no"`
	ClientOrderNo         string               `json:"client_order_no"`
	ServiceCode           string               `json:"service_code,omitempty"`
	Status                string               `json:"status"` // pending | processing | succeeded | failed
	UpstreamStatus        string               `json:"upstream_status,omitempty"`
	TaskStatus            string               `json:"task_status"`
	Stage                 string               `json:"stage,omitempty"`   // awaiting_captcha | captcha_submitted
	Captcha               *SubscriptionCaptcha `json:"captcha,omitempty"` // ephemeral, NEVER persist to DB or logs!
	TargetEmail           string               `json:"targetEmail,omitempty"`
	PlanCode              string               `json:"planCode,omitempty"`
	PlanType              string               `json:"plan_type,omitempty"`
	PaymentRegion         string               `json:"paymentRegion,omitempty"`
	SeatConfiguration     string               `json:"seatConfiguration,omitempty"`
	SeatQuantity          int                  `json:"seatQuantity,omitempty"`
	Payment               *SubscriptionPayment `json:"payment,omitempty"`
	SubscriptionSucceeded *bool                `json:"subscription_succeeded"`
	SubscriptionCancelled *bool                `json:"subscriptionCancelled"`
	ServiceFee            string               `json:"service_fee"`
	Currency              string               `json:"currency"`
	FeeStatus             string               `json:"fee_status"`
	BillingPolicy         string               `json:"billing_policy,omitempty"`
	FailureCode           string               `json:"failureCode,omitempty"`
	FailureMessage        string               `json:"failureMessage,omitempty"`
	ErrorCode             string               `json:"error_code,omitempty"`
	QuerySource           string               `json:"query_source,omitempty"`
	QueriedAt             string               `json:"queried_at,omitempty"`
	ResultAt              *string              `json:"result_at,omitempty"`
	RequestError          *RequestError        `json:"request_error,omitempty"`
	CreatedAt             string               `json:"createdAt,omitempty"`
	UpdatedAt             string               `json:"updatedAt,omitempty"`
	CompletedAt           string               `json:"completedAt,omitempty"`
	ProcessedAt           *string              `json:"processed_at,omitempty"`
}

// EffectiveUpstreamStatus returns the canonical upstream status for determination.
func (d *SubscriptionDetail) EffectiveUpstreamStatus() string {
	if d.Status != "" {
		return d.Status
	}
	return d.UpstreamStatus
}

type GetSubscriptionRequest struct {
	TaskNo        string `json:"task_no,omitempty"`
	ClientOrderNo string `json:"client_order_no,omitempty"`
	OrderID       string `json:"orderId,omitempty"`
}

type GetSubscriptionListRequest struct {
	Page        int    `json:"page,omitempty"`
	PageSize    int    `json:"page_size,omitempty"`
	Status      string `json:"status,omitempty"`
	PlanType    string `json:"plan_type,omitempty"`
	ServiceCode string `json:"service_code,omitempty"`
}

type SubscriptionListData struct {
	Items    []SubscriptionOrderSummary `json:"items"`
	Total    int64                      `json:"total"`
	Page     int                        `json:"page"`
	PageSize int                        `json:"page_size"`
}

func (c *Client) GetSubscriptionPlans(ctx context.Context, serviceCode string) (*SubscriptionPlansData, error) {
	payload := map[string]any{}
	if serviceCode != "" {
		payload["service_code"] = serviceCode
	}
	var out SubscriptionPlansData
	_, err := c.DoJSON(ctx, "/api/open/v1/getSubscriptionPlans", payload, "", 20*time.Second, &out)
	if err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) GetSubscriptionPaymentRegions(ctx context.Context, planType string) (*PaymentRegionsData, error) {
	var out PaymentRegionsData
	_, err := c.DoJSON(ctx, "/api/open/v1/getSubscriptionPaymentRegions", map[string]any{
		"plan_type": planType,
	}, "", 20*time.Second, &out)
	if err != nil {
		return nil, err
	}
	return &out, nil
}

// CreateSubscriptionRaw posts the raw subscription payload with an 85s timeout (within Orbitcard's 80s web wait window).
func (c *Client) CreateSubscriptionRaw(ctx context.Context, rawBody []byte, idempotencyKey string) (*APIResponse, *SubscriptionOrderSummary, *RequestError, error) {
	resp, err := c.DoRaw(ctx, "/api/open/v1/createSubscription", rawBody, idempotencyKey, 85*time.Second)
	if err != nil {
		return resp, nil, nil, err
	}
	var summary SubscriptionOrderSummary
	var reqErr *RequestError

	if resp.Envelope != nil && len(resp.Envelope.Data) > 0 && string(resp.Envelope.Data) != "null" {
		_ = json.Unmarshal(resp.Envelope.Data, &summary)
		if summary.RequestError != nil {
			reqErr = summary.RequestError
		}
		// Sometimes request_error is top-level inside data or envelope; try parsing wrapper.
		if reqErr == nil {
			var wrapper struct {
				RequestError *RequestError `json:"request_error"`
			}
			if json.Unmarshal(resp.Envelope.Data, &wrapper) == nil && wrapper.RequestError != nil {
				reqErr = wrapper.RequestError
			}
		}
	}

	if resp.Envelope == nil {
		return resp, nil, nil, &APIError{HTTPStatus: resp.HTTPStatus, Message: "empty response envelope"}
	}
	if (resp.HTTPStatus != 200 && resp.HTTPStatus != 201) || resp.Envelope.Code != 0 {
		return resp, &summary, reqErr, &APIError{
			HTTPStatus:        resp.HTTPStatus,
			Code:              resp.Envelope.Code,
			Message:           resp.Envelope.DisplayMessage(),
			RetryAfterSeconds: resp.RetryAfterSeconds,
			Data:              resp.Envelope.Data,
		}
	}
	return resp, &summary, reqErr, nil
}

func (c *Client) GetSubscription(ctx context.Context, req GetSubscriptionRequest) (*SubscriptionDetail, *APIResponse, error) {
	var out SubscriptionDetail
	resp, err := c.DoJSON(ctx, "/api/open/v1/getSubscription", req, "", 20*time.Second, &out)
	if err != nil {
		// Even on 59018, try extracting request_error if present in data
		if resp != nil && resp.Envelope != nil && len(resp.Envelope.Data) > 0 && string(resp.Envelope.Data) != "null" {
			_ = json.Unmarshal(resp.Envelope.Data, &out)
		}
		return &out, resp, err
	}
	return &out, resp, nil
}

func (c *Client) GetSubscriptionList(ctx context.Context, req GetSubscriptionListRequest) (*SubscriptionListData, error) {
	var out SubscriptionListData
	_, err := c.DoJSON(ctx, "/api/open/v1/getSubscriptionList", req, "", 25*time.Second, &out)
	if err != nil {
		return nil, err
	}
	return &out, nil
}
