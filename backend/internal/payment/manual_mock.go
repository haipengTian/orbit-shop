package payment

import (
	"context"
	"net/url"

	"orbit-shop/backend/internal/crypto"
)

// ManualMockProvider supports local testing and manual admin confirmation without an external gateway.
type ManualMockProvider struct {
	masterKey string
}

func NewManualMockProvider(masterKey string) *ManualMockProvider {
	return &ManualMockProvider{masterKey: masterKey}
}

func (p *ManualMockProvider) Name() string { return "manual_mock" }

func (p *ManualMockProvider) CreatePayment(_ context.Context, req CreateRequest) (*CreateResponse, error) {
	sig := crypto.SignOrderAccessToken(p.masterKey, "mock-pay:"+req.OrderNo+":"+req.AmountCNY)
	q := url.Values{}
	q.Set("out_trade_no", req.OrderNo)
	q.Set("money", req.AmountCNY)
	q.Set("sig", sig)
	return &CreateResponse{
		PayURL: req.NotifyURL + "?" + q.Encode(),
		Mode:   "mock",
	}, nil
}

func (p *ManualMockProvider) VerifyNotify(_ context.Context, values url.Values) (*NotifyResult, error) {
	orderNo := values.Get("out_trade_no")
	money := values.Get("money")
	sig := values.Get("sig")
	if orderNo == "" || money == "" || !crypto.VerifyOrderAccessToken(p.masterKey, "mock-pay:"+orderNo+":"+money, sig) {
		return nil, ErrInvalidSignature
	}
	return &NotifyResult{
		OrderNo:        orderNo,
		GatewayTradeNo: "MOCK-" + orderNo,
		PaidAmount:     money,
		Paid:           true,
		AckBody:        "success",
	}, nil
}
