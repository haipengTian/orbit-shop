package model

import (
	"time"
)

type AdminUser struct {
	ID           uint       `gorm:"primaryKey" json:"id"`
	Username     string     `gorm:"size:64;uniqueIndex;not null" json:"username"`
	PasswordHash string     `gorm:"size:255;not null" json:"-"`
	Role         string     `gorm:"size:32;default:superadmin;not null" json:"role"`
	Disabled     bool       `gorm:"default:false;not null" json:"disabled"`
	LastLoginAt  *time.Time `json:"last_login_at"`
	CreatedAt    time.Time  `json:"created_at"`
	UpdatedAt    time.Time  `json:"updated_at"`
}

type AdminSession struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	TokenHash string    `gorm:"size:128;uniqueIndex;not null" json:"-"`
	AdminID   uint      `gorm:"index;not null" json:"admin_id"`
	IP        string    `gorm:"size:64" json:"ip"`
	UserAgent string    `gorm:"size:255" json:"user_agent"`
	ExpiresAt time.Time `gorm:"index;not null" json:"expires_at"`
	CreatedAt time.Time `json:"created_at"`
}

// Product maps a storefront SKU to Orbitcard subscription & card-allocation strategy.
type Product struct {
	ID                uint      `gorm:"primaryKey" json:"id"`
	Slug              string    `gorm:"size:64;uniqueIndex;not null" json:"slug"`
	Title             string    `gorm:"size:160;not null" json:"title"`
	Subtitle          string    `gorm:"size:255" json:"subtitle"`
	Category          string    `gorm:"size:64;index;default:AI 订阅" json:"category"`
	BadgeText         string    `gorm:"size:64" json:"badge_text"`
	AccentColor       string    `gorm:"size:32;default:emerald" json:"accent_color"` // emerald | blue | violet | amber
	PlanBadge         string    `gorm:"size:32" json:"plan_badge"`                   // Plus | 10x | 20x | 50x
	ServiceCode       string    `gorm:"size:32;default:chatgpt;not null" json:"service_code"`
	PlanType          string    `gorm:"size:64;not null" json:"plan_type"`
	PaymentRegion     string    `gorm:"size:16" json:"payment_region"`
	SeatConfiguration string    `gorm:"size:32" json:"seat_configuration"`
	PriceCNY          string    `gorm:"type:decimal(12,2);not null" json:"price_cny"`
	OriginalPriceCNY  string    `gorm:"type:decimal(12,2)" json:"original_price_cny"`
	CardMode            string    `gorm:"size:32;default:pool_or_create;not null" json:"card_mode"` // pool_only | pool_or_create | create_only
	OrbitProductCode    string    `gorm:"size:64" json:"orbit_product_code"`
	InitialCardAmount   string    `gorm:"size:32" json:"initial_card_amount"`
	RequiredCardBalance string    `gorm:"size:32" json:"required_card_balance"`
	SingleUseCard       bool      `gorm:"default:false;not null" json:"single_use_card"`
	CardMaxUsage        int       `gorm:"default:3;not null" json:"card_max_usage"`
	AutoRechargeCard    bool      `gorm:"default:true;not null" json:"auto_recharge_card"`
	MinRechargeAmount   string    `gorm:"size:32;default:10.00" json:"min_recharge_amount"`
	ReuseAccountCard    bool      `gorm:"default:true;not null" json:"reuse_account_card"`
	MaxServiceFee       string    `gorm:"size:32" json:"max_service_fee"`
	StockMode         string    `gorm:"size:32;default:pool;not null" json:"stock_mode"` // pool (pre-generated CDKs) | auto_generate
	CDKPrefix         string    `gorm:"size:16;default:ORB" json:"cdk_prefix"`
	SoldCount         int64     `gorm:"default:0;not null" json:"sold_count"`
	DetailMarkdown    string    `gorm:"type:text" json:"detail_markdown"`
	NoticeMarkdown    string    `gorm:"type:text" json:"notice_markdown"`
	SupportMarkdown   string    `gorm:"type:text" json:"support_markdown"`
	ShowInRedeem      bool      `gorm:"default:true;not null" json:"show_in_redeem"`
	Enabled           bool      `gorm:"default:true;not null;index" json:"enabled"`
	SortOrder         int       `gorm:"default:100;not null" json:"sort_order"`
	CreatedAt         time.Time `json:"created_at"`
	UpdatedAt         time.Time `json:"updated_at"`
}

// CDKCode tracks each license/redemption key.
type CDKCode struct {
	ID                uint       `gorm:"primaryKey" json:"id"`
	Code              string     `gorm:"size:64;uniqueIndex;not null" json:"code"`
	ProductID         uint       `gorm:"index;not null" json:"product_id"`
	Product           *Product   `gorm:"foreignKey:ProductID" json:"product,omitempty"`
	BatchNo           string     `gorm:"size:64;index" json:"batch_no"`
	Status            string     `gorm:"size:24;index;default:available;not null" json:"status"` // available | reserved | redeeming | used | void
	ShopOrderID       *uint      `gorm:"index" json:"shop_order_id"`
	RedemptionOrderID *uint      `gorm:"index" json:"redemption_order_id"`
	ReservedUntil     *time.Time `gorm:"index" json:"reserved_until"`
	ExpiresAt         *time.Time `json:"expires_at"`
	Note              string     `gorm:"size:255" json:"note"`
	CreatedAt         time.Time  `json:"created_at"`
	UpdatedAt         time.Time  `json:"updated_at"`
}

// ShopOrder represents a storefront guest purchase order.
type ShopOrder struct {
	ID                uint       `gorm:"primaryKey" json:"id"`
	OrderNo           string     `gorm:"size:64;uniqueIndex;not null" json:"order_no"`
	ProductID         uint       `gorm:"index;not null" json:"product_id"`
	Product           *Product   `gorm:"foreignKey:ProductID" json:"product,omitempty"`
	ProductTitle      string     `gorm:"size:160;not null" json:"product_title"`
	Quantity          int        `gorm:"not null" json:"quantity"`
	UnitPrice         string     `gorm:"type:decimal(12,2);not null" json:"unit_price"`
	TotalAmount       string     `gorm:"type:decimal(12,2);not null" json:"total_amount"`
	BuyerEmail        string     `gorm:"size:160;index;not null" json:"buyer_email"`
	QueryPasswordHash string     `gorm:"size:255;not null" json:"-"`
	PaymentProvider   string     `gorm:"size:32;not null" json:"payment_provider"`
	PaymentChannel    string     `gorm:"size:32" json:"payment_channel"` // alipay | wxpay | mock
	GatewayTradeNo    string     `gorm:"size:128;index" json:"gateway_trade_no"`
	Status            string     `gorm:"size:24;index;default:pending_payment;not null" json:"status"` // pending_payment | paid | delivered | expired | refunded
	PayURL            string     `gorm:"type:text" json:"pay_url,omitempty"`
	QRCode            string     `gorm:"type:text" json:"qr_code,omitempty"`
	PaidAt            *time.Time `json:"paid_at"`
	DeliveredAt       *time.Time `json:"delivered_at"`
	ExpiresAt         time.Time  `gorm:"index;not null" json:"expires_at"`
	ClientIP          string     `gorm:"size:64" json:"client_ip"`
	CreatedAt         time.Time  `json:"created_at"`
	UpdatedAt         time.Time  `json:"updated_at"`
}

// CardPoolItem manages Orbitcard virtual cards available for automatic redemption allocation.
type CardPoolItem struct {
	ID              uint       `gorm:"primaryKey" json:"id"`
	OrbitCardID     int64      `gorm:"uniqueIndex;not null" json:"orbit_card_id"`
	ProductCode     string     `gorm:"size:64;index" json:"product_code"`
	MaskedCardNo    string     `gorm:"size:64" json:"masked_card_no"`
	Status          string     `gorm:"size:24;index;default:active;not null" json:"status"` // active | in_use | consumed | frozen | deleted
	SingleUse       bool       `gorm:"default:false;not null" json:"single_use"`
	UsageCount      int        `gorm:"default:0;not null" json:"usage_count"`
	MaxUsage        int        `gorm:"default:3;not null" json:"max_usage"`
	LockedByOrderNo string     `gorm:"size:64;index" json:"locked_by_order_no"`
	Note            string     `gorm:"size:255" json:"note"`
	LastSyncedAt    *time.Time `json:"last_synced_at"`
	CreatedAt       time.Time  `json:"created_at"`
	UpdatedAt       time.Time  `json:"updated_at"`
}

// CardOpenOrder persists createCard idempotency state & raw bytes for safe async reconciliation.
type CardOpenOrder struct {
	ID                uint       `gorm:"primaryKey" json:"id"`
	LocalOrderNo      string     `gorm:"size:64;uniqueIndex;not null" json:"local_order_no"`
	IdempotencyKey    string     `gorm:"size:128;uniqueIndex;not null" json:"idempotency_key"`
	RawBody           string     `gorm:"type:text;not null" json:"-"`
	OrbitOrderNo      string     `gorm:"size:128;index" json:"orbit_order_no"`
	OrbitCardID       int64      `gorm:"index" json:"orbit_card_id"`
	ProductCode       string     `gorm:"size:64;not null" json:"product_code"`
	Amount            string     `gorm:"size:32;not null" json:"amount"`
	MaxUsage          int        `gorm:"default:3;not null" json:"max_usage"`
	Status            string     `gorm:"size:32;index;default:waiting_confirmation;not null" json:"status"` // waiting_confirmation | reconcile_required | success | failed | refunded
	Completed         bool       `gorm:"default:false;not null" json:"completed"`
	RetryAfterSeconds int        `gorm:"default:5;not null" json:"retry_after_seconds"`
	NextPollAt        *time.Time `gorm:"index" json:"next_poll_at"`
	Attempts          int        `gorm:"default:0;not null" json:"attempts"`
	LastError         string     `gorm:"size:255" json:"last_error"`
	CreatedAt         time.Time  `json:"created_at"`
	UpdatedAt         time.Time  `json:"updated_at"`
}

// RedemptionOrder tracks CDK redemption + Orbitcard subscription execution.
// SECURITY: Never persist raw user Session JSON or Captcha URLs in this table.
type RedemptionOrder struct {
	ID                    uint       `gorm:"primaryKey" json:"id"`
	ClientOrderNo         string     `gorm:"size:64;uniqueIndex;not null" json:"client_order_no"`
	IdempotencyKey        string     `gorm:"size:128;uniqueIndex;not null" json:"idempotency_key"`
	CDKCodeID             uint       `gorm:"index;not null" json:"cdk_code_id"`
	CDKCodeText           string     `gorm:"size:64;index;not null" json:"cdk_code"`
	ProductID             uint       `gorm:"index;not null" json:"product_id"`
	ProductTitle          string     `gorm:"size:160" json:"product_title"`
	ServiceCode           string     `gorm:"size:32;default:chatgpt;not null" json:"service_code"`
	PlanType              string     `gorm:"size:64;not null" json:"plan_type"`
	PaymentRegion         string     `gorm:"size:16" json:"payment_region"`
	SeatConfiguration     string     `gorm:"size:32" json:"seat_configuration"`
	OrbitCardID           int64      `gorm:"index" json:"orbit_card_id"`
	CardOpenOrderNo       string     `gorm:"size:64" json:"card_open_order_no"`
	CardRechargedAmount   string     `gorm:"size:32" json:"card_recharged_amount"`
	OrbitTaskNo           string     `gorm:"size:128;index" json:"orbit_task_no"`
	TargetEmail           string     `gorm:"size:160;index" json:"target_email"`
	Status                string     `gorm:"size:32;index;default:queued;not null" json:"status"` // queued | allocating_card | processing | awaiting_captcha | reconciling | succeeded | failed
	UpstreamStatus        string     `gorm:"size:32" json:"upstream_status"`
	TaskStatus            string     `gorm:"size:32" json:"task_status"`
	Stage                 string     `gorm:"size:32" json:"stage"`
	SubscriptionSucceeded *bool      `json:"subscription_succeeded"`
	SubscriptionCancelled *bool      `json:"subscription_cancelled"`
	ServiceFee            string     `gorm:"size:32" json:"service_fee"`
	FeeStatus             string     `gorm:"size:32" json:"fee_status"`
	BillingPolicy         string     `gorm:"size:32" json:"billing_policy"`
	PaymentAmount         string     `gorm:"size:32" json:"payment_amount"`
	PaymentCurrency       string     `gorm:"size:16" json:"payment_currency"`
	SubmissionOutcome     string     `gorm:"size:32" json:"submission_outcome"` // accepted | rejected | unknown
	ErrorCode             string     `gorm:"size:64" json:"error_code"`
	ErrorMessage          string     `gorm:"size:255" json:"error_message"`
	ClientIP              string     `gorm:"size:64" json:"client_ip"`
	ActiveUntil           time.Time  `gorm:"index" json:"active_until"`
	NextPollAt            *time.Time `gorm:"index" json:"next_poll_at"`
	PollAttempts          int        `gorm:"default:0;not null" json:"poll_attempts"`
	CompletedAt           *time.Time `json:"completed_at"`
	CreatedAt             time.Time  `json:"created_at"`
	UpdatedAt             time.Time  `json:"updated_at"`
}

// PaymentConfig stores encrypted payment provider settings.
type PaymentConfig struct {
	ID          uint      `gorm:"primaryKey" json:"id"`
	Provider    string    `gorm:"size:32;uniqueIndex;not null" json:"provider"` // epay | alipay_f2f | manual_mock
	DisplayName string    `gorm:"size:64;not null" json:"display_name"`
	Enabled     bool      `gorm:"default:false;not null" json:"enabled"`
	ConfigEnc   string    `gorm:"type:text" json:"-"`
	UpdatedAt   time.Time `json:"updated_at"`
}

// AuditLog records sensitive admin operations without ever logging secrets, sessions, or PAN/CVV.
type AuditLog struct {
	ID         uint      `gorm:"primaryKey" json:"id"`
	ActorID    uint      `gorm:"index" json:"actor_id"`
	ActorName  string    `gorm:"size:64" json:"actor_name"`
	Action     string    `gorm:"size:64;index;not null" json:"action"`
	TargetType string    `gorm:"size:64" json:"target_type"`
	TargetID   string    `gorm:"size:128" json:"target_id"`
	ClientIP   string    `gorm:"size:64" json:"client_ip"`
	DetailJSON string    `gorm:"type:text" json:"detail_json"`
	CreatedAt  time.Time `gorm:"index" json:"created_at"`
}
