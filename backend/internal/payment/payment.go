package payment

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"net/url"

	"github.com/shopspring/decimal"
	"gorm.io/gorm"

	"orbit-shop/backend/internal/crypto"
	"orbit-shop/backend/internal/model"
)

var (
	ErrProviderDisabled = errors.New("payment provider is disabled or not configured")
	ErrInvalidSignature = errors.New("invalid payment callback signature")
	ErrAmountMismatch   = errors.New("payment amount does not match order amount")
)

type CreateRequest struct {
	OrderNo     string
	Subject     string
	AmountCNY   string // exact decimal string e.g. "115.00"
	Channel     string // alipay | wxpay | mock
	NotifyURL   string
	ReturnURL   string
	ClientIP    string
}

type CreateResponse struct {
	PayURL         string `json:"pay_url,omitempty"`
	QRCode         string `json:"qr_code,omitempty"`
	GatewayTradeNo string `json:"gateway_trade_no,omitempty"`
	Mode           string `json:"mode"` // redirect | qrcode | mock
}

type NotifyResult struct {
	OrderNo        string
	GatewayTradeNo string
	PaidAmount     string
	Paid           bool
	AckBody        string // e.g. "success"
}

type Provider interface {
	Name() string
	CreatePayment(ctx context.Context, req CreateRequest) (*CreateResponse, error)
	VerifyNotify(ctx context.Context, values url.Values) (*NotifyResult, error)
}

type Manager struct {
	db        *gorm.DB
	masterKey string
}

func NewManager(db *gorm.DB, masterKey string) *Manager {
	return &Manager{db: db, masterKey: masterKey}
}

func (m *Manager) GetProvider(providerName string) (Provider, error) {
	var cfg model.PaymentConfig
	if err := m.db.Where("provider = ? AND enabled = ?", providerName, true).First(&cfg).Error; err != nil {
		return nil, ErrProviderDisabled
	}

	var plain []byte
	if cfg.ConfigEnc != "" {
		var err error
		plain, err = crypto.DecryptAESGCM(m.masterKey, cfg.ConfigEnc)
		if err != nil {
			return nil, fmt.Errorf("decrypt payment config: %w", err)
		}
	}

	switch providerName {
	case "epay":
		var ec EpayConfig
		if len(plain) > 0 {
			if err := json.Unmarshal(plain, &ec); err != nil {
				return nil, fmt.Errorf("parse epay config: %w", err)
			}
		}
		return NewEpayProvider(ec)
	case "alipay_f2f":
		var ac AlipayF2FConfig
		if len(plain) > 0 {
			if err := json.Unmarshal(plain, &ac); err != nil {
				return nil, fmt.Errorf("parse alipay config: %w", err)
			}
		}
		return NewAlipayF2FProvider(ac)
	case "manual_mock":
		return NewManualMockProvider(m.masterKey), nil
	default:
		return nil, ErrProviderDisabled
	}
}

func (m *Manager) ListEnabledPublic() ([]map[string]any, error) {
	var configs []model.PaymentConfig
	if err := m.db.Where("enabled = ?", true).Order("id ASC").Find(&configs).Error; err != nil {
		return nil, err
	}
	res := make([]map[string]any, 0, len(configs))
	for _, c := range configs {
		channels := []string{"alipay"}
		switch c.Provider {
		case "epay":
			channels = []string{"alipay", "wxpay"}
			if c.ConfigEnc != "" {
				if plain, err := crypto.DecryptAESGCM(m.masterKey, c.ConfigEnc); err == nil {
					var ec EpayConfig
					if json.Unmarshal(plain, &ec) == nil {
						channels = ec.EnabledChannels()
					}
				}
			}
		case "alipay_f2f":
			channels = []string{"alipay"}
		case "manual_mock":
			channels = []string{"mock"}
		}
		res = append(res, map[string]any{
			"provider":     c.Provider,
			"display_name": c.DisplayName,
			"channels":     channels,
		})
	}
	return res, nil
}

// VerifyExactAmount compares two decimal strings strictly without floating point drift.
func VerifyExactAmount(expected, actual string) error {
	exp, err := decimal.NewFromString(expected)
	if err != nil {
		return fmt.Errorf("invalid expected amount: %w", err)
	}
	act, err := decimal.NewFromString(actual)
	if err != nil {
		return fmt.Errorf("invalid actual amount: %w", err)
	}
	if !exp.Equal(act) {
		return ErrAmountMismatch
	}
	return nil
}
