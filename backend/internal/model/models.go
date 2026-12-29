package model

import (
	"time"

	"gorm.io/gorm"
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
	PlanBadge           string    `gorm:"size:32" json:"plan_badge"`                                  // Plus | 10x | 20x | 50x
	UpstreamProvider    string    `gorm:"size:32;default:orbitcard;not null;index" json:"upstream_provider"` // orbitcard | zovocard | auto
	FulfillmentType     string    `gorm:"size:32;default:subscription;not null" json:"fulfillment_type"`     // subscription | proxy_ip
	ServiceCode         string    `gorm:"size:32;default:chatgpt;not null" json:"service_code"`
	PlanType            string    `gorm:"size:64;not null" json:"plan_type"`
	PaymentRegion       string    `gorm:"size:16" json:"payment_region"`
	PaymentCurrency     string    `gorm:"size:16" json:"payment_currency"`
	SeatConfiguration   string    `gorm:"size:32" json:"seat_configuration"`
	ProxyPlanKey        string    `gorm:"size:64" json:"proxy_plan_key"`
	ProxyISPType        int       `gorm:"default:0;not null" json:"proxy_isp_type"`
	ProxyDays           int       `gorm:"default:30;not null" json:"proxy_days"`
	NoAutoCardSwitch    bool      `gorm:"default:false;not null" json:"no_auto_card_switch"`
	PriceCNY            string    `gorm:"type:decimal(12,2);not null" json:"price_cny"`
	AgentPriceCNY       string    `gorm:"size:32" json:"agent_price_cny"`
	CostCNY             string    `gorm:"size:32" json:"cost_cny"`
	OriginalPriceCNY    string    `gorm:"size:32" json:"original_price_cny"`
	CardMode            string    `gorm:"size:32;default:pool_or_create;not null" json:"card_mode"` // pool_only | pool_or_create | create_only
	OrbitProductCode    string    `gorm:"size:64" json:"orbit_product_code"`
	ZovoProductCode     string    `gorm:"size:64" json:"zovo_product_code"`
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
	IsHot             bool      `gorm:"default:false;not null" json:"is_hot"`
	Enabled           bool      `gorm:"default:true;not null;index" json:"enabled"`
	SortOrder           int            `gorm:"default:100;not null" json:"sort_order"`
	CreatedAt           time.Time      `json:"created_at"`
	UpdatedAt           time.Time      `json:"updated_at"`
	DeletedAt           gorm.DeletedAt `gorm:"index" json:"-"`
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
	UnitCostCNY       string     `gorm:"size:32" json:"unit_cost_cny"`
	TotalCostCNY      string     `gorm:"size:32" json:"total_cost_cny"`
	CouponCode        string     `gorm:"size:64;index" json:"coupon_code"`
	DiscountAmount    string     `gorm:"size:32" json:"discount_amount"`
	AgentID           *uint      `gorm:"index" json:"agent_id,omitempty"`
	AgentName         string     `gorm:"size:64" json:"agent_name,omitempty"`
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
	RefundedAt        *time.Time `json:"refunded_at"`
	RefundReason      string     `gorm:"size:255" json:"refund_reason"`
	ExpiresAt         time.Time  `gorm:"index;not null" json:"expires_at"`
	ClientIP          string     `gorm:"size:64" json:"client_ip"`
	CreatedAt         time.Time  `json:"created_at"`
	UpdatedAt         time.Time  `json:"updated_at"`
}

// CardPoolItem manages Orbitcard / ZovoCard virtual cards available for automatic redemption allocation.
type CardPoolItem struct {
	ID               uint       `gorm:"primaryKey" json:"id"`
	UpstreamProvider string     `gorm:"size:32;default:orbitcard;not null;uniqueIndex:idx_card_pool_provider_card" json:"upstream_provider"`
	OrbitCardID      int64      `gorm:"not null;uniqueIndex:idx_card_pool_provider_card" json:"orbit_card_id"`
	ProductCode      string     `gorm:"size:64;index" json:"product_code"`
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
	UpstreamProvider      string     `gorm:"size:32;default:orbitcard;not null;index" json:"upstream_provider"`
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
	ZovoOrderID           int64      `gorm:"index" json:"zovo_order_id"`
	CaptchaKind           string     `gorm:"size:32" json:"captcha_kind"`
	CaptchaExpiresAt      *time.Time `json:"captcha_expires_at"`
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

// UpstreamConfig stores encrypted upstream provider credentials (e.g. ZovoCard sandbox/production keys).
type UpstreamConfig struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	Provider  string    `gorm:"size:32;uniqueIndex;not null" json:"provider"` // zovocard
	Enabled   bool      `gorm:"default:false;not null" json:"enabled"`
	ActiveEnv string    `gorm:"size:16;default:sandbox;not null" json:"active_env"` // sandbox | production
	ConfigEnc string    `gorm:"type:text" json:"-"`
	UpdatedAt time.Time `json:"updated_at"`
}

// ProxyOrderItem tracks static residential proxy IPs delivered for a ShopOrder (via ZovoCard).
type ProxyOrderItem struct {
	ID            uint      `gorm:"primaryKey" json:"id"`
	ShopOrderID   uint      `gorm:"index;not null" json:"shop_order_id"`
	OrderNo       string    `gorm:"size:64;index;not null" json:"order_no"`
	BuyerEmail    string    `gorm:"size:160;index;not null" json:"buyer_email"`
	ZovoProxyID   int64     `gorm:"index;not null" json:"zovo_proxy_id"`
	PlanKey       string    `gorm:"size:64" json:"plan_key"`
	ISPLocationCN string    `gorm:"size:128" json:"isp_location_cn"`
	ISPLocation   string    `gorm:"size:128" json:"isp_location"`
	Days          int       `json:"days"`
	RawIP         string    `gorm:"size:255" json:"ip"`
	DirectIP      string    `gorm:"size:255" json:"direct_ip"`
	ExpireTime    string    `gorm:"size:64" json:"expire_time"`
	Status        string    `gorm:"size:24;default:active;not null" json:"status"`
	CreatedAt     time.Time `json:"created_at"`
	UpdatedAt     time.Time `json:"updated_at"`
}

// WebhookEventLog persists deduplicated upstream webhook events & ephemeral 3DS OTP alerts for admin visibility.
type WebhookEventLog struct {
	ID           uint      `gorm:"primaryKey" json:"id"`
	Provider     string    `gorm:"size:32;index;not null" json:"provider"`
	EventKey     string    `gorm:"size:190;uniqueIndex;not null" json:"event_key"`
	EventType    string    `gorm:"size:64;index;not null" json:"event_type"`
	CardID       int64     `gorm:"index" json:"card_id"`
	MaskedCardNo string    `gorm:"size:64" json:"masked_card_no"`
	MerchantName string    `gorm:"size:160" json:"merchant_name"`
	Amount       string    `gorm:"size:32" json:"amount"`
	Currency     string    `gorm:"size:16" json:"currency"`
	OTP          string    `gorm:"size:32" json:"otp,omitempty"`
	Summary      string    `gorm:"size:512" json:"summary"`
	CreatedAt    time.Time `gorm:"index" json:"created_at"`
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

// SiteSetting stores site-wide public storefront configuration and encrypted SMTP / alert credentials.
type SiteSetting struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	Key       string    `gorm:"size:64;uniqueIndex;not null" json:"key"` // default
	PublicJSON string   `gorm:"type:text" json:"public_json"`
	SecretEnc string    `gorm:"type:text" json:"-"`
	UpdatedAt time.Time `json:"updated_at"`
}

// Coupon stores promotional discount codes for storefront checkout.
type Coupon struct {
	ID            uint       `gorm:"primaryKey" json:"id"`
	Code          string     `gorm:"size:64;uniqueIndex;not null" json:"code"`
	Title         string     `gorm:"size:128" json:"title"`
	DiscountType  string     `gorm:"size:16;default:fixed;not null" json:"discount_type"` // fixed | percent
	DiscountValue string     `gorm:"size:32;not null" json:"discount_value"`
	MinAmountCNY  string     `gorm:"size:32;default:0" json:"min_amount_cny"`
	MaxUses       int        `gorm:"default:0;not null" json:"max_uses"` // 0 = unlimited
	UsedCount     int        `gorm:"default:0;not null" json:"used_count"`
	ProductID     uint       `gorm:"default:0;not null;index" json:"product_id"` // 0 = all products
	ExpiresAt     *time.Time `json:"expires_at"`
	Enabled       bool       `gorm:"default:true;not null;index" json:"enabled"`
	CreatedAt     time.Time  `json:"created_at"`
	UpdatedAt     time.Time  `json:"updated_at"`
}

// AgentAccount stores authorized B2B reseller / sales agent passcodes and wholesale discount tiers.
type AgentAccount struct {
	ID              uint           `gorm:"primaryKey" json:"id"`
	Name            string         `gorm:"size:64;not null" json:"name"`
	Code            string         `gorm:"size:64;uniqueIndex;not null" json:"code"`
	TierName        string         `gorm:"size:32;default:金牌代理;not null" json:"tier_name"`
	DiscountPercent string         `gorm:"size:16;default:85;not null" json:"discount_percent"` // e.g. 85 = 8.5折 when product.AgentPriceCNY is empty
	Contact         string         `gorm:"size:128" json:"contact"`
	Note            string         `gorm:"size:255" json:"note"`
	Enabled         bool           `gorm:"default:true;not null;index" json:"enabled"`
	LastLoginAt     *time.Time     `json:"last_login_at"`
	CreatedAt       time.Time      `json:"created_at"`
	UpdatedAt       time.Time      `json:"updated_at"`
	DeletedAt       gorm.DeletedAt `gorm:"index" json:"-"`
}

// AgentSession tracks HttpOnly reseller portal sessions with SHA-256 hashed tokens.
type AgentSession struct {
	ID        uint      `gorm:"primaryKey" json:"id"`
	TokenHash string    `gorm:"size:128;uniqueIndex;not null" json:"-"`
	AgentID   uint      `gorm:"index;not null" json:"agent_id"`
	IP        string    `gorm:"size:64" json:"ip"`
	UserAgent string    `gorm:"size:255" json:"user_agent"`
	ExpiresAt time.Time `gorm:"index;not null" json:"expires_at"`
	CreatedAt time.Time `json:"created_at"`
}

// PageVisit stores lightweight storefront visitor telemetry (PV/UV, referrer, device/browser, IP).
type PageVisit struct {
	ID         uint      `gorm:"primaryKey" json:"id"`
	VisitorID  string    `gorm:"size:64;index;not null" json:"visitor_id"`
	Path       string    `gorm:"size:255;index;not null" json:"path"`
	PageTitle  string    `gorm:"size:128" json:"page_title"`
	Referrer   string    `gorm:"size:255" json:"referrer"`
	RefDomain  string    `gorm:"size:128;index" json:"ref_domain"`
	ClientIP   string    `gorm:"size:64;index" json:"client_ip"`
	DeviceType string    `gorm:"size:24;index" json:"device_type"` // desktop | mobile | tablet | bot
	OS         string    `gorm:"size:32" json:"os"`
	Browser    string    `gorm:"size:32" json:"browser"`
	UserAgent  string    `gorm:"size:255" json:"user_agent"`
	CreatedAt  time.Time `gorm:"index" json:"created_at"`
}
