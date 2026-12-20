package orbitcard

import (
	"context"
	"encoding/json"
	"net/http"
	"time"
)

// AccountBalance represents /api/open/v1/getAccountBalance response data.
type AccountBalance struct {
	AvailableBalance     string `json:"available_balance"`
	FrozenBalance        string `json:"frozen_balance"`
	TotalBalance         string `json:"total_balance"`
	PendingDepositAmount string `json:"pending_deposit_amount"`
	EstimatedCardBalance string `json:"estimated_card_balance"`
	UpdatedAt            string `json:"updated_at"`
}

type GPTPlanPrice struct {
	ID         string `json:"id"`
	Name       string `json:"name"`
	Price      string `json:"price"`
	Currency   string `json:"currency"`
	Source     string `json:"source,omitempty"`
	ObservedAt string `json:"observed_at,omitempty"`
	UpdatedAt  string `json:"updated_at,omitempty"`
}

type CardProduct struct {
	ProductCode           string         `json:"product_code"`
	Bin                   string         `json:"bin"`
	CardType              string         `json:"card_type"`
	Network               string         `json:"network"`
	Media                 string         `json:"media"`
	IssuingArea           string         `json:"issuing_area"`
	RemainingOpenCardNum  int            `json:"remaining_open_card_num"`
	OpenCardInventoryMode string         `json:"open_card_inventory_mode"`
	MinInitialAmount      string         `json:"min_initial_amount"`
	MinRetainedBalance    string         `json:"min_retained_balance"`
	OpenCardFee           string         `json:"open_card_fee,omitempty"`
	GPTPlanPrices         []GPTPlanPrice `json:"gpt_plan_prices,omitempty"`
}

type ProductCodeList struct {
	List []CardProduct `json:"list"`
}

type CreateCardRequest struct {
	ProductCode string `json:"product_code"`
	Amount      string `json:"amount"`
	Quantity    int    `json:"quantity,omitempty"`
}

type CreateCardOrder struct {
	OrderNo           string `json:"order_no"`
	CardID            int64  `json:"card_id,omitempty"`
	ProductCode       string `json:"product_code"`
	InitialAmount     string `json:"initial_amount"`
	OpenCardFee       string `json:"open_card_fee"`
	RechargeFee       string `json:"recharge_fee"`
	TotalFeeAmount    string `json:"total_fee_amount"`
	TotalDebitAmount  string `json:"total_debit_amount"`
	Status            string `json:"status"`
	Completed         *bool  `json:"completed,omitempty"`
	RetryAfterSeconds int    `json:"retry_after_seconds,omitempty"`
	ProcessedAt       string `json:"processed_at,omitempty"`
	CreatedAt         string `json:"created_at,omitempty"`
}

type CreateCardOutcome string

const (
	CreateCardSuccess             CreateCardOutcome = "success"
	CreateCardFinalFailure        CreateCardOutcome = "final_failure"
	CreateCardWaitingConfirmation CreateCardOutcome = "waiting_confirmation"
	CreateCardReconcileRequired   CreateCardOutcome = "reconcile_required"
)

// ClassifyCreateCard implements Orbitcard's official single-card classification algorithm.
// Never treat HTTP errors, timeouts, or missing card_id as terminal failure.
func ClassifyCreateCard(resp *APIResponse, err error) (CreateCardOutcome, *CreateCardOrder) {
	if err != nil || resp == nil || resp.HTTPStatus != http.StatusOK || resp.Envelope == nil || resp.Envelope.Code != 0 {
		return CreateCardReconcileRequired, nil
	}
	if len(resp.Envelope.Data) == 0 || string(resp.Envelope.Data) == "null" {
		return CreateCardReconcileRequired, nil
	}
	var order CreateCardOrder
	if unmarshalErr := json.Unmarshal(resp.Envelope.Data, &order); unmarshalErr != nil {
		return CreateCardReconcileRequired, nil
	}
	if order.OrderNo == "" {
		return CreateCardReconcileRequired, nil
	}

	completed := true
	if order.Completed != nil {
		completed = *order.Completed
	}
	validID := order.CardID > 0

	if order.Status == "success" && validID && completed {
		return CreateCardSuccess, &order
	}
	if (order.Status == "failed" || order.Status == "refunded") && completed {
		return CreateCardFinalFailure, &order
	}
	return CreateCardWaitingConfirmation, &order
}

type CardDetailRequest struct {
	CardID          int64   `json:"card_id,omitempty"`
	CardIDs         []int64 `json:"card_ids,omitempty"`
	RevealSensitive bool    `json:"reveal_sensitive,omitempty"`
}

type FreezeCardRequest struct {
	CardID  int64   `json:"card_id,omitempty"`
	CardIDs []int64 `json:"card_ids,omitempty"`
	Status  string  `json:"status"` // ACTIVE or CANCELLED
}

type DeleteCardRequest struct {
	CardID  int64   `json:"card_id,omitempty"`
	CardIDs []int64 `json:"card_ids,omitempty"`
}

type CardListRequest struct {
	Page        int    `json:"page,omitempty"`
	PageSize    int    `json:"page_size,omitempty"`
	Status      string `json:"status,omitempty"`
	ProductCode string `json:"product_code,omitempty"`
	CardID      int64  `json:"card_id,omitempty"`
	CardType    string `json:"card_type,omitempty"`
	Search      string `json:"search,omitempty"`
	StartTime   string `json:"start_time,omitempty"`
	EndTime     string `json:"end_time,omitempty"`
}

type CardFundItem struct {
	CardID int64  `json:"card_id"`
	Amount string `json:"amount"`
}

type CardFundRequest struct {
	CardID int64          `json:"card_id,omitempty"`
	Amount string         `json:"amount,omitempty"`
	Items  []CardFundItem `json:"items,omitempty"`
}

type CardTransactionRequest struct {
	CardID          int64  `json:"card_id,omitempty"`
	Page            int    `json:"page,omitempty"`
	PageSize        int    `json:"page_size,omitempty"`
	TransactionType string `json:"transaction_type,omitempty"`
	Status          string `json:"status,omitempty"`
	Merchant        string `json:"merchant,omitempty"`
	StartTime       string `json:"start_time,omitempty"`
	EndTime         string `json:"end_time,omitempty"`
}

type CardFlowRequest struct {
	CardID   int64  `json:"card_id"`
	Type     string `json:"type"` // recharge or refund
	Page     int    `json:"page,omitempty"`
	PageSize int    `json:"page_size,omitempty"`
}

func (c *Client) GetAccountBalance(ctx context.Context) (*AccountBalance, error) {
	var out AccountBalance
	_, err := c.DoJSON(ctx, "/api/open/v1/getAccountBalance", map[string]any{}, "", 20*time.Second, &out)
	if err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) GetProductCode(ctx context.Context) (*ProductCodeList, error) {
	var out ProductCodeList
	_, err := c.DoJSON(ctx, "/api/open/v1/getProductCode", map[string]any{}, "", 20*time.Second, &out)
	if err != nil {
		return nil, err
	}
	return &out, nil
}

// CreateCardRaw sends an exact persisted rawBody with an explicit idempotency key.
func (c *Client) CreateCardRaw(ctx context.Context, rawBody []byte, idempotencyKey string) (*APIResponse, error) {
	return c.DoRaw(ctx, "/api/open/v1/createCard", rawBody, idempotencyKey, 45*time.Second)
}

func (c *Client) CardDetail(ctx context.Context, req CardDetailRequest) (json.RawMessage, error) {
	var raw json.RawMessage
	_, err := c.DoJSON(ctx, "/api/open/v1/cardDetail", req, "", 25*time.Second, &raw)
	return raw, err
}

func (c *Client) FreezeCard(ctx context.Context, req FreezeCardRequest, idempotencyKey string) (json.RawMessage, error) {
	var raw json.RawMessage
	_, err := c.DoJSON(ctx, "/api/open/v1/freezeCard", req, idempotencyKey, 25*time.Second, &raw)
	return raw, err
}

func (c *Client) DeleteCard(ctx context.Context, req DeleteCardRequest, idempotencyKey string) (json.RawMessage, error) {
	var raw json.RawMessage
	_, err := c.DoJSON(ctx, "/api/open/v1/deleteCard", req, idempotencyKey, 30*time.Second, &raw)
	return raw, err
}

func (c *Client) GetCardList(ctx context.Context, req CardListRequest) (json.RawMessage, error) {
	var raw json.RawMessage
	_, err := c.DoJSON(ctx, "/api/open/v1/getCardList", req, "", 25*time.Second, &raw)
	return raw, err
}

func (c *Client) RechargeCard(ctx context.Context, req CardFundRequest, idempotencyKey string) (json.RawMessage, error) {
	var raw json.RawMessage
	_, err := c.DoJSON(ctx, "/api/open/v1/rechargeCard", req, idempotencyKey, 30*time.Second, &raw)
	return raw, err
}

func (c *Client) RefundCard(ctx context.Context, req CardFundRequest, idempotencyKey string) (json.RawMessage, error) {
	var raw json.RawMessage
	_, err := c.DoJSON(ctx, "/api/open/v1/refundCard", req, idempotencyKey, 30*time.Second, &raw)
	return raw, err
}

func (c *Client) CardTransaction(ctx context.Context, req CardTransactionRequest) (json.RawMessage, error) {
	var raw json.RawMessage
	_, err := c.DoJSON(ctx, "/api/open/v1/cardTransaction", req, "", 25*time.Second, &raw)
	return raw, err
}

func (c *Client) GetCardFlow(ctx context.Context, req CardFlowRequest) (json.RawMessage, error) {
	var raw json.RawMessage
	_, err := c.DoJSON(ctx, "/api/open/v1/getCardFlow", req, "", 25*time.Second, &raw)
	return raw, err
}
