package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math/rand"
	"strings"
	"time"

	"github.com/shopspring/decimal"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"orbit-shop/backend/internal/config"
	"orbit-shop/backend/internal/crypto"
	"orbit-shop/backend/internal/model"
	"orbit-shop/backend/internal/notify"
	"orbit-shop/backend/internal/orbitcard"
	"orbit-shop/backend/internal/zovocard"
)

var (
	ErrCDKInvalid        = errors.New("卡密不存在或格式错误")
	ErrCDKUnavailable    = errors.New("卡密已被使用、正在处理中或已作废")
	ErrProductMismatch   = errors.New("所选充值产品与该卡密不匹配")
	ErrSessionInvalid    = errors.New("Session 格式无效，请粘贴完整的 ChatGPT Session JSON 或 Grok SSO")
	ErrNoAvailableCard   = errors.New("当前暂无可用支付卡，请联系管理员补卡或配置自动开卡参数")
	ErrConcurrencyLimit  = errors.New("当前充值队列较忙，请 10 秒后重试")
	errCardUnusable      = errors.New("card unusable")
	errCardLowBalance    = errors.New("card insufficient balance")
)

type RedeemService struct {
	db        *gorm.DB
	cfg       *config.Config
	orbit     *orbitcard.Client
	zovo      *zovocard.Client
	notifyMgr *notify.Manager
	sem       chan struct{}
}

func (s *RedeemService) SetNotifier(n *notify.Manager) {
	s.notifyMgr = n
}

// CheckLowBalancesAndAlert queries configured upstream balances and dispatches deduplicated low-balance alerts.
func (s *RedeemService) CheckLowBalancesAndAlert(ctx context.Context) {
	if s.notifyMgr == nil {
		return
	}
	checkCtx, cancel := context.WithTimeout(ctx, 10*time.Second)
	defer cancel()
	if s.orbit != nil && s.orbit.IsConfigured() {
		if bal, err := s.orbit.GetAccountBalance(checkCtx); err == nil && bal != nil {
			s.notifyMgr.CheckAndAlertLowBalance(checkCtx, "Orbitcard", parseFloatDefault(bal.AvailableBalance, 0))
		}
	}
	if s.zovo != nil && s.zovo.IsConfigured() {
		if bal, err := s.zovo.GetBalance(checkCtx); err == nil && bal != nil {
			s.notifyMgr.CheckAndAlertLowBalance(checkCtx, "ZovoCard ("+s.zovo.ActiveEnv()+")", bal.SpendableBalance)
		}
	}
}

func NewRedeemService(db *gorm.DB, cfg *config.Config, orbit *orbitcard.Client, zovo *zovocard.Client) *RedeemService {
	maxConc := cfg.SubscriptionMaxConcurrency
	if maxConc < 1 {
		maxConc = 5
	}
	return &RedeemService{
		db:    db,
		cfg:   cfg,
		orbit: orbit,
		zovo:  zovo,
		sem:   make(chan struct{}, maxConc),
	}
}

type SubmitRedeemInput struct {
	ProductID   uint            `json:"product_id,omitempty"`
	PlanType    string          `json:"plan_type,omitempty"`
	CDKCode     string          `json:"cdk_code"`
	SessionJSON json.RawMessage `json:"session_json"`
}

type RedeemStatusDTO struct {
	Order   *model.RedemptionOrder         `json:"order"`
	Captcha *orbitcard.SubscriptionCaptcha `json:"captcha,omitempty"` // ephemeral, NEVER stored in DB
	RetryIn int                            `json:"retry_in_seconds,omitempty"`
}

// SubmitRedemption validates CDK + session, allocates a card (pool or createCard), and submits to Orbitcard.
// SECURITY: SessionJSON is held in memory only for the outbound call and is NEVER persisted to DB or logged.
func (s *RedeemService) SubmitRedemption(ctx context.Context, in SubmitRedeemInput, clientIP string) (*RedeemStatusDTO, error) {
	code := strings.ToUpper(strings.TrimSpace(in.CDKCode))
	if len(code) < 8 || len(code) > 64 {
		return nil, ErrCDKInvalid
	}
	if len(in.SessionJSON) == 0 || len(in.SessionJSON) > 256*1024 {
		return nil, ErrSessionInvalid
	}

	// Step 1: Atomically lock CDK and persist RedemptionOrder BEFORE any external API call
	clientOrderNo := crypto.GenerateOrderNo("SUB")
	idemKey := "redeem-" + clientOrderNo
	now := time.Now().UTC()
	activeUntil := now.Add(15 * time.Minute)

	var (
		cdk     model.CDKCode
		product model.Product
		order   model.RedemptionOrder
	)

	err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		q := tx.Where("code = ?", code)
		if s.cfg.DBDriver == "postgres" {
			q = q.Clauses(clause.Locking{Strength: "UPDATE"})
		}
		if err := q.First(&cdk).Error; err != nil {
			return ErrCDKInvalid
		}
		if cdk.Status != "available" {
			return ErrCDKUnavailable
		}
		if cdk.ExpiresAt != nil && cdk.ExpiresAt.Before(now) {
			return errors.New("该卡密已过期")
		}
		if err := tx.First(&product, cdk.ProductID).Error; err != nil {
			return ErrProductNotFound
		}
		if product.FulfillmentType == "proxy_ip" {
			return errors.New("该商品为家宽代理 IP 自动交付商品，请前往订单查询页直接提取，无需在此兑换")
		}
		if in.ProductID != 0 && in.ProductID != product.ID {
			return ErrProductMismatch
		}
		if strings.TrimSpace(in.PlanType) != "" && in.PlanType != product.PlanType {
			return ErrProductMismatch
		}

		provider := strings.ToLower(strings.TrimSpace(product.UpstreamProvider))
		if provider == "" {
			provider = "orbitcard"
		}
		switch provider {
		case "auto":
			orbitOK := s.orbit != nil && s.orbit.IsConfigured()
			zovoOK := s.zovo != nil && s.zovo.IsConfigured()
			if !orbitOK && !zovoOK {
				return errors.New("Orbitcard 与 ZovoCard 通道均未配置，请联系管理员")
			}
		case "zovocard":
			if s.zovo == nil || !s.zovo.IsConfigured() {
				return errors.New("ZovoCard 通道尚未启用或未配置密钥，请联系管理员")
			}
		default:
			if !s.orbit.IsConfigured() {
				return errors.New("上游 Orbitcard API 尚未配置，请联系管理员在服务端配置密钥")
			}
		}

		// Validate session shape based on upstream provider & service_code
		var targetEmail string
		if provider == "zovocard" {
			_, email, valErr := extractZovoCredential(normalizeZovoProduct(product.ServiceCode), in.SessionJSON)
			if valErr != nil {
				return valErr
			}
			targetEmail = email
		} else {
			email, valErr := validateAndExtractSession(product.ServiceCode, in.SessionJSON)
			if valErr != nil {
				return valErr
			}
			targetEmail = email
		}

		order = model.RedemptionOrder{
			UpstreamProvider:  provider,
			ClientOrderNo:     clientOrderNo,
			IdempotencyKey:    idemKey,
			CDKCodeID:         cdk.ID,
			CDKCodeText:       cdk.Code,
			ProductID:         product.ID,
			ProductTitle:      product.Title,
			ServiceCode:       product.ServiceCode,
			PlanType:          product.PlanType,
			PaymentRegion:     product.PaymentRegion,
			SeatConfiguration: product.SeatConfiguration,
			TargetEmail:       targetEmail,
			Status:            "allocating_card",
			ClientIP:          clientIP,
			ActiveUntil:       activeUntil,
		}
		if err := tx.Create(&order).Error; err != nil {
			return err
		}
		return tx.Model(&cdk).Updates(map[string]any{
			"status":              "redeeming",
			"redemption_order_id": order.ID,
		}).Error
	})
	if err != nil {
		return nil, err
	}

	// Step 2: Acquire subscription concurrency slot
	select {
	case s.sem <- struct{}{}:
		defer func() { <-s.sem }()
	case <-time.After(3 * time.Second):
		s.rejectAndReleaseCDK(ctx, &order, 0, "LOCAL_CONCURRENCY_LIMIT", ErrConcurrencyLimit.Error())
		return nil, ErrConcurrencyLimit
	case <-ctx.Done():
		s.rejectAndReleaseCDK(ctx, &order, 0, "REQUEST_CANCELLED", "请求已取消")
		return nil, ctx.Err()
	}

	// Smart dual-upstream routing when product.UpstreamProvider == "auto":
	// evaluates live balance/card-pool eligibility on both Orbitcard and ZovoCard and selects the lowest-cost eligible channel.
	var fallbackProduct *model.Product
	if order.UpstreamProvider == "auto" {
		decision := s.EvaluateAutoRouteForSession(ctx, &product, in.SessionJSON)
		if decision.SelectedProvider == "" || len(decision.Order) == 0 {
			s.rejectAndReleaseCDK(ctx, &order, 0, "NO_ELIGIBLE_UPSTREAM", decision.Reason)
			return nil, errors.New(decision.Reason)
		}
		candMap := map[string]UpstreamCandidate{
			"orbitcard": decision.Orbit,
			"zovocard":  decision.Zovo,
		}
		primary := candMap[decision.Order[0]]
		product = buildRoutedProduct(product, primary)
		order.UpstreamProvider = product.UpstreamProvider
		order.ServiceCode = product.ServiceCode
		order.PlanType = product.PlanType
		order.PaymentRegion = product.PaymentRegion
		_ = s.db.WithContext(ctx).Model(&order).Updates(map[string]any{
			"upstream_provider": order.UpstreamProvider,
			"service_code":      order.ServiceCode,
			"plan_type":         order.PlanType,
			"payment_region":    order.PaymentRegion,
		}).Error
		if len(decision.Order) > 1 {
			sec := buildRoutedProduct(product, candMap[decision.Order[1]])
			fallbackProduct = &sec
		}
	}

	// Route ZovoCard orders cleanly to ZovoCard direct pipeline (with safe pre-charge failover if auto-routed)
	if order.UpstreamProvider == "zovocard" {
		return s.submitZovoRedemptionWithFailover(ctx, &product, fallbackProduct, &order, in.SessionJSON)
	}

	// If product uses Orbitcard directly with payment_region = "" or "AUTO", pick Orbitcard's live lowest supported region
	// (or Orbitcard's default region for non-pricing plans like gpt-credits-500). NEVER pass literal "AUTO" upstream!
	if strings.EqualFold(strings.TrimSpace(product.PaymentRegion), "AUTO") {
		product.PaymentRegion = ""
		order.PaymentRegion = ""
	}
	if isGPTServiceCode(product.ServiceCode) && (strings.TrimSpace(product.PaymentRegion) == "" || isCreditPlan(product.PlanType)) {
		if lowCC, lowUSD := s.resolveLiveLowestRegionForOrbitGPT(ctx, product.PlanType); lowCC != "" || lowUSD > 0 {
			if strings.TrimSpace(product.PaymentRegion) == "" && lowCC != "" {
				product.PaymentRegion = lowCC
				order.PaymentRegion = lowCC
			}
			if lowUSD > 0 {
				existing := parseFloatDefault(product.RequiredCardBalance, 0)
				if lowUSD+0.5 > existing {
					product.RequiredCardBalance = fmt.Sprintf("%.2f", lowUSD+0.5)
				}
			}
		}
		_ = s.db.WithContext(ctx).Model(&order).Update("payment_region", order.PaymentRegion).Error
	}

	// Step 3: Allocate card_id (sticky renewal / pool / auto-recharge / createCard)
	cardID, openOrderNo, rechargedAmt, cardErr := s.allocateCard(ctx, &product, order.ClientOrderNo, order.TargetEmail)
	if cardErr != nil {
		// Safe pre-charge failover to ZovoCard if auto-routed and secondary is eligible
		if fallbackProduct != nil && fallbackProduct.UpstreamProvider == "zovocard" {
			order.UpstreamProvider = "zovocard"
			order.ServiceCode = fallbackProduct.ServiceCode
			order.PlanType = fallbackProduct.PlanType
			order.PaymentRegion = fallbackProduct.PaymentRegion
			_ = s.db.WithContext(ctx).Model(&order).Updates(map[string]any{
				"upstream_provider": order.UpstreamProvider,
				"service_code":      order.ServiceCode,
				"plan_type":         order.PlanType,
				"payment_region":    order.PaymentRegion,
			}).Error
			return s.submitZovoRedemptionWithFailover(ctx, fallbackProduct, nil, &order, in.SessionJSON)
		}
		s.rejectAndReleaseCDK(ctx, &order, 0, "CARD_ALLOCATION_FAILED", cardErr.Error())
		return nil, cardErr
	}

	return s.submitOrbitWithAllocatedCard(ctx, &product, &order, cardID, openOrderNo, rechargedAmt, in.SessionJSON)
}

func (s *RedeemService) submitOrbitAfterAllocation(ctx context.Context, product *model.Product, order *model.RedemptionOrder, rawSession json.RawMessage) (*RedeemStatusDTO, error) {
	cardID, openOrderNo, rechargedAmt, cardErr := s.allocateCard(ctx, product, order.ClientOrderNo, order.TargetEmail)
	if cardErr != nil {
		s.rejectAndReleaseCDK(ctx, order, 0, "CARD_ALLOCATION_FAILED", cardErr.Error())
		return nil, cardErr
	}
	return s.submitOrbitWithAllocatedCard(ctx, product, order, cardID, openOrderNo, rechargedAmt, rawSession)
}

func (s *RedeemService) submitOrbitWithAllocatedCard(ctx context.Context, product *model.Product, order *model.RedemptionOrder, cardID int64, openOrderNo, rechargedAmt string, rawSession json.RawMessage) (*RedeemStatusDTO, error) {
	_ = s.db.WithContext(ctx).Model(order).Updates(map[string]any{
		"orbit_card_id":         cardID,
		"card_open_order_no":    openOrderNo,
		"card_recharged_amount": rechargedAmt,
		"status":                "processing",
	}).Error
	order.OrbitCardID = cardID
	order.CardOpenOrderNo = openOrderNo
	order.CardRechargedAmount = rechargedAmt

	// Step 4: Submit subscription request to Orbitcard
	safeRegion := strings.TrimSpace(product.PaymentRegion)
	if strings.EqualFold(safeRegion, "AUTO") {
		safeRegion = ""
	}
	orbitPlanType := product.PlanType
	if isGPTServiceCode(product.ServiceCode) {
		if mapped := toOrbitGPTPlan(orbitPlanType); mapped != "" {
			orbitPlanType = mapped
		}
	}
	subReq := orbitcard.CreateSubscriptionRequest{
		ClientOrderNo:     order.ClientOrderNo,
		PlanType:          orbitPlanType,
		PaymentRegion:     safeRegion,
		SeatConfiguration: product.SeatConfiguration,
		CardID:            cardID,
		SessionJSON:       rawSession,
		Authorized:        true,
		MaxServiceFee:     product.MaxServiceFee,
	}
	if product.ServiceCode == "grok" {
		subReq.ServiceCode = "grok"
	}

	rawBody, err := json.Marshal(subReq)
	if err != nil {
		s.rejectAndReleaseCDK(ctx, order, cardID, "MARSHAL_ERROR", "构造订阅请求失败")
		return nil, errors.New("构造订阅请求失败")
	}

	_, summary, reqErr, subErr := s.orbit.CreateSubscriptionRaw(ctx, rawBody, order.IdempotencyKey)

	if subErr == nil && summary != nil {
		nextPoll := time.Now().UTC().Add(3 * time.Second)
		updates := map[string]any{
			"orbit_task_no":          summary.TaskNo,
			"service_fee":            summary.ServiceFee,
			"fee_status":             summary.FeeStatus,
			"billing_policy":         summary.BillingPolicy,
			"upstream_status":        summary.UpstreamStatus,
			"task_status":            summary.Status,
			"stage":                  summary.Stage,
			"subscription_succeeded": summary.SubscriptionSucceeded,
			"subscription_cancelled": summary.SubscriptionCancelled,
			"submission_outcome":     "accepted",
			"status":                 "processing",
			"next_poll_at":           &nextPoll,
		}
		if summary.Stage == "awaiting_captcha" {
			updates["status"] = "awaiting_captcha"
		}
		_ = s.db.WithContext(ctx).Model(order).Updates(updates).Error
		_ = s.db.WithContext(ctx).First(order, order.ID).Error

		// Handle rare immediate terminal response
		if summary.SubscriptionSucceeded != nil {
			if *summary.SubscriptionSucceeded {
				s.finalizeSucceeded(ctx, order)
			} else {
				s.finalizeFailed(ctx, order, summary.ErrorCode, "上游确认订阅失败", true)
			}
			_ = s.db.WithContext(ctx).First(order, order.ID).Error
		}
		return &RedeemStatusDTO{Order: order, RetryIn: 3}, nil
	}

	// Evaluate error per Orbitcard Subscription API V1 safety rules
	var apiErr *orbitcard.APIError
	isRejected := false
	errCode := "UPSTREAM_ERROR"
	errMsg := "订阅提交结果待确认，系统正在自动对账"

	if reqErr != nil && reqErr.SubmissionOutcome == "rejected" {
		isRejected = true
		if reqErr.Code != "" {
			errCode = reqErr.Code
		}
		if reqErr.Message != "" {
			errMsg = reqErr.Message
		}
	}
	if errors.As(subErr, &apiErr) {
		errCode = fmt.Sprintf("%d", apiErr.Code)
		if apiErr.Message != "" {
			errMsg = apiErr.Message
		}
		// Pre-submission rejections that never freeze/submit upstream
		switch apiErr.Code {
		case 59001, 59002, 59004, 59005, 59007, 59008, 59013, 59015, 59016, 59027, 30002:
			isRejected = true
		}
		// HTTP 400 / 422 business validation errors are deterministic pre-submission rejections unless explicitly marked unknown
		if (apiErr.HTTPStatus == 400 || apiErr.HTTPStatus == 422) && (reqErr == nil || reqErr.SubmissionOutcome != "unknown") {
			isRejected = true
		}
		if apiErr.Code == 59005 && reqErr != nil {
			// Mark card appropriately in pool if frozen or deleting
			if reqErr.Code == "relay_card_risk_frozen" || reqErr.Code == "relay_card_inactive" {
				_ = s.db.WithContext(ctx).Model(&model.CardPoolItem{}).
					Where("orbit_card_id = ?", cardID).
					Updates(map[string]any{"status": "frozen", "locked_by_order_no": ""}).Error
			} else if reqErr.Code == "relay_card_delete_pending" {
				_ = s.db.WithContext(ctx).Model(&model.CardPoolItem{}).
					Where("orbit_card_id = ?", cardID).
					Updates(map[string]any{"status": "deleted", "locked_by_order_no": ""}).Error
			}
		}
	}

	if isRejected {
		s.rejectAndReleaseCDK(ctx, order, cardID, errCode, mapFriendlyErrorMessage(errCode, errMsg))
		_ = s.db.WithContext(ctx).First(order, order.ID).Error
		return &RedeemStatusDTO{Order: order}, nil
	}

	// Unknown outcome / timeout / 59018: NEVER release CDK or create a second order!
	// Persist task_no if returned and keep CDK locked while worker reconciles.
	nextPoll := time.Now().UTC().Add(5 * time.Second)
	unknownMsg := "上游响应超时或待确认，系统正在自动核对订单状态，请勿重复提交"
	if errMsg != "" && errMsg != "订阅提交结果待确认，系统正在自动对账" {
		unknownMsg = fmt.Sprintf("上游待核对 (%s)：%s", errCode, errMsg)
	}
	updates := map[string]any{
		"status":             "reconciling",
		"submission_outcome": "unknown",
		"error_code":         errCode,
		"error_message":      truncate(unknownMsg, 240),
		"next_poll_at":       &nextPoll,
	}
	if summary != nil && summary.TaskNo != "" {
		updates["orbit_task_no"] = summary.TaskNo
	}
	_ = s.db.WithContext(ctx).Model(order).Updates(updates).Error
	_ = s.db.WithContext(ctx).First(order, order.ID).Error
	return &RedeemStatusDTO{Order: order, RetryIn: 5}, nil
}

// PollRedemption queries Orbitcard getSubscription for an active order and returns live ephemeral captcha data.
func (s *RedeemService) PollRedemption(ctx context.Context, clientOrderNo string) (*RedeemStatusDTO, error) {
	var order model.RedemptionOrder
	if err := s.db.WithContext(ctx).Where("client_order_no = ?", strings.TrimSpace(clientOrderNo)).First(&order).Error; err != nil {
		return nil, errors.New("未找到该兑换订单")
	}

	if order.Status == "succeeded" || order.Status == "failed" {
		return &RedeemStatusDTO{Order: &order}, nil
	}

	if order.UpstreamProvider == "zovocard" {
		return s.pollZovoRedemption(ctx, &order)
	}

	if !s.orbit.IsConfigured() {
		return &RedeemStatusDTO{Order: &order, RetryIn: 5}, nil
	}

	req := orbitcard.GetSubscriptionRequest{}
	if order.OrbitTaskNo != "" {
		req.TaskNo = order.OrbitTaskNo
	} else {
		req.ClientOrderNo = order.ClientOrderNo
	}

	detail, apiResp, err := s.orbit.GetSubscription(ctx, req)
	retryIn := 5
	if apiResp != nil && apiResp.RetryAfterSeconds > retryIn {
		retryIn = apiResp.RetryAfterSeconds
	}
	if detail != nil && detail.RequestError != nil && detail.RequestError.RetryAfterSeconds > retryIn {
		retryIn = detail.RequestError.RetryAfterSeconds
	}

	if err != nil {
		var apiErr *orbitcard.APIError
		if errors.As(err, &apiErr) && (apiErr.HTTPStatus == 404 || apiErr.Code == 59009) && order.SubmissionOutcome == "unknown" {
			// Confirmed order does not exist upstream when submission outcome was unknown
			s.finalizeFailed(ctx, &order, "59009", "上游未查到该订单，已自动释放卡密供您重试", true)
			_ = s.db.WithContext(ctx).First(&order, order.ID).Error
			return &RedeemStatusDTO{Order: &order}, nil
		}
		// Transient query error or relay_query_busy: keep current state, ask caller to back off
		nextPoll := time.Now().UTC().Add(time.Duration(retryIn) * time.Second)
		_ = s.db.WithContext(ctx).Model(&order).Update("next_poll_at", &nextPoll).Error
		return &RedeemStatusDTO{Order: &order, RetryIn: retryIn}, nil
	}

	if detail == nil {
		return &RedeemStatusDTO{Order: &order, RetryIn: retryIn}, nil
	}

	updates := map[string]any{
		"upstream_status":        detail.EffectiveUpstreamStatus(),
		"task_status":            detail.TaskStatus,
		"stage":                  detail.Stage,
		"subscription_succeeded": detail.SubscriptionSucceeded,
		"subscription_cancelled": detail.SubscriptionCancelled,
		"service_fee":            detail.ServiceFee,
		"fee_status":             detail.FeeStatus,
		"billing_policy":         detail.BillingPolicy,
		"poll_attempts":          order.PollAttempts + 1,
	}
	if detail.TaskNo != "" {
		updates["orbit_task_no"] = detail.TaskNo
	}
	if detail.TargetEmail != "" {
		updates["target_email"] = detail.TargetEmail
	}
	if detail.PaymentRegion != "" {
		updates["payment_region"] = detail.PaymentRegion
	}
	if detail.Payment != nil {
		updates["payment_amount"] = fmt.Sprintf("%.2f", detail.Payment.Amount)
		updates["payment_currency"] = detail.Payment.Currency
	}
	if detail.FailureCode != "" {
		updates["error_code"] = detail.FailureCode
	}
	if detail.FailureMessage != "" {
		updates["error_message"] = detail.FailureMessage
	}

	// Determine terminal vs in-progress strictly by upstream status / subscription_succeeded
	upStatus := detail.EffectiveUpstreamStatus()
	if (detail.SubscriptionSucceeded != nil && *detail.SubscriptionSucceeded) || upStatus == "succeeded" {
		_ = s.db.WithContext(ctx).Model(&order).Updates(updates).Error
		s.finalizeSucceeded(ctx, &order)
		_ = s.db.WithContext(ctx).First(&order, order.ID).Error
		return &RedeemStatusDTO{Order: &order}, nil
	}

	if (detail.SubscriptionSucceeded != nil && !*detail.SubscriptionSucceeded) || upStatus == "failed" {
		_ = s.db.WithContext(ctx).Model(&order).Updates(updates).Error
		errCode := detail.FailureCode
		if errCode == "" {
			errCode = detail.ErrorCode
		}
		errMsg := detail.FailureMessage
		if errMsg == "" {
			errMsg = "订阅执行失败，已释放卡密，请检查账号或重新获取 Session 后重试"
		}
		s.finalizeFailed(ctx, &order, errCode, mapFriendlyErrorMessage(errCode, errMsg), true)
		_ = s.db.WithContext(ctx).First(&order, order.ID).Error
		return &RedeemStatusDTO{Order: &order}, nil
	}

	// Still processing
	if detail.Stage == "awaiting_captcha" {
		updates["status"] = "awaiting_captcha"
		retryIn = 4
	} else {
		updates["status"] = "processing"
	}
	nextPoll := time.Now().UTC().Add(nextBackoff(order.PollAttempts + 1))
	updates["next_poll_at"] = &nextPoll
	_ = s.db.WithContext(ctx).Model(&order).Updates(updates).Error
	_ = s.db.WithContext(ctx).First(&order, order.ID).Error

	// Return ephemeral captcha ONLY in live HTTP response (never persisted to DB)
	return &RedeemStatusDTO{
		Order:   &order,
		Captcha: detail.Captcha,
		RetryIn: retryIn,
	}, nil
}

func (s *RedeemService) LookupByCDK(ctx context.Context, cdkCode string) (*RedeemStatusDTO, error) {
	code := strings.ToUpper(strings.TrimSpace(cdkCode))
	var order model.RedemptionOrder
	if err := s.db.WithContext(ctx).Where("cdk_code_text = ?", code).Order("id DESC").First(&order).Error; err != nil {
		return nil, errors.New("未找到该卡密对应的充值记录")
	}
	return s.PollRedemption(ctx, order.ClientOrderNo)
}

func effectiveCardMaxUsage(product *model.Product) int {
	if product != nil {
		if product.CardMaxUsage >= 1 {
			return product.CardMaxUsage
		}
		if product.SingleUseCard {
			return 1
		}
	}
	return 3
}

func parseFlexDecimal(raw any) (decimal.Decimal, bool) {
	switch v := raw.(type) {
	case string:
		s := strings.TrimSpace(v)
		if s == "" {
			return decimal.Zero, false
		}
		d, err := decimal.NewFromString(s)
		return d, err == nil
	case json.Number:
		d, err := decimal.NewFromString(v.String())
		return d, err == nil
	case float64:
		return decimal.NewFromFloat(v), true
	default:
		return decimal.Zero, false
	}
}

func (s *RedeemService) unlockPoolCard(ctx context.Context, cardID int64, orderNo string, newStatus string) {
	s.unlockPoolCardByProvider(ctx, "orbitcard", cardID, orderNo, newStatus)
}

func (s *RedeemService) unlockPoolCardByProvider(ctx context.Context, provider string, cardID int64, orderNo string, newStatus string) {
	if newStatus == "" {
		newStatus = "active"
	}
	_ = s.db.WithContext(ctx).Model(&model.CardPoolItem{}).
		Where("upstream_provider = ? AND orbit_card_id = ? AND locked_by_order_no = ?", provider, cardID, orderNo).
		Updates(map[string]any{"status": newStatus, "locked_by_order_no": ""}).Error
}

// ensureCardReadyForSubscription checks live card status & balance via cardDetail.
// If balance is below required amount (+ min_retained_balance), it automatically tops up
// via idempotent rechargeCard when product.AutoRechargeCard is enabled.
func (s *RedeemService) ensureCardReadyForSubscription(ctx context.Context, cardID int64, product *model.Product, orderNo string) (string, error) {
	reqBalStr := strings.TrimSpace(product.RequiredCardBalance)
	if reqBalStr == "" {
		reqBalStr = strings.TrimSpace(product.InitialCardAmount)
	}
	if reqBalStr == "" {
		// No balance threshold configured on product -> skip live balance verification
		return "", nil
	}
	requiredBal, err := decimal.NewFromString(reqBalStr)
	if err != nil || requiredBal.LessThanOrEqual(decimal.Zero) {
		return "", nil
	}

	raw, err := s.orbit.CardDetail(ctx, orbitcard.CardDetailRequest{
		CardID:          cardID,
		RevealSensitive: false,
	})
	if err != nil {
		return "", fmt.Errorf("查询卡片 #%d 实时余额失败: %w", cardID, err)
	}

	dec := json.NewDecoder(strings.NewReader(string(raw)))
	dec.UseNumber()
	var detail map[string]any
	if err := dec.Decode(&detail); err != nil {
		return "", fmt.Errorf("解析卡片 #%d 详情失败: %w", cardID, err)
	}

	status := strings.ToUpper(strings.TrimSpace(fmt.Sprint(detail["status"])))
	switch status {
	case "CANCELLED", "FROZEN", "INACTIVE":
		s.unlockPoolCard(ctx, cardID, orderNo, "frozen")
		return "", fmt.Errorf("%w: 卡片 #%d 当前状态为 %s", errCardUnusable, cardID, status)
	case "DELETED", "CLOSED":
		s.unlockPoolCard(ctx, cardID, orderNo, "deleted")
		return "", fmt.Errorf("%w: 卡片 #%d 当前状态为 %s", errCardUnusable, cardID, status)
	}

	var currentBal decimal.Decimal
	var hasBal bool
	for _, key := range []string{"available_amount", "available_balance", "balance"} {
		if d, ok := parseFlexDecimal(detail[key]); ok {
			currentBal = d
			hasBal = true
			break
		}
	}
	if !hasBal {
		return "", nil
	}

	minRetained := decimal.Zero
	if d, ok := parseFlexDecimal(detail["min_retained_balance"]); ok && d.GreaterThan(decimal.Zero) {
		minRetained = d
	}

	targetBal := requiredBal.Add(minRetained)
	if currentBal.GreaterThanOrEqual(targetBal) {
		return "", nil
	}

	if !product.AutoRechargeCard {
		s.unlockPoolCard(ctx, cardID, orderNo, "active")
		return "", fmt.Errorf("%w: 卡片 #%d 余额不足（当前 $%s，需 $%s）且未开启自动补差充值", errCardLowBalance, cardID, currentBal.StringFixed(2), targetBal.StringFixed(2))
	}

	deficit := targetBal.Sub(currentBal)
	rechargeAmt := deficit
	if minStr := strings.TrimSpace(product.MinRechargeAmount); minStr != "" {
		if minRec, mErr := decimal.NewFromString(minStr); mErr == nil && minRec.GreaterThan(rechargeAmt) {
			rechargeAmt = minRec
		}
	}
	rechargeAmt = rechargeAmt.RoundUp(2)
	rechargeStr := rechargeAmt.StringFixed(2)

	idemKey := fmt.Sprintf("topup-%s-%d", orderNo, cardID)
	if _, err := s.orbit.RechargeCard(ctx, orbitcard.CardFundRequest{
		CardID: cardID,
		Amount: rechargeStr,
	}, idemKey); err != nil {
		s.unlockPoolCard(ctx, cardID, orderNo, "active")
		return "", fmt.Errorf("卡片 #%d 余额不足（当前 $%s，需 $%s），自动补充 $%s 失败：%w",
			cardID, currentBal.StringFixed(2), targetBal.StringFixed(2), rechargeStr, err)
	}

	return rechargeStr, nil
}

func (s *RedeemService) lockSpecificPoolCard(ctx context.Context, cardID int64, product *model.Product, orderNo string) bool {
	return s.lockSpecificPoolCardByProvider(ctx, "orbitcard", cardID, product, orderNo)
}

func (s *RedeemService) lockSpecificPoolCardByProvider(ctx context.Context, provider string, cardID int64, product *model.Product, orderNo string) bool {
	var locked bool
	_ = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		q := tx.Where("upstream_provider = ? AND orbit_card_id = ? AND status = ? AND usage_count < max_usage", provider, cardID, "active")
		if product.OrbitProductCode != "" {
			q = q.Where("product_code = ? OR product_code = ''", product.OrbitProductCode)
		}
		if s.cfg.DBDriver == "postgres" {
			q = q.Clauses(clause.Locking{Strength: "UPDATE", Options: "SKIP LOCKED"})
		}
		var card model.CardPoolItem
		if err := q.First(&card).Error; err != nil {
			return err
		}
		if err := tx.Model(&card).Updates(map[string]any{
			"status":             "in_use",
			"locked_by_order_no": orderNo,
		}).Error; err != nil {
			return err
		}
		locked = true
		return nil
	})
	return locked
}

func (s *RedeemService) allocateCard(ctx context.Context, product *model.Product, orderNo string, targetEmail string) (int64, string, string, error) {
	maxUsage := effectiveCardMaxUsage(product)

	// 1. Try card pool (sticky account card first, then general pool) unless create_only
	if product.CardMode != "create_only" {
		tried := make([]int64, 0, 6)
		var lastSkippableErr error

		// 1a. Sticky renewal: prefer the card this targetEmail last succeeded with
		if product.ReuseAccountCard && strings.TrimSpace(targetEmail) != "" {
			var prevOrder model.RedemptionOrder
			qPrev := s.db.WithContext(ctx).
				Where("upstream_provider = ? AND LOWER(target_email) = LOWER(?) AND status = ? AND orbit_card_id > 0", "orbitcard", strings.TrimSpace(targetEmail), "succeeded")
			if product.ServiceCode != "" {
				qPrev = qPrev.Where("service_code = ?", product.ServiceCode)
			}
			if err := qPrev.Order("id DESC").First(&prevOrder).Error; err == nil && prevOrder.OrbitCardID > 0 {
				if s.lockSpecificPoolCard(ctx, prevOrder.OrbitCardID, product, orderNo) {
					tried = append(tried, prevOrder.OrbitCardID)
					rechargedAmt, readyErr := s.ensureCardReadyForSubscription(ctx, prevOrder.OrbitCardID, product, orderNo)
					if readyErr == nil {
						return prevOrder.OrbitCardID, "", rechargedAmt, nil
					}
					if errors.Is(readyErr, errCardUnusable) || errors.Is(readyErr, errCardLowBalance) {
						lastSkippableErr = readyErr
					} else {
						s.unlockPoolCard(ctx, prevOrder.OrbitCardID, orderNo, "active")
						return 0, "", "", readyErr
					}
				}
			}
		}

		// 1b. General pool loop (skip frozen/deleted or low-balance cards if auto-recharge is off)
		for attempt := 0; attempt < 5; attempt++ {
			var card model.CardPoolItem
			err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
				q := tx.Where("upstream_provider = ? AND status = ? AND usage_count < max_usage", "orbitcard", "active")
				if product.OrbitProductCode != "" {
					q = q.Where("product_code = ? OR product_code = ''", product.OrbitProductCode)
				}
				if len(tried) > 0 {
					q = q.Where("orbit_card_id NOT IN ?", tried)
				}
				q = q.Order("usage_count ASC, id ASC")
				if s.cfg.DBDriver == "postgres" {
					q = q.Clauses(clause.Locking{Strength: "UPDATE", Options: "SKIP LOCKED"})
				}
				if err := q.First(&card).Error; err != nil {
					return err
				}
				return tx.Model(&card).Updates(map[string]any{
					"status":             "in_use",
					"locked_by_order_no": orderNo,
				}).Error
			})
			if err != nil || card.OrbitCardID <= 0 {
				break
			}
			tried = append(tried, card.OrbitCardID)

			rechargedAmt, readyErr := s.ensureCardReadyForSubscription(ctx, card.OrbitCardID, product, orderNo)
			if readyErr == nil {
				return card.OrbitCardID, "", rechargedAmt, nil
			}
			if errors.Is(readyErr, errCardUnusable) || errors.Is(readyErr, errCardLowBalance) {
				lastSkippableErr = readyErr
				continue
			}
			// Fatal error (e.g. recharge failed due to insufficient wallet balance)
			s.unlockPoolCard(ctx, card.OrbitCardID, orderNo, "active")
			return 0, "", "", readyErr
		}

		if product.CardMode == "pool_only" {
			if lastSkippableErr != nil {
				return 0, "", "", lastSkippableErr
			}
			return 0, "", "", ErrNoAvailableCard
		}
	}

	// 2. Fallback or create_only: open a fresh card via Orbitcard createCard with full idempotency persistence
	if product.OrbitProductCode == "" || product.InitialCardAmount == "" {
		return 0, "", "", ErrNoAvailableCard
	}

	openOrder, err := s.OpenCardWithPersistence(ctx, product.OrbitProductCode, product.InitialCardAmount, maxUsage, "自动开卡:"+orderNo)
	if err != nil {
		return 0, "", "", fmt.Errorf("自动开卡失败: %w", err)
	}
	if openOrder.Status == "success" && openOrder.OrbitCardID > 0 {
		// Lock newly opened card for this redemption
		_ = s.db.WithContext(ctx).Model(&model.CardPoolItem{}).
			Where("orbit_card_id = ?", openOrder.OrbitCardID).
			Updates(map[string]any{"status": "in_use", "locked_by_order_no": orderNo}).Error
		return openOrder.OrbitCardID, openOrder.LocalOrderNo, "", nil
	}
	return 0, openOrder.LocalOrderNo, "", errors.New("新卡正在异步开通中，请 15 秒后重新点击提交（系统已记录开卡单，不会重复扣费）")
}

// OpenCardWithPersistence strictly follows Orbitcard's createCard persistence & replay contract.
func (s *RedeemService) OpenCardWithPersistence(ctx context.Context, productCode, amount string, maxUsage int, note string) (*model.CardOpenOrder, error) {
	if maxUsage < 1 {
		maxUsage = 3
	}
	reqBody, err := json.Marshal(orbitcard.CreateCardRequest{
		ProductCode: productCode,
		Amount:      amount,
		Quantity:    1,
	})
	if err != nil {
		return nil, err
	}

	localNo := crypto.GenerateOrderNo("CARD")
	idemKey := "card-" + localNo
	openOrder := model.CardOpenOrder{
		LocalOrderNo:      localNo,
		IdempotencyKey:    idemKey,
		RawBody:           string(reqBody),
		ProductCode:       productCode,
		Amount:            amount,
		MaxUsage:          maxUsage,
		Status:            "waiting_confirmation",
		RetryAfterSeconds: 5,
	}
	// Persist BEFORE calling createCard!
	if err := s.db.WithContext(ctx).Create(&openOrder).Error; err != nil {
		return nil, err
	}

	if err := s.ReplayOpenCardOrder(ctx, &openOrder, note); err != nil {
		return &openOrder, err
	}
	return &openOrder, nil
}

// ReplayOpenCardOrder safely replays an existing CardOpenOrder with its exact persisted IdempotencyKey & RawBody.
func (s *RedeemService) ReplayOpenCardOrder(ctx context.Context, openOrder *model.CardOpenOrder, note string) error {
	resp, err := s.orbit.CreateCardRaw(ctx, []byte(openOrder.RawBody), openOrder.IdempotencyKey)
	outcome, data := orbitcard.ClassifyCreateCard(resp, err)

	now := time.Now().UTC()
	updates := map[string]any{
		"attempts": openOrder.Attempts + 1,
	}
	if data != nil {
		if data.OrderNo != "" {
			updates["orbit_order_no"] = data.OrderNo
		}
		if data.RetryAfterSeconds > 0 {
			updates["retry_after_seconds"] = data.RetryAfterSeconds
		}
	}

	switch outcome {
	case orbitcard.CreateCardSuccess:
		updates["status"] = "success"
		updates["completed"] = true
		updates["orbit_card_id"] = data.CardID
		updates["next_poll_at"] = nil
		_ = s.db.WithContext(ctx).Model(openOrder).Updates(updates).Error
		openOrder.Status = "success"
		openOrder.Completed = true
		openOrder.OrbitCardID = data.CardID

		// Register opened card into local CardPool
		maxUsage := openOrder.MaxUsage
		if maxUsage < 1 {
			maxUsage = 3
		}
		poolItem := model.CardPoolItem{
			OrbitCardID:  data.CardID,
			ProductCode:  openOrder.ProductCode,
			Status:       "active",
			SingleUse:    maxUsage == 1,
			MaxUsage:     maxUsage,
			Note:         note,
			LastSyncedAt: &now,
		}
		_ = s.db.WithContext(ctx).Clauses(clause.OnConflict{DoNothing: true}).Create(&poolItem).Error
		return nil

	case orbitcard.CreateCardFinalFailure:
		updates["status"] = data.Status // failed or refunded
		updates["completed"] = true
		updates["next_poll_at"] = nil
		_ = s.db.WithContext(ctx).Model(openOrder).Updates(updates).Error
		openOrder.Status = data.Status
		openOrder.Completed = true
		return fmt.Errorf("上游开卡终态失败 (%s)", data.Status)

	case orbitcard.CreateCardWaitingConfirmation:
		waitSec := 5
		if data != nil && data.RetryAfterSeconds > waitSec {
			waitSec = data.RetryAfterSeconds
		}
		next := now.Add(time.Duration(waitSec) * time.Second)
		updates["status"] = "waiting_confirmation"
		updates["completed"] = false
		updates["next_poll_at"] = &next
		_ = s.db.WithContext(ctx).Model(openOrder).Updates(updates).Error
		openOrder.Status = "waiting_confirmation"
		return nil

	default:
		next := now.Add(nextBackoff(openOrder.Attempts + 1))
		updates["status"] = "reconcile_required"
		updates["completed"] = false
		updates["next_poll_at"] = &next
		if err != nil {
			updates["last_error"] = truncate(err.Error(), 240)
		} else if resp != nil && resp.Envelope != nil {
			updates["last_error"] = fmt.Sprintf("http=%d code=%d msg=%s", resp.HTTPStatus, resp.Envelope.Code, resp.Envelope.DisplayMessage())
		}
		_ = s.db.WithContext(ctx).Model(openOrder).Updates(updates).Error
		openOrder.Status = "reconcile_required"
		return nil
	}
}

func (s *RedeemService) ReconcilePendingOpenCards(ctx context.Context) int {
	if !s.orbit.IsConfigured() {
		return 0
	}
	now := time.Now().UTC()
	var orders []model.CardOpenOrder
	if err := s.db.WithContext(ctx).
		Where("completed = ? AND (next_poll_at IS NULL OR next_poll_at <= ?) AND attempts < ?", false, now, 40).
		Order("id ASC").Limit(10).Find(&orders).Error; err != nil {
		return 0
	}
	for i := range orders {
		_ = s.ReplayOpenCardOrder(ctx, &orders[i], "后台自动对账入池")
	}
	return len(orders)
}

func (s *RedeemService) ReconcileActiveRedemptions(ctx context.Context) int {
	orbitOK := s.orbit != nil && s.orbit.IsConfigured()
	zovoOK := s.zovo != nil && s.zovo.IsConfigured()
	if !orbitOK && !zovoOK {
		return 0
	}
	now := time.Now().UTC()
	var orders []model.RedemptionOrder
	if err := s.db.WithContext(ctx).
		Where("status IN ? AND active_until > ? AND (next_poll_at IS NULL OR next_poll_at <= ?)",
			[]string{"processing", "awaiting_captcha", "reconciling"}, now, now).
		Order("id ASC").Limit(15).Find(&orders).Error; err != nil {
		return 0
	}
	for _, o := range orders {
		_, _ = s.PollRedemption(ctx, o.ClientOrderNo)
	}
	return len(orders)
}

func (s *RedeemService) finalizeSucceeded(ctx context.Context, order *model.RedemptionOrder) {
	now := time.Now().UTC()
	_ = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		if err := tx.Model(&model.RedemptionOrder{}).Where("id = ?", order.ID).Updates(map[string]any{
			"status":       "succeeded",
			"completed_at": &now,
			"next_poll_at": nil,
		}).Error; err != nil {
			return err
		}
		if err := tx.Model(&model.CDKCode{}).Where("id = ?", order.CDKCodeID).Updates(map[string]any{
			"status": "used",
		}).Error; err != nil {
			return err
		}
		if order.OrbitCardID > 0 {
			prov := order.UpstreamProvider
			if prov == "" {
				prov = "orbitcard"
			}
			var card model.CardPoolItem
			if err := tx.Where("upstream_provider = ? AND orbit_card_id = ?", prov, order.OrbitCardID).First(&card).Error; err == nil {
				newUsage := card.UsageCount + 1
				maxUse := card.MaxUsage
				if maxUse < 1 {
					if card.SingleUse {
						maxUse = 1
					} else {
						maxUse = 3
					}
				}
				nextStatus := "active"
				if newUsage >= maxUse {
					nextStatus = "consumed"
				}
				_ = tx.Model(&card).Updates(map[string]any{
					"usage_count":        newUsage,
					"status":             nextStatus,
					"locked_by_order_no": "",
				}).Error
			}
		}
		return nil
	})
}

func (s *RedeemService) finalizeFailed(ctx context.Context, order *model.RedemptionOrder, code, msg string, releaseCDK bool) {
	now := time.Now().UTC()
	if s.notifyMgr != nil {
		s.notifyMgr.AlertRedeemFailedAsync(order.ClientOrderNo, order.ProductTitle, order.UpstreamProvider, code, msg)
	}
	_ = s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
		_ = tx.Model(&model.RedemptionOrder{}).Where("id = ?", order.ID).Updates(map[string]any{
			"status":        "failed",
			"error_code":    code,
			"error_message": truncate(msg, 240),
			"completed_at":  &now,
			"next_poll_at":  nil,
		}).Error
		if releaseCDK {
			_ = tx.Model(&model.CDKCode{}).
				Where("id = ? AND status = ?", order.CDKCodeID, "redeeming").
				Updates(map[string]any{"status": "available"}).Error
		}
		if order.OrbitCardID > 0 {
			prov := order.UpstreamProvider
			if prov == "" {
				prov = "orbitcard"
			}
			_ = tx.Model(&model.CardPoolItem{}).
				Where("upstream_provider = ? AND orbit_card_id = ? AND locked_by_order_no = ?", prov, order.OrbitCardID, order.ClientOrderNo).
				Updates(map[string]any{"status": "active", "locked_by_order_no": ""}).Error
		}
		return nil
	})
}

func (s *RedeemService) rejectAndReleaseCDK(ctx context.Context, order *model.RedemptionOrder, cardID int64, code, msg string) {
	_ = s.db.WithContext(ctx).Model(&model.RedemptionOrder{}).Where("id = ?", order.ID).Update("submission_outcome", "rejected").Error
	if cardID > 0 {
		order.OrbitCardID = cardID
	}
	s.finalizeFailed(ctx, order, code, msg, true)
}

func validateAndExtractSession(serviceCode string, raw json.RawMessage) (string, error) {
	if serviceCode == "grok" {
		// Grok accepts either a JSON string (raw SSO) or a credential JSON object
		var s string
		if err := json.Unmarshal(raw, &s); err == nil {
			if strings.TrimSpace(s) == "" {
				return "", ErrSessionInvalid
			}
			return "", nil
		}
		var obj map[string]any
		if err := json.Unmarshal(raw, &obj); err != nil || len(obj) == 0 {
			return "", ErrSessionInvalid
		}
		return "", nil
	}

	// ChatGPT must be a JSON object containing accessToken (and usually user.email)
	var obj struct {
		AccessToken string `json:"accessToken"`
		User        struct {
			Email string `json:"email"`
		} `json:"user"`
	}
	if err := json.Unmarshal(raw, &obj); err != nil {
		return "", ErrSessionInvalid
	}
	if strings.TrimSpace(obj.AccessToken) == "" {
		return "", errors.New("Session JSON 缺少 accessToken，请从 chatgpt.com/api/auth/session 完整复制")
	}
	return strings.TrimSpace(obj.User.Email), nil
}

func nextBackoff(attempt int) time.Duration {
	steps := []int{2, 5, 10, 20, 30}
	idx := attempt - 1
	if idx < 0 {
		idx = 0
	}
	if idx >= len(steps) {
		idx = len(steps) - 1
	}
	jitterMs := rand.Intn(500)
	return time.Duration(steps[idx])*time.Second + time.Duration(jitterMs)*time.Millisecond
}

func mapFriendlyErrorMessage(code, fallback string) string {
	switch code {
	case "40027", "59004":
		return "Session 已失效或不完整，请重新登录 ChatGPT 并复制最新完整 Session JSON 后重试（卡密已释放）"
	case "59005":
		return "所选支付卡暂不可用，请重试或联系客服（卡密已释放）"
	case "59016":
		return "当前订阅并发已满，请稍候 10 秒后重试（卡密已释放）"
	case "30002":
		return "平台服务费余额不足，请联系客服处理（卡密已释放）"
	case "59001":
		return "订阅服务暂未开启，请联系客服（卡密已释放）"
	default:
		return fallback
	}
}

func truncate(s string, max int) string {
	if len(s) <= max {
		return s
	}
	return s[:max]
}
