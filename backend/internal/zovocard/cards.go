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

type AccountBalance struct {
	Balance               float64 `json:"balance"`
	SpendableBalance      float64 `json:"spendable_balance"`
	AccountReserveAmount  float64 `json:"account_reserve_amount"`
	AccountReserveEnabled bool    `json:"account_reserve_enabled"`
	MinimumDepositAmount  float64 `json:"minimum_deposit_amount"`
	Currency              string  `json:"currency"`
}

type CardProduct struct {
	ProductCode          string   `json:"product_code"`
	Issuer               string   `json:"issuer,omitempty"`
	Network              string   `json:"network"`
	IssuingArea          string   `json:"issuing_area"`
	CardType             string   `json:"card_type"`
	OpenFee              float64  `json:"open_fee"`
	RechargeFee          float64  `json:"recharge_fee"`
	RTFRate              float64  `json:"rtf_rate"`
	MinAmount            float64  `json:"min_amount"`
	MaxAmount            float64  `json:"max_amount"`
	MinRecharge          float64  `json:"min_recharge,omitempty"`
	RestrictedMerchants  []string `json:"restricted_merchants,omitempty"`
	GoogleChatGPTBlocked bool     `json:"google_chatgpt_blocked"`
}

type OpenCardRequest struct {
	ProductCode string  `json:"product_code"`
	FirstName   string  `json:"first_name"`
	LastName    string  `json:"last_name"`
	InitAmount  float64 `json:"init_amount"`
}

type OpenCardResult struct {
	ID              int64   `json:"id"`
	UserID          int64   `json:"user_id"`
	Issuer          string  `json:"issuer"`
	VMCardID        string  `json:"vm_card_id"`
	CardNumber      string  `json:"card_number"`
	CVV             string  `json:"cvv"`
	Expire          string  `json:"expire"`
	ProductCode     string  `json:"product_code"`
	Network         string  `json:"network"`
	IssuingArea     string  `json:"issuing_area"`
	AvailableAmount float64 `json:"available_amount"`
	Status          string  `json:"status"`
	OpenFee         float64 `json:"open_fee"`
	FirstName       string  `json:"first_name"`
	LastName        string  `json:"last_name"`
	CreatedAt       string  `json:"created_at"`
}

type CardListParams struct {
	Page     int
	PageSize int
	Q        string
	Status   string
	Issuer   string
	Sync     bool
}

type CardDetail struct {
	CardID          string          `json:"card_id"`
	CardNumber      string          `json:"card_number"`
	CVV             string          `json:"cvv"`
	Expire          string          `json:"expire"`
	Status          string          `json:"status"`
	UserName        string          `json:"user_name"`
	AvailableAmount float64         `json:"available_amount"`
	MinRecharge     float64         `json:"min_recharge"`
	CardType        string          `json:"card_type"`
	ProductCode     string          `json:"product_code"`
	Issuer          string          `json:"issuer"`
	Network         string          `json:"network"`
	FirstName       string          `json:"first_name"`
	LastName        string          `json:"last_name"`
	CreateTime      string          `json:"create_time"`
	CardAddress     json.RawMessage `json:"card_address"`
}

type PendingResult struct {
	Pending bool `json:"pending"`
}

func (c *Client) GetBalance(ctx context.Context) (*AccountBalance, error) {
	var out AccountBalance
	if _, err := c.Do(ctx, http.MethodGet, "/balance", nil, nil, "", 20*time.Second, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) GetBalanceLogs(ctx context.Context, page, pageSize int) (json.RawMessage, error) {
	q := url.Values{}
	if page > 0 {
		q.Set("page", strconv.Itoa(page))
	}
	if pageSize > 0 {
		q.Set("page_size", strconv.Itoa(pageSize))
	}
	var raw json.RawMessage
	_, err := c.Do(ctx, http.MethodGet, "/balance-logs", q, nil, "", 20*time.Second, &raw)
	return raw, err
}

func (c *Client) GetProducts(ctx context.Context) ([]CardProduct, error) {
	var out []CardProduct
	if _, err := c.Do(ctx, http.MethodGet, "/products", nil, nil, "", 20*time.Second, &out); err != nil {
		return nil, err
	}
	return out, nil
}

func (c *Client) OpenCard(ctx context.Context, req OpenCardRequest, idempotencyKey string) (*OpenCardResult, error) {
	var out OpenCardResult
	if _, err := c.Do(ctx, http.MethodPost, "/cards/open", nil, req, idempotencyKey, 45*time.Second, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) GetCards(ctx context.Context, p CardListParams) (json.RawMessage, error) {
	q := url.Values{}
	if p.Page > 0 {
		q.Set("page", strconv.Itoa(p.Page))
	}
	if p.PageSize > 0 {
		q.Set("page_size", strconv.Itoa(p.PageSize))
	}
	if p.Q != "" {
		q.Set("q", p.Q)
	}
	if p.Status != "" && p.Status != "all" {
		q.Set("status", p.Status)
	}
	if p.Issuer != "" && p.Issuer != "all" {
		q.Set("issuer", p.Issuer)
	}
	if p.Sync {
		q.Set("sync", "1")
	}
	var raw json.RawMessage
	_, err := c.Do(ctx, http.MethodGet, "/cards", q, nil, "", 35*time.Second, &raw)
	return raw, err
}

func (c *Client) GetCardDetailRaw(ctx context.Context, cardID int64) (json.RawMessage, error) {
	var raw json.RawMessage
	_, err := c.Do(ctx, http.MethodGet, fmt.Sprintf("/cards/%d", cardID), nil, nil, "", 25*time.Second, &raw)
	return raw, err
}

func (c *Client) GetCardDetail(ctx context.Context, cardID int64) (*CardDetail, error) {
	var out CardDetail
	if _, err := c.Do(ctx, http.MethodGet, fmt.Sprintf("/cards/%d", cardID), nil, nil, "", 25*time.Second, &out); err != nil {
		return nil, err
	}
	return &out, nil
}

func (c *Client) GetCardTransactions(ctx context.Context, cardID int64, page, pageSize int, syncFlag bool) (json.RawMessage, error) {
	q := url.Values{}
	if page > 0 {
		q.Set("page", strconv.Itoa(page))
	}
	if pageSize > 0 {
		q.Set("page_size", strconv.Itoa(pageSize))
	}
	if syncFlag {
		q.Set("sync", "1")
	}
	path := "/cards/all-transactions"
	if cardID > 0 {
		path = fmt.Sprintf("/cards/%d/transactions", cardID)
	}
	var raw json.RawMessage
	_, err := c.Do(ctx, http.MethodGet, path, q, nil, "", 30*time.Second, &raw)
	return raw, err
}

func (c *Client) GetCardFundFlows(ctx context.Context, cardID int64) (json.RawMessage, error) {
	var raw json.RawMessage
	_, err := c.Do(ctx, http.MethodGet, fmt.Sprintf("/cards/%d/fund-flows", cardID), nil, nil, "", 20*time.Second, &raw)
	return raw, err
}

func (c *Client) GetCardOpenAIPayments(ctx context.Context, cardID int64) (json.RawMessage, error) {
	var raw json.RawMessage
	_, err := c.Do(ctx, http.MethodGet, fmt.Sprintf("/cards/%d/openai-payments", cardID), nil, nil, "", 20*time.Second, &raw)
	return raw, err
}

func (c *Client) RechargeCard(ctx context.Context, cardID int64, amount float64, idempotencyKey string) (*APIResponse, error) {
	payload := map[string]any{"card_id": cardID, "amount": amount}
	return c.Do(ctx, http.MethodPost, "/cards/recharge", nil, payload, idempotencyKey, 35*time.Second, nil)
}

func (c *Client) RefundCard(ctx context.Context, cardID int64, amount float64, idempotencyKey string) (*APIResponse, *PendingResult, error) {
	payload := map[string]any{"card_id": cardID, "amount": amount}
	var res PendingResult
	resp, err := c.Do(ctx, http.MethodPost, "/cards/refund", nil, payload, idempotencyKey, 35*time.Second, &res)
	if resp != nil && resp.HTTPStatus == http.StatusAccepted {
		res.Pending = true
	}
	return resp, &res, err
}

func (c *Client) FreezeCard(ctx context.Context, cardID int64, freeze bool, idempotencyKey string) error {
	payload := map[string]any{"card_id": cardID, "freeze": freeze}
	_, err := c.Do(ctx, http.MethodPost, "/cards/freeze", nil, payload, idempotencyKey, 25*time.Second, nil)
	return err
}

func (c *Client) DeleteCard(ctx context.Context, cardID int64, idempotencyKey string) (*APIResponse, *PendingResult, error) {
	var res PendingResult
	resp, err := c.Do(ctx, http.MethodDelete, fmt.Sprintf("/cards/%d", cardID), nil, nil, idempotencyKey, 35*time.Second, &res)
	if resp != nil && resp.HTTPStatus == http.StatusAccepted {
		res.Pending = true
	}
	return resp, &res, err
}

func (c *Client) UpdateCardRemark(ctx context.Context, cardID int64, remark string) error {
	_, err := c.Do(ctx, http.MethodPut, fmt.Sprintf("/cards/%d/remark", cardID), nil, map[string]any{"remark": remark}, "", 20*time.Second, nil)
	return err
}
