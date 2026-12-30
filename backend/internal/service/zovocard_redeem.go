package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"strings"
	"time"

	"github.com/shopspring/decimal"
	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"orbit-shop/backend/internal/model"
	"orbit-shop/backend/internal/zovocard"
)

func normalizeZovoProduct(serviceCode string) string {
	s := strings.ToLower(strings.TrimSpace(serviceCode))
	switch s {
	case "", "chatgpt", "gpt":
		return "gpt"
	case "claude", "grok", "x", "devin", "gemini", "nous", "opencode":
		return s
	default:
		return s
	}
}

func defaultZovoRegionCurrency(zovoProduct, region, currency string) (string, string) {
	r := strings.ToUpper(strings.TrimSpace(region))
	if r == "AUTO" {
		r = ""
	}
	c := strings.ToUpper(strings.TrimSpace(currency))
	if c == "AUTO" {
		c = ""
	}
	switch zovoProduct {
	case "gpt":
		if r == "" {
			r = "PH"
		}
		if c == "" {
			switch r {
			case "US":
				c = "USD"
			case "JP":
				c = "JPY"
			case "CL":
				c = "CLP"
			case "EG":
				c = "EGP"
			default:
				c = "PHP"
			}
		}
	case "x":
		if r == "" {
			r = "US"
		}
		if c == "" {
			switch r {
			case "JP":
				c = "JPY"
			case "PH":
				c = "PHP"
			case "NG":
				c = "NGN"
			case "TR":
				c = "TRY"
			case "EG":
				c = "EGP"
			default:
				c = "USD"
			}
		}
	default:
		if r == "" {
			r = "US"
		}
		if c == "" {
			c = "USD"
		}
	}
	return r, c
}

// extractZovoCredential accepts either a JSON string or a JSON object/array and returns the raw credential string + best-effort email.
func extractZovoCredential(zovoProduct string, raw json.RawMessage) (string, string, error) {
	trimmed := strings.TrimSpace(string(raw))
	if trimmed == "" || trimmed == "null" || trimmed == `""` {
		return "", "", ErrSessionInvalid
	}

	var credStr string
	// If frontend sent a JSON string literal, unmarshal it to raw text
	if strings.HasPrefix(trimmed, `"`) {
		if err := json.Unmarshal(raw, &credStr); err != nil {
			return "", "", ErrSessionInvalid
		}
		credStr = strings.TrimSpace(credStr)
		if credStr == "" {
			return "", "", ErrSessionInvalid
		}
	} else {
		// JSON object/array (e.g. ChatGPT session JSON or Google cookie array)
		credStr = trimmed
	}

	// Best-effort email extraction & basic format checks
	email := ""
	if zovoProduct == "gpt" {
		var obj struct {
			AccessToken string `json:"accessToken"`
			User        struct {
				Email string `json:"email"`
			} `json:"user"`
		}
		if err := json.Unmarshal([]byte(credStr), &obj); err != nil || strings.TrimSpace(obj.AccessToken) == "" {
			return "", "", errors.New("请粘贴完整的 ChatGPT Session JSON（需包含 accessToken 与 statsigContext）")
		}
		email = strings.TrimSpace(obj.User.Email)
	} else {
		// Check email----password pattern or JSON {"email":"..."}
		if strings.Contains(credStr, "----") {
			parts := strings.SplitN(credStr, "----", 2)
			if strings.Contains(parts[0], "@") {
				email = strings.TrimSpace(parts[0])
			}
		} else if strings.HasPrefix(credStr, "{") {
			var obj struct {
				Email string `json:"email"`
			}
			if json.Unmarshal([]byte(credStr), &obj) == nil && strings.Contains(obj.Email, "@") {
				email = strings.TrimSpace(obj.Email)
			}
		}
	}

	return credStr, email, nil
}

func (s *RedeemService) submitZovoRedemption(ctx context.Context, product *model.Product, order *model.RedemptionOrder, rawSession json.RawMessage) (*RedeemStatusDTO, error) {
	return s.submitZovoRedemptionWithFailover(ctx, product, nil, order, rawSession)
}

func (s *RedeemService) submitZovoRedemptionWithFailover(ctx context.Context, product *model.Product, fallbackOrbit *model.Product, order *model.RedemptionOrder, rawSession json.RawMessage) (*RedeemStatusDTO, error) {
	if s.zovo == nil || !s.zovo.IsConfigured() {
		s.rejectAndReleaseCDK(ctx, order, 0, "ZOVO_NOT_CONFIGURED", "ZovoCard 通道尚未启用或未配置密钥，请联系管理员")
		return nil, errors.New("ZovoCard 通道尚未启用或未配置密钥，请联系管理员")
	}

	zovoProd := normalizeZovoProduct(product.ServiceCode)
	// Normalize GPT plan keys uniformly for ZovoCard (e.g. gpt-plus -> plus_auto, gpt-credits-500 -> credit500, gpt-pro-5x -> pro_5x).
	if zovoProd == "gpt" {
		if mapped := toZovoGPTPlan(product.PlanType); mapped != "" && mapped != product.PlanType {
			cloned := *product
			cloned.PlanType = mapped
			product = &cloned
		}
	}
	credStr, extractedEmail, err := extractZovoCredential(zovoProd, rawSession)
	if err != nil {
		s.rejectAndReleaseCDK(ctx, order, 0, "INVALID_CREDENTIAL", err.Error())
		return nil, err
	}
	if extractedEmail != "" && order.TargetEmail == "" {
		order.TargetEmail = extractedEmail
		_ = s.db.WithContext(ctx).Model(order).Update("target_email", extractedEmail).Error
	}

	payCountry, payCurrency := defaultZovoRegionCurrency(zovoProd, product.PaymentRegion, product.PaymentCurrency)
	if zovoProd == "gpt" && (strings.TrimSpace(product.PaymentRegion) == "" || strings.EqualFold(strings.TrimSpace(product.PaymentRegion), "AUTO") || isCreditPlan(product.PlanType)) {
		if lowCC, lowCur, lowUSD := s.resolveLiveLowestRegionForZovoGPT(ctx, product.PlanType); lowCC != "" || lowUSD > 0 {
			if strings.TrimSpace(product.PaymentRegion) == "" || strings.EqualFold(strings.TrimSpace(product.PaymentRegion), "AUTO") {
				if lowCC != "" {
					payCountry = lowCC
				}
				if lowCur != "" {
					payCurrency = lowCur
				}
			}
			if lowUSD > 0 {
				cloned := *product
				cloned.PaymentRegion = payCountry
				cloned.PaymentCurrency = payCurrency
				reqBal := math.Max(parseFloatDefault(cloned.RequiredCardBalance, 0), lowUSD+0.5)
				cloned.RequiredCardBalance = fmt.Sprintf("%.2f", reqBal)
				product = &cloned
			}
		}
	} else if zovoProd == "gemini" && (strings.TrimSpace(product.PaymentRegion) == "" || strings.EqualFold(strings.TrimSpace(product.PaymentRegion), "AUTO")) {
		if lowCC, _, lowUSD := s.resolveLiveLowestRegionForZovoGemini(ctx, product.PlanType); lowCC != "" {
			payCountry = lowCC
			payCurrency = "USD" // ZovoCard Gemini orders always settle funding in USD while billing locally in payCountry
			cloned := *product
			cloned.PaymentRegion = payCountry
			cloned.PaymentCurrency = payCurrency
			if lowUSD > 0 {
				// Use live lowest region USD + $0.80 FX safety margin
				cloned.RequiredCardBalance = fmt.Sprintf("%.2f", lowUSD+0.8)
			}
			product = &cloned
		}
	}
	cred := zovocard.DirectCredential{
		Mode:    "session",
		Session: credStr,
	}

	// Step A: Preflight for gpt & x (produces one-time preflight_token and catches invalid/blocked accounts before touching a card!)
	var preflightToken string
	var pricingVersion int
	if zovoProd == "gpt" || zovoProd == "x" {
		pf, pfErr := s.zovo.Preflight(ctx, zovocard.PreflightRequest{
			Product:         zovoProd,
			Plan:            product.PlanType,
			Credential:      cred,
			PaymentCountry:  payCountry,
			PaymentCurrency: payCurrency,
		})
		if pfErr != nil {
			msg := mapZovoErrorMessage(pfErr)
			s.rejectAndReleaseCDK(ctx, order, 0, extractZovoErrCode(pfErr), msg)
			_ = s.db.WithContext(ctx).First(order, order.ID).Error
			return &RedeemStatusDTO{Order: order}, nil
		}
		if pf != nil {
			if strings.TrimSpace(pf.Email) != "" {
				order.TargetEmail = strings.TrimSpace(pf.Email)
				_ = s.db.WithContext(ctx).Model(order).Update("target_email", order.TargetEmail).Error
			}
			if strings.TrimSpace(pf.BlockingReason) != "" {
				msg := fmt.Sprintf("账号预检未通过：%s（卡密已释放）", pf.BlockingReason)
				s.rejectAndReleaseCDK(ctx, order, 0, "PREFLIGHT_BLOCKED", msg)
				_ = s.db.WithContext(ctx).First(order, order.ID).Error
				return &RedeemStatusDTO{Order: order}, nil
			}
			if strings.TrimSpace(pf.QuoteError) != "" {
				msg := fmt.Sprintf("获取实时报价失败：%s（卡密已释放）", pf.QuoteError)
				s.rejectAndReleaseCDK(ctx, order, 0, "QUOTE_ERROR", msg)
				_ = s.db.WithContext(ctx).First(order, order.ID).Error
				return &RedeemStatusDTO{Order: order}, nil
			}
			preflightToken = pf.PreflightToken
			pricingVersion = pf.PricingVersion
		}
	}

	// Step B: Allocate a ZovoCard card (sticky renewal / pool / auto-recharge / auto-open)
	cardID, rechargedAmt, cardErr := s.allocateZovoCard(ctx, product, order.ClientOrderNo, order.TargetEmail)
	if cardErr != nil {
		if fallbackOrbit != nil && fallbackOrbit.UpstreamProvider == "orbitcard" {
			order.UpstreamProvider = "orbitcard"
			order.ServiceCode = fallbackOrbit.ServiceCode
			order.PlanType = fallbackOrbit.PlanType
			order.PaymentRegion = fallbackOrbit.PaymentRegion
			_ = s.db.WithContext(ctx).Model(order).Updates(map[string]any{
				"upstream_provider": order.UpstreamProvider,
				"service_code":      order.ServiceCode,
				"plan_type":         order.PlanType,
				"payment_region":    order.PaymentRegion,
			}).Error
			return s.submitOrbitAfterAllocation(ctx, fallbackOrbit, order, rawSession)
		}
		s.rejectAndReleaseCDK(ctx, order, 0, "CARD_ALLOCATION_FAILED", cardErr.Error())
		return nil, cardErr
	}

	_ = s.db.WithContext(ctx).Model(order).Updates(map[string]any{
		"orbit_card_id":         cardID,
		"card_recharged_amount": rechargedAmt,
		"payment_region":        payCountry,
		"payment_currency":      payCurrency,
		"status":                "processing",
	}).Error
	order.OrbitCardID = cardID
	order.CardRechargedAmount = rechargedAmt

	// Step C: Submit direct order to ZovoCard (HTTP 202 accepted -> queued)
	createReq := zovocard.CreateDirectOrderRequest{
		CardID:           cardID,
		Product:          zovoProd,
		Plan:             product.PlanType,
		PaymentCountry:   payCountry,
		PaymentCurrency:  payCurrency,
		Credential:       cred,
		PreflightToken:   preflightToken,
		ClientRequestID:  order.ClientOrderNo,
		PricingVersion:   pricingVersion,
		NoAutoCardSwitch: product.NoAutoCardSwitch,
	}

	summary, subErr := s.zovo.CreateDirectOrder(ctx, createReq, order.IdempotencyKey)
	if subErr == nil && summary != nil {
		nextPoll := time.Now().UTC().Add(3 * time.Second)
		updates := map[string]any{
			"zovo_order_id":      summary.ID,
			"orbit_task_no":      fmt.Sprintf("ZOVO-%d", summary.ID),
			"upstream_status":    summary.Status,
			"task_status":        summary.Status,
			"stage":              summary.Stage,
			"fee_status":         summary.ServiceFeeStatus,
			"submission_outcome": "accepted",
			"status":             "processing",
			"next_poll_at":       &nextPoll,
		}
		if summary.ServiceFeeMinor > 0 {
			updates["service_fee"] = fmt.Sprintf("%.2f", float64(summary.ServiceFeeMinor)/100.0)
		}
		if summary.Currency != "" {
			updates["payment_currency"] = summary.Currency
		}
		_ = s.db.WithContext(ctx).Model(order).Updates(updates).Error
		_ = s.db.WithContext(ctx).First(order, order.ID).Error

		s.applyZovoOrderSummary(ctx, order, summary)
		_ = s.db.WithContext(ctx).First(order, order.ID).Error
		return &RedeemStatusDTO{Order: order, RetryIn: 3}, nil
	}

	// Handle rejection vs unknown timeout safely
	var apiErr *zovocard.APIError
	if errors.As(subErr, &apiErr) && apiErr.HTTPStatus >= 400 && apiErr.HTTPStatus < 500 && apiErr.HTTPStatus != 409 && apiErr.HTTPStatus != 429 {
		s.rejectAndReleaseCDK(ctx, order, cardID, apiErr.ErrorCode, mapZovoErrorMessage(subErr))
		_ = s.db.WithContext(ctx).First(order, order.ID).Error
		return &RedeemStatusDTO{Order: order}, nil
	}

	// Network timeout / 409 / 429 / 5xx -> keep CDK locked and let worker reconcile
	nextPoll := time.Now().UTC().Add(5 * time.Second)
	_ = s.db.WithContext(ctx).Model(order).Updates(map[string]any{
		"status":             "reconciling",
		"submission_outcome": "unknown",
		"error_code":         extractZovoErrCode(subErr),
		"error_message":      "ZovoCard 响应待确认，系统正在自动核对订单状态，请勿重复提交",
		"next_poll_at":       &nextPoll,
	}).Error
	_ = s.db.WithContext(ctx).First(order, order.ID).Error
	return &RedeemStatusDTO{Order: order, RetryIn: 5}, nil
}

func (s *RedeemService) ensureZovoCardReady(ctx context.Context, cardID int64, product *model.Product, orderNo string) (string, error) {
	reqBalStr := strings.TrimSpace(product.RequiredCardBalance)
	if reqBalStr == "" {
		reqBalStr = strings.TrimSpace(product.InitialCardAmount)
	}
	if reqBalStr == "" {
		return "", nil
	}
	requiredBal, err := decimal.NewFromString(reqBalStr)
	if err != nil || requiredBal.LessThanOrEqual(decimal.Zero) {
		return "", nil
	}

	detail, err := s.zovo.GetCardDetail(ctx, cardID)
	if err != nil {
		return "", fmt.Errorf("查询 ZovoCard 卡片 #%d 实时余额失败: %w", cardID, err)
	}

	status := strings.ToUpper(strings.TrimSpace(detail.Status))
	switch status {
	case "FROZEN", "CANCELLED":
		s.unlockPoolCardByProvider(ctx, "zovocard", cardID, orderNo, "frozen")
		return "", fmt.Errorf("%w: ZovoCard #%d 当前状态为 %s", errCardUnusable, cardID, status)
	case "DELETED", "CLOSED":
		s.unlockPoolCardByProvider(ctx, "zovocard", cardID, orderNo, "deleted")
		return "", fmt.Errorf("%w: ZovoCard #%d 当前状态为 %s", errCardUnusable, cardID, status)
	}

	currentBal := decimal.NewFromFloat(detail.AvailableAmount)
	if currentBal.GreaterThanOrEqual(requiredBal) {
		return "", nil
	}
	if !product.AutoRechargeCard {
		s.unlockPoolCardByProvider(ctx, "zovocard", cardID, orderNo, "active")
		return "", fmt.Errorf("%w: ZovoCard #%d 余额不足（当前 $%s，需 $%s）且未开启自动补差", errCardLowBalance, cardID, currentBal.StringFixed(2), requiredBal.StringFixed(2))
	}

	deficit := requiredBal.Sub(currentBal)
	rechargeAmt := deficit
	if minStr := strings.TrimSpace(product.MinRechargeAmount); minStr != "" {
		if minRec, mErr := decimal.NewFromString(minStr); mErr == nil && minRec.GreaterThan(rechargeAmt) {
			rechargeAmt = minRec
		}
	}
	// Respect ZovoCard card-level min_recharge lower bound
	if detail.MinRecharge > 0 {
		cardMin := decimal.NewFromFloat(detail.MinRecharge)
		if cardMin.GreaterThan(rechargeAmt) {
			rechargeAmt = cardMin
		}
	}
	rechargeAmt = rechargeAmt.RoundUp(2)
	rechargeFloat, _ := rechargeAmt.Float64()
	rechargeFloat = math.Round(rechargeFloat*100) / 100

	idemKey := fmt.Sprintf("zovo-topup-%s-%d", orderNo, cardID)
	if _, err := s.zovo.RechargeCard(ctx, cardID, rechargeFloat, idemKey); err != nil {
		s.unlockPoolCardByProvider(ctx, "zovocard", cardID, orderNo, "active")
		return "", fmt.Errorf("ZovoCard #%d 余额不足（当前 $%s，需 $%s），自动补充 $%.2f 失败：%w",
			cardID, currentBal.StringFixed(2), requiredBal.StringFixed(2), rechargeFloat, err)
	}
	return fmt.Sprintf("%.2f", rechargeFloat), nil
}

func (s *RedeemService) allocateZovoCard(ctx context.Context, product *model.Product, orderNo, targetEmail string) (int64, string, error) {
	maxUsage := effectiveCardMaxUsage(product)

	if product.CardMode != "create_only" {
		tried := make([]int64, 0, 6)
		var lastSkippableErr error

		// 1a. Sticky renewal card for same targetEmail on ZovoCard
		if product.ReuseAccountCard && strings.TrimSpace(targetEmail) != "" {
			var prevOrder model.RedemptionOrder
			if err := s.db.WithContext(ctx).
				Where("upstream_provider = ? AND LOWER(target_email) = LOWER(?) AND status = ? AND orbit_card_id > 0",
					"zovocard", strings.TrimSpace(targetEmail), "succeeded").
				Order("id DESC").First(&prevOrder).Error; err == nil && prevOrder.OrbitCardID > 0 {
				if s.lockSpecificPoolCardByProvider(ctx, "zovocard", prevOrder.OrbitCardID, product, orderNo) {
					tried = append(tried, prevOrder.OrbitCardID)
					rechargedAmt, readyErr := s.ensureZovoCardReady(ctx, prevOrder.OrbitCardID, product, orderNo)
					if readyErr == nil {
						return prevOrder.OrbitCardID, rechargedAmt, nil
					}
					if errors.Is(readyErr, errCardUnusable) || errors.Is(readyErr, errCardLowBalance) {
						lastSkippableErr = readyErr
					} else {
						s.unlockPoolCardByProvider(ctx, "zovocard", prevOrder.OrbitCardID, orderNo, "active")
						return 0, "", readyErr
					}
				}
			}
		}

		// 1b. General ZovoCard pool loop
		for attempt := 0; attempt < 5; attempt++ {
			var card model.CardPoolItem
			err := s.db.WithContext(ctx).Transaction(func(tx *gorm.DB) error {
				q := tx.Where("upstream_provider = ? AND status = ? AND usage_count < max_usage", "zovocard", "active")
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

			rechargedAmt, readyErr := s.ensureZovoCardReady(ctx, card.OrbitCardID, product, orderNo)
			if readyErr == nil {
				return card.OrbitCardID, rechargedAmt, nil
			}
			if errors.Is(readyErr, errCardUnusable) || errors.Is(readyErr, errCardLowBalance) {
				lastSkippableErr = readyErr
				continue
			}
			s.unlockPoolCardByProvider(ctx, "zovocard", card.OrbitCardID, orderNo, "active")
			return 0, "", readyErr
		}

		if product.CardMode == "pool_only" {
			if lastSkippableErr != nil {
				return 0, "", lastSkippableErr
			}
			return 0, "", ErrNoAvailableCard
		}
	}

	// 2. Fallback or create_only: open a fresh ZovoCard synchronously with idempotency
	if product.OrbitProductCode == "" || product.InitialCardAmount == "" {
		return 0, "", ErrNoAvailableCard
	}
	initDec, err := decimal.NewFromString(product.InitialCardAmount)
	if err != nil || initDec.LessThanOrEqual(decimal.Zero) {
		return 0, "", errors.New("商品自动开卡首充金额配置无效")
	}
	initFloat, _ := initDec.Float64()
	firstName, lastName := s.zovo.Config().EffectiveCardholder()

	opened, err := s.zovo.OpenCard(ctx, zovocard.OpenCardRequest{
		ProductCode: product.OrbitProductCode,
		FirstName:   firstName,
		LastName:    lastName,
		InitAmount:  initFloat,
	}, "zovo-open-"+orderNo)
	if err != nil {
		return 0, "", fmt.Errorf("ZovoCard 自动开卡失败: %w", err)
	}

	now := time.Now().UTC()
	poolItem := model.CardPoolItem{
		UpstreamProvider: "zovocard",
		OrbitCardID:      opened.ID,
		ProductCode:      opened.ProductCode,
		MaskedCardNo:     maskCardNumber(opened.CardNumber),
		Status:           "in_use",
		SingleUse:        maxUsage == 1,
		MaxUsage:         maxUsage,
		LockedByOrderNo:  orderNo,
		Note:             "ZovoCard自动开卡:" + orderNo,
		LastSyncedAt:     &now,
	}
	_ = s.db.WithContext(ctx).Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "upstream_provider"}, {Name: "orbit_card_id"}},
		DoUpdates: clause.AssignmentColumns([]string{"status", "locked_by_order_no", "max_usage", "single_use", "masked_card_no", "last_synced_at"}),
	}).Create(&poolItem).Error

	return opened.ID, "", nil
}

func (s *RedeemService) pollZovoRedemption(ctx context.Context, order *model.RedemptionOrder) (*RedeemStatusDTO, error) {
	if s.zovo == nil || !s.zovo.IsConfigured() || order.ZovoOrderID <= 0 {
		return &RedeemStatusDTO{Order: order, RetryIn: 5}, nil
	}

	detail, err := s.zovo.GetDirectOrder(ctx, order.ZovoOrderID)
	if err != nil {
		nextPoll := time.Now().UTC().Add(5 * time.Second)
		_ = s.db.WithContext(ctx).Model(order).Update("next_poll_at", &nextPoll).Error
		return &RedeemStatusDTO{Order: order, RetryIn: 5}, nil
	}

	s.applyZovoOrderSummary(ctx, order, &detail.Order)
	_ = s.db.WithContext(ctx).First(order, order.ID).Error

	retryIn := 4
	if order.Status == "succeeded" || order.Status == "failed" {
		retryIn = 0
	}
	return &RedeemStatusDTO{Order: order, RetryIn: retryIn}, nil
}

func (s *RedeemService) applyZovoOrderSummary(ctx context.Context, order *model.RedemptionOrder, sum *zovocard.DirectOrderSummary) {
	if sum == nil {
		return
	}
	updates := map[string]any{
		"upstream_status": sum.Status,
		"task_status":     sum.Status,
		"stage":           sum.Stage,
		"fee_status":      sum.ServiceFeeStatus,
		"poll_attempts":   order.PollAttempts + 1,
	}
	if sum.ServiceFeeMinor > 0 {
		updates["service_fee"] = fmt.Sprintf("%.2f", float64(sum.ServiceFeeMinor)/100.0)
	}
	if sum.AccountEmail != "" && !strings.Contains(sum.AccountEmail, "***") {
		updates["target_email"] = sum.AccountEmail
	}
	if sum.FinalAmountMinor > 0 {
		updates["payment_amount"] = formatMinorAmount(sum.FinalAmountMinor, sum.Currency)
	} else if sum.QuotedAmountMinor > 0 {
		updates["payment_amount"] = formatMinorAmount(sum.QuotedAmountMinor, sum.Currency)
	}
	if sum.Currency != "" {
		updates["payment_currency"] = sum.Currency
	}
	if sum.RenewalStatus == "success" {
		t := true
		updates["subscription_cancelled"] = &t
	}
	if sum.CardID > 0 {
		updates["orbit_card_id"] = sum.CardID
	}

	st := strings.ToLower(strings.TrimSpace(sum.Status))
	stage := strings.ToLower(strings.TrimSpace(sum.Stage))

	switch st {
	case "completed", "succeeded":
		t := true
		updates["subscription_succeeded"] = &t
		updates["captcha_kind"] = ""
		updates["captcha_expires_at"] = nil
		_ = s.db.WithContext(ctx).Model(order).Updates(updates).Error
		s.finalizeSucceeded(ctx, order)
		return

	case "declined", "failed_precharge", "failed", "cancelled", "canceled":
		f := false
		updates["subscription_succeeded"] = &f
		updates["captcha_kind"] = ""
		updates["captcha_expires_at"] = nil
		_ = s.db.WithContext(ctx).Model(order).Updates(updates).Error
		errCode := sum.ErrorCode
		if errCode == "" {
			errCode = strings.ToUpper(st)
		}
		errMsg := firstNonEmpty(sum.UserMessage, sum.FailureReason, sum.Message, "订阅未能完成，已自动释放卡密供您重试")
		s.finalizeFailed(ctx, order, errCode, errMsg, true)
		return
	}

	// Non-terminal states
	if stage == "native_captcha" || sum.CaptchaKind == "stripe_3ds" {
		updates["status"] = "awaiting_captcha"
		updates["captcha_kind"] = "stripe_3ds"
		if sum.CaptchaExpiresAt != nil && *sum.CaptchaExpiresAt != "" {
			if parsed, err := time.Parse(time.RFC3339, *sum.CaptchaExpiresAt); err == nil {
				updates["captcha_expires_at"] = &parsed
			}
		}
		nextPoll := time.Now().UTC().Add(4 * time.Second)
		updates["next_poll_at"] = &nextPoll
	} else {
		updates["status"] = "processing"
		updates["captcha_kind"] = ""
		nextPoll := time.Now().UTC().Add(nextBackoff(order.PollAttempts + 1))
		updates["next_poll_at"] = &nextPoll
	}

	_ = s.db.WithContext(ctx).Model(order).Updates(updates).Error
}

// GetZovoCaptchaParams fetches short-lived Stripe 3DS handshake parameters on behalf of the customer.
func (s *RedeemService) GetZovoCaptchaParams(ctx context.Context, clientOrderNo string) (*zovocard.NativeCaptchaParams, error) {
	var order model.RedemptionOrder
	if err := s.db.WithContext(ctx).Where("client_order_no = ?", strings.TrimSpace(clientOrderNo)).First(&order).Error; err != nil {
		return nil, errors.New("未找到该兑换订单")
	}
	if order.UpstreamProvider != "zovocard" || order.ZovoOrderID <= 0 {
		return nil, errors.New("该订单不支持 ZovoCard 自助验证")
	}
	if order.Status != "awaiting_captcha" && order.Stage != "native_captcha" {
		return nil, errors.New("当前订单不在等待人机验证状态")
	}
	if s.zovo == nil || !s.zovo.IsConfigured() {
		return nil, zovocard.ErrNotConfigured
	}
	return s.zovo.GetNativeCaptchaParams(ctx, order.ZovoOrderID)
}

// CompleteZovoCaptcha notifies ZovoCard that the customer completed Stripe 3DS verification in their browser.
func (s *RedeemService) CompleteZovoCaptcha(ctx context.Context, clientOrderNo string) (*zovocard.NativeCaptchaCompleteResponse, error) {
	var order model.RedemptionOrder
	if err := s.db.WithContext(ctx).Where("client_order_no = ?", strings.TrimSpace(clientOrderNo)).First(&order).Error; err != nil {
		return nil, errors.New("未找到该兑换订单")
	}
	if order.UpstreamProvider != "zovocard" || order.ZovoOrderID <= 0 {
		return nil, errors.New("该订单不支持 ZovoCard 自助验证")
	}
	if s.zovo == nil || !s.zovo.IsConfigured() {
		return nil, zovocard.ErrNotConfigured
	}
	res, err := s.zovo.CompleteNativeCaptcha(ctx, order.ZovoOrderID)
	if err != nil {
		return nil, err
	}
	if res.Granted {
		nextPoll := time.Now().UTC().Add(3 * time.Second)
		_ = s.db.WithContext(ctx).Model(&order).Updates(map[string]any{
			"status":       "processing",
			"stage":        res.Stage,
			"captcha_kind": "",
			"next_poll_at": &nextPoll,
		}).Error
	} else if res.Exhausted || res.Expired {
		s.finalizeFailed(ctx, &order, "CAPTCHA_FAILED", "人机验证超时或次数用尽，已自动释放卡密供您重试", true)
	}
	return res, nil
}

// HandleZovoWebhook verifies X-Signature (supporting comma-separated dual secrets for key-level + general webhook),
// deduplicates the event, records audit/3DS alerts, and reconciles direct orders.
func (s *RedeemService) HandleZovoWebhook(ctx context.Context, rawBody []byte, signature string) error {
	if s.zovo == nil {
		return zovocard.ErrNotConfigured
	}
	cfg := s.zovo.Config()
	secretRaw := strings.TrimSpace(cfg.EffectiveWebhookSecret())
	if secretRaw == "" {
		return errors.New("ZovoCard Webhook Secret 未配置")
	}
	sigValid := false
	for _, sec := range strings.Split(secretRaw, ",") {
		if zovocard.VerifyWebhookSignature(strings.TrimSpace(sec), rawBody, signature) {
			sigValid = true
			break
		}
	}
	if !sigValid {
		return errors.New("Webhook 签名校验失败")
	}

	var payload map[string]any
	if err := json.Unmarshal(rawBody, &payload); err != nil {
		return fmt.Errorf("解析 Webhook JSON 失败: %w", err)
	}

	eventName := firstNonEmpty(strVal(payload["type"]), strVal(payload["event"]), "unknown")
	eventKey := buildZovoWebhookEventKey(eventName, payload)

	logRow := model.WebhookEventLog{
		Provider:     "zovocard",
		EventKey:     eventKey,
		EventType:    eventName,
		CardID:       int64Val(payload["card_id"]),
		MaskedCardNo: firstNonEmpty(strVal(payload["masked_card_no"]), maskCardNumber(strVal(payload["card_number"]))),
		MerchantName: firstNonEmpty(strVal(payload["merchant_name"]), strVal(payload["merchant"])),
		OTP:          strVal(payload["otp"]),
	}

	// Build concise human summary (NEVER store raw full card_number or credentials)
	switch {
	case strings.HasPrefix(eventName, "gpt_direct."):
		ordID := int64Val(payload["order_id"])
		cliReqID := strVal(payload["client_request_id"])
		st := strVal(payload["status"])
		stage := strVal(payload["stage"])
		logRow.Summary = fmt.Sprintf("直充订单 #%d (%s) -> %s / %s %s", ordID, cliReqID, st, stage, strVal(payload["message"]))
		// Reconcile matching local RedemptionOrder immediately
		var localOrder model.RedemptionOrder
		q := s.db.WithContext(ctx).Where("upstream_provider = ?", "zovocard")
		if ordID > 0 && cliReqID != "" {
			q = q.Where("zovo_order_id = ? OR client_order_no = ?", ordID, cliReqID)
		} else if ordID > 0 {
			q = q.Where("zovo_order_id = ?", ordID)
		} else if cliReqID != "" {
			q = q.Where("client_order_no = ?", cliReqID)
		}
		if err := q.First(&localOrder).Error; err == nil && localOrder.Status != "succeeded" && localOrder.Status != "failed" {
			var expiresPtr *string
			if exp := strVal(payload["captcha_expires_at"]); exp != "" {
				expiresPtr = &exp
			}
			sum := &zovocard.DirectOrderSummary{
				ID:                ordID,
				Status:            st,
				Stage:             stage,
				Message:           strVal(payload["message"]),
				AccountEmail:      strVal(payload["account_email"]),
				CardID:            int64Val(payload["card_id"]),
				ServiceFeeMinor:   int64Val(payload["service_fee_minor"]),
				ServiceFeeStatus:  strVal(payload["service_fee_status"]),
				FinalAmountMinor:  int64Val(payload["final_amount_minor"]),
				QuotedAmountMinor: int64Val(payload["quoted_amount_minor"]),
				Currency:          strVal(payload["currency"]),
				CaptchaKind:       strVal(payload["captcha_kind"]),
				CaptchaState:      strVal(payload["captcha_state"]),
				CaptchaExpiresAt:  expiresPtr,
			}
			s.applyZovoOrderSummary(ctx, &localOrder, sum)
		}

	case eventName == "card_3ds_otp":
		logRow.Amount = strVal(payload["transaction_amount"])
		logRow.Currency = strVal(payload["transaction_currency"])
		logRow.Summary = fmt.Sprintf("3DS 验证码 %s · 商户 %s · %s %s", logRow.OTP, logRow.MerchantName, logRow.Amount, logRow.Currency)

	case eventName == "card_transaction":
		logRow.Amount = firstNonEmpty(strVal(payload["settle_amount"]), strVal(payload["auth_amount"]))
		logRow.Currency = firstNonEmpty(strVal(payload["settle_currency"]), strVal(payload["auth_currency"]))
		logRow.Summary = fmt.Sprintf("%s / %s · %s · %s %s", strVal(payload["type"]), strVal(payload["status"]), logRow.MerchantName, logRow.Amount, logRow.Currency)

	case eventName == "balance_change":
		logRow.Amount = strVal(payload["amount"])
		logRow.Currency = firstNonEmpty(strVal(payload["currency"]), "USD")
		logRow.Summary = fmt.Sprintf("余额变动 %s %s (%s) · %s", logRow.Amount, logRow.Currency, strVal(payload["type"]), strVal(payload["remark"]))

	default:
		logRow.Amount = strVal(payload["amount"])
		logRow.Currency = strVal(payload["currency"])
		logRow.Summary = fmt.Sprintf("%s %s %s", eventName, strVal(payload["operation"]), strVal(payload["status"]))
	}

	logRow.Summary = truncate(strings.TrimSpace(logRow.Summary), 500)
	_ = s.db.WithContext(ctx).Clauses(clause.OnConflict{DoNothing: true}).Create(&logRow).Error
	return nil
}

func buildZovoWebhookEventKey(eventName string, p map[string]any) string {
	if eid := strVal(p["event_id"]); eid != "" {
		return truncate("eid:"+eid, 188)
	}
	switch eventName {
	case "card_transaction":
		return truncate(fmt.Sprintf("tx:%s:%s:%s", strVal(p["auth_id"]), strVal(p["type"]), strVal(p["status"])), 188)
	case "card_operation":
		return truncate(fmt.Sprintf("op:%s:%s:%s", strVal(p["operation"]), strVal(p["operation_id"]), strVal(p["status"])), 188)
	case "card_3ds_otp":
		mid := strVal(p["matrix_id"])
		if mid != "" && mid != "null" {
			return truncate("3ds:"+mid, 188)
		}
		return truncate(fmt.Sprintf("3ds:%s:%s:%d", strVal(p["masked_card_no"]), strVal(p["otp"]), time.Now().Unix()/60), 188)
	case "balance_change":
		if blid := int64Val(p["balance_log_id"]); blid > 0 {
			return fmt.Sprintf("bal:%d", blid)
		}
	}
	return fmt.Sprintf("evt:%s:%d", eventName, time.Now().UnixNano())
}

func maskCardNumber(pan string) string {
	s := strings.TrimSpace(pan)
	if len(s) < 10 || strings.Contains(s, "*") {
		return s
	}
	return s[:6] + "******" + s[len(s)-4:]
}

func formatMinorAmount(minor int64, currency string) string {
	switch strings.ToUpper(strings.TrimSpace(currency)) {
	case "JPY", "CLP", "KRW":
		return fmt.Sprintf("%d", minor)
	default:
		return fmt.Sprintf("%.2f", float64(minor)/100.0)
	}
}

func extractZovoErrCode(err error) string {
	var apiErr *zovocard.APIError
	if errors.As(err, &apiErr) && apiErr.ErrorCode != "" {
		return apiErr.ErrorCode
	}
	return "ZOVO_ERROR"
}

func mapZovoErrorMessage(err error) string {
	var apiErr *zovocard.APIError
	if errors.As(err, &apiErr) {
		switch apiErr.ErrorCode {
		case "insufficient_balance":
			return "上游平台可用余额不足，请联系客服处理（卡密已释放）"
		case "channel_unavailable":
			return "上游发卡渠道暂时维护中，请稍后重试（卡密已释放）"
		case "GPT_DIRECT_ACCESS_DENIED", "DIRECT_PRODUCT_DISABLED":
			return "该直充产品权限未开启，请联系管理员（卡密已释放）"
		case "RECHARGE_REQUIRED":
			return "上游账户尚未完成首笔入账充值，请联系管理员（卡密已释放）"
		case "GEMINI_CREDENTIAL_INVALID", "OPENCODE_SESSION_INVALID", "PRECHECK_REJECTED":
			return fmt.Sprintf("账号凭据校验未通过：%s（卡密已释放）", apiErr.Message)
		case "GPT_RENEW_TARGET_NOT_PRO", "GPT_RENEW_SUBSCRIPTION_EXPIRED":
			return fmt.Sprintf("该账号不符合当前续费档条件：%s（卡密已释放）", apiErr.Message)
		default:
			if apiErr.Message != "" {
				return apiErr.Message + "（卡密已释放）"
			}
		}
	}
	return err.Error()
}

func strVal(v any) string {
	if v == nil {
		return ""
	}
	s := strings.TrimSpace(fmt.Sprint(v))
	if s == "<nil>" {
		return ""
	}
	return s
}

func int64Val(v any) int64 {
	switch n := v.(type) {
	case float64:
		return int64(n)
	case int64:
		return n
	case int:
		return int64(n)
	case json.Number:
		i, _ := n.Int64()
		return i
	default:
		return 0
	}
}

func firstNonEmpty(vals ...string) string {
	for _, v := range vals {
		if strings.TrimSpace(v) != "" {
			return strings.TrimSpace(v)
		}
	}
	return ""
}

// PurgeSensitiveEphemeralData clears short-lived 3DS OTP codes (>10 min old) and expired admin sessions.
func (s *RedeemService) PurgeSensitiveEphemeralData(ctx context.Context) {
	cutoffOTP := time.Now().UTC().Add(-10 * time.Minute)
	_ = s.db.WithContext(ctx).Model(&model.WebhookEventLog{}).
		Where("otp != '' AND created_at < ?", cutoffOTP).
		Update("otp", "").Error
	_ = s.db.WithContext(ctx).Where("expires_at < ?", time.Now().UTC()).Delete(&model.AdminSession{}).Error
}

type CDKCheckResult struct {
	Valid       bool   `json:"valid"`
	Status      string `json:"status"`
	ProductID   uint   `json:"product_id,omitempty"`
	Title       string `json:"title,omitempty"`
	ServiceCode string `json:"service_code,omitempty"`
	PlanType    string `json:"plan_type,omitempty"`
	PlanBadge   string `json:"plan_badge,omitempty"`
}

// CheckCDKInfo lets /redeem auto-select the matching product tier when a customer pastes a CDK.
func (s *RedeemService) CheckCDKInfo(ctx context.Context, rawCode string) (*CDKCheckResult, error) {
	code := strings.ToUpper(strings.TrimSpace(rawCode))
	if len(code) < 8 || len(code) > 64 {
		return &CDKCheckResult{Valid: false, Status: "invalid"}, nil
	}
	var cdk model.CDKCode
	if err := s.db.WithContext(ctx).Where("code = ?", code).First(&cdk).Error; err != nil {
		return &CDKCheckResult{Valid: false, Status: "not_found"}, nil
	}
	var prod model.Product
	if err := s.db.WithContext(ctx).First(&prod, cdk.ProductID).Error; err != nil {
		return &CDKCheckResult{Valid: false, Status: cdk.Status}, nil
	}
	return &CDKCheckResult{
		Valid:       cdk.Status == "available",
		Status:      cdk.Status,
		ProductID:   prod.ID,
		Title:       prod.Title,
		ServiceCode: prod.ServiceCode,
		PlanType:    prod.PlanType,
		PlanBadge:   prod.PlanBadge,
	}, nil
}
