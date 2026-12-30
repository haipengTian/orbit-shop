package service

import (
	"context"
	"encoding/json"
	"fmt"
	"math"
	"sort"
	"strconv"
	"strings"
	"sync"
	"time"

	"orbit-shop/backend/internal/model"
	"orbit-shop/backend/internal/orbitcard"
	"orbit-shop/backend/internal/zovocard"
)

type UpstreamCandidate struct {
	Provider       string  `json:"provider"` // orbitcard | zovocard
	Configured     bool    `json:"configured"`
	CanFulfill     bool    `json:"can_fulfill"`
	Reason         string  `json:"reason"`
	WalletUSD      float64 `json:"wallet_usd"`
	PoolReadyCards int     `json:"pool_ready_cards"`
	PlanKey        string  `json:"plan_key"`
	Region         string  `json:"region"`
	Currency       string  `json:"currency"`
	CardProdCode   string  `json:"card_product_code,omitempty"`
	PlanPriceUSD   float64 `json:"plan_price_usd"`
	OpenFeeUSD     float64 `json:"open_fee_usd"`
	RechargeFeePct float64 `json:"recharge_fee_pct"`
	ServiceFeeUSD  float64 `json:"service_fee_usd"`
	TotalCostUSD   float64 `json:"total_cost_usd"`
}

type AutoRouteDecision struct {
	SelectedProvider string            `json:"selected_provider"` // orbitcard | zovocard | ""
	Reason           string            `json:"reason"`
	Orbit            UpstreamCandidate `json:"orbit"`
	Zovo             UpstreamCandidate `json:"zovo"`
	Order            []string          `json:"order"`
}

func isGPTServiceCode(serviceCode string) bool {
	s := strings.ToLower(strings.TrimSpace(serviceCode))
	return s == "" || s == "chatgpt" || s == "gpt"
}

func isDigitsOnly(s string) bool {
	if s == "" {
		return false
	}
	for _, r := range s {
		if r < '0' || r > '9' {
			return false
		}
	}
	return true
}

func isCreditPlan(planType string) bool {
	s := strings.ToLower(strings.TrimSpace(planType))
	return strings.HasPrefix(s, "credit") || strings.HasPrefix(s, "gpt-credit")
}

func toOrbitGPTPlan(planType string) string {
	s := strings.ToLower(strings.TrimSpace(planType))
	switch s {
	case "plus", "plus_auto", "gpt-plus":
		return "gpt-plus"
	case "pro_5x", "gpt-pro-5x", "gpt-pro-100":
		return "gpt-pro-5x"
	case "pro_20x", "gpt-pro-20x":
		return "gpt-pro-20x"
	case "pro_50x", "gpt-pro-50x", "gpt-pro-500":
		return "gpt-pro-50x"
	case "go", "gpt-go":
		return "gpt-go"
	case "plus_half":
		// Orbitcard does not have strict half-price mode
		return ""
	default:
		if strings.HasPrefix(s, "gpt-credits-") {
			return s
		}
		if strings.HasPrefix(s, "gpt-credit-") {
			if n := strings.TrimPrefix(s, "gpt-credit-"); isDigitsOnly(n) {
				return "gpt-credits-" + n
			}
		}
		if strings.HasPrefix(s, "credit") {
			if n := strings.TrimPrefix(s, "credit"); isDigitsOnly(n) {
				return "gpt-credits-" + n
			}
		}
		return planType
	}
}

func toZovoGPTPlan(planType string) string {
	s := strings.ToLower(strings.TrimSpace(planType))
	switch s {
	case "gpt-plus", "plus", "plus_auto":
		// Always prefer plus_auto on ZovoCard: captures OpenAI 50% promo automatically when eligible,
		// and seamlessly falls back to full price without failing when ineligible (same $0.15 fee).
		return "plus_auto"
	case "plus_half":
		return "plus_half"
	case "gpt-pro-5x", "pro_5x", "gpt-pro-100":
		return "pro_5x"
	case "gpt-pro-20x", "pro_20x":
		return "pro_20x"
	case "gpt-pro-50x", "pro_50x", "gpt-pro-500":
		return "pro_50x"
	case "gpt-go", "go":
		return "go"
	default:
		if strings.HasPrefix(s, "gpt-credits-") {
			if n := strings.TrimPrefix(s, "gpt-credits-"); isDigitsOnly(n) {
				return "credit" + n
			}
		}
		if strings.HasPrefix(s, "gpt-credit-") {
			if n := strings.TrimPrefix(s, "gpt-credit-"); isDigitsOnly(n) {
				return "credit" + n
			}
		}
		if strings.HasPrefix(s, "credit") {
			return s
		}
		return planType
	}
}

func parseFloatDefault(s string, def float64) float64 {
	v, err := strconv.ParseFloat(strings.TrimSpace(s), 64)
	if err != nil || math.IsNaN(v) || math.IsInf(v, 0) {
		return def
	}
	return v
}

func round2(v float64) float64 {
	return math.Round(v*100) / 100
}

// EvaluateAutoRoute checks live balance, card pool availability, and real-time total cost on BOTH Orbitcard and ZovoCard.
func (s *RedeemService) EvaluateAutoRoute(ctx context.Context, product *model.Product) *AutoRouteDecision {
	return s.EvaluateAutoRouteForSession(ctx, product, nil)
}

// EvaluateAutoRouteForSession additionally probes ZovoCard's zero-cost preflight for ChatGPT Plus orders
// when rawSession is provided: if the customer account has OpenAI half-price promo eligibility,
// ZovoCard's effective cost halves (~$8 vs ~$16) and automatically wins the route!
func (s *RedeemService) EvaluateAutoRouteForSession(ctx context.Context, product *model.Product, rawSession json.RawMessage) *AutoRouteDecision {
	evalCtx, cancel := context.WithTimeout(ctx, 12*time.Second)
	defer cancel()

	var (
		orbitCand    UpstreamCandidate
		zovoCand     UpstreamCandidate
		halfEligible bool
		wg           sync.WaitGroup
	)

	shouldProbeHalf := len(rawSession) > 0 &&
		isGPTServiceCode(product.ServiceCode) &&
		toZovoGPTPlan(product.PlanType) == "plus_auto" &&
		s.zovo != nil && s.zovo.IsConfigured()

	wg.Add(2)
	go func() {
		defer wg.Done()
		orbitCand = s.evaluateOrbitCandidate(evalCtx, product)
	}()
	go func() {
		defer wg.Done()
		zovoCand = s.evaluateZovoCandidate(evalCtx, product)
	}()
	if shouldProbeHalf {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if res, err := s.CheckPromoEligibility(evalCtx, "gpt", rawSession); err == nil && res != nil && res.Eligible {
				halfEligible = true
			}
		}()
	}
	wg.Wait()

	// Cross-fill plan reference price if Orbitcard didn't return gpt_plan_prices
	if orbitCand.PlanPriceUSD <= 0 && zovoCand.PlanPriceUSD > 0 {
		maxUses := float64(maxInt(1, product.CardMaxUsage))
		orbitCand.PlanPriceUSD = zovoCand.PlanPriceUSD
		orbitCand.TotalCostUSD = round2(orbitCand.PlanPriceUSD + (orbitCand.OpenFeeUSD / maxUses) + orbitCand.ServiceFeeUSD)
	}

	// If account is confirmed half-price eligible and ZovoCard can fulfill, reflect the ~50% real settlement cost
	// so ZovoCard plus_auto automatically captures the discount (card balance stays prepared at full price for safety).
	if halfEligible && zovoCand.CanFulfill && zovoCand.PlanPriceUSD > 0 {
		maxUses := float64(maxInt(1, product.CardMaxUsage))
		halfPlanUSD := round2(zovoCand.PlanPriceUSD * 0.5)
		zovoCand.TotalCostUSD = round2(halfPlanUSD + (zovoCand.OpenFeeUSD / maxUses) + (halfPlanUSD * zovoCand.RechargeFeePct / 100.0) + zovoCand.ServiceFeeUSD)
		zovoCand.Reason = fmt.Sprintf("命中账号半价资格（预估仅 $%.2f）· %s", zovoCand.TotalCostUSD, zovoCand.Reason)
	}

	decision := &AutoRouteDecision{
		Orbit: orbitCand,
		Zovo:  zovoCand,
	}

	switch {
	case orbitCand.CanFulfill && !zovoCand.CanFulfill:
		decision.SelectedProvider = "orbitcard"
		decision.Order = []string{"orbitcard"}
		decision.Reason = fmt.Sprintf("仅 Orbitcard 满足充值条件（预估 $%.2f）；ZovoCard 暂不可用：%s", orbitCand.TotalCostUSD, zovoCand.Reason)
	case zovoCand.CanFulfill && !orbitCand.CanFulfill:
		decision.SelectedProvider = "zovocard"
		decision.Order = []string{"zovocard"}
		decision.Reason = fmt.Sprintf("仅 ZovoCard 满足充值条件（预估 $%.2f）；Orbitcard 暂不可用：%s", zovoCand.TotalCostUSD, orbitCand.Reason)
	case orbitCand.CanFulfill && zovoCand.CanFulfill:
		// Both can fulfill -> pick lower total cost!
		diff := math.Abs(orbitCand.TotalCostUSD - zovoCand.TotalCostUSD)
		if zovoCand.TotalCostUSD < orbitCand.TotalCostUSD-0.005 {
			decision.SelectedProvider = "zovocard"
			decision.Order = []string{"zovocard", "orbitcard"}
			if halfEligible {
				decision.Reason = fmt.Sprintf("检测到账号支持 Plus 半价，自动择优走 ZovoCard plus_auto（预估 $%.2f vs Orbitcard $%.2f，省 $%.2f）", zovoCand.TotalCostUSD, orbitCand.TotalCostUSD, diff)
			} else {
				decision.Reason = fmt.Sprintf("双通道均满足，ZovoCard 成本更低（$%.2f vs Orbitcard $%.2f，省 $%.2f）", zovoCand.TotalCostUSD, orbitCand.TotalCostUSD, diff)
			}
		} else if orbitCand.TotalCostUSD < zovoCand.TotalCostUSD-0.005 {
			decision.SelectedProvider = "orbitcard"
			decision.Order = []string{"orbitcard", "zovocard"}
			decision.Reason = fmt.Sprintf("双通道均满足，Orbitcard 成本更低（$%.2f vs ZovoCard $%.2f，省 $%.2f）", orbitCand.TotalCostUSD, zovoCand.TotalCostUSD, diff)
		} else if orbitCand.PoolReadyCards > zovoCand.PoolReadyCards {
			decision.SelectedProvider = "orbitcard"
			decision.Order = []string{"orbitcard", "zovocard"}
			decision.Reason = fmt.Sprintf("双通道价格持平（约 $%.2f），优先选用已有现成卡池的 Orbitcard", orbitCand.TotalCostUSD)
		} else {
			decision.SelectedProvider = "zovocard"
			decision.Order = []string{"zovocard", "orbitcard"}
			decision.Reason = fmt.Sprintf("双通道价格持平（约 $%.2f），优先走 ZovoCard 直充", zovoCand.TotalCostUSD)
		}
	default:
		decision.SelectedProvider = ""
		decision.Reason = fmt.Sprintf("双上游当前均无法满足充值：Orbitcard（%s）；ZovoCard（%s）", orbitCand.Reason, zovoCand.Reason)
	}

	return decision
}

func (s *RedeemService) evaluateOrbitCandidate(ctx context.Context, product *model.Product) UpstreamCandidate {
	cand := UpstreamCandidate{
		Provider: "orbitcard",
		Region:   strings.ToUpper(strings.TrimSpace(product.PaymentRegion)),
		Currency: strings.ToUpper(strings.TrimSpace(product.PaymentCurrency)),
	}
	if cand.Region == "" || cand.Region == "AUTO" {
		cand.Region = ""
	}
	if cand.Currency == "AUTO" {
		cand.Currency = ""
	}
	if s.orbit == nil || !s.orbit.IsConfigured() {
		cand.Reason = "未配置 Orbitcard API 密钥"
		return cand
	}
	cand.Configured = true

	if !isGPTServiceCode(product.ServiceCode) {
		cand.Reason = "Orbitcard 暂不支持该产品线"
		return cand
	}
	planKey := toOrbitGPTPlan(product.PlanType)
	if planKey == "" {
		cand.Reason = "Orbitcard 不支持该专属套餐档位"
		return cand
	}
	cand.PlanKey = planKey

	var (
		bal           *orbitcard.AccountBalance
		balErr        error
		prods         *orbitcard.ProductCodeList
		plans         *orbitcard.SubscriptionPlansData
		regData       *orbitcard.PaymentRegionsData
		pricingRaw    json.RawMessage
		zovoDirectRaw json.RawMessage
		wg            sync.WaitGroup
	)
	pricingPlanKey := toZovoGPTPlan(product.PlanType)
	if pricingPlanKey == "plus_auto" || pricingPlanKey == "plus_half" {
		pricingPlanKey = "plus"
	}
	wg.Add(4)
	go func() {
		defer wg.Done()
		bal, balErr = s.orbit.GetAccountBalance(ctx)
	}()
	go func() {
		defer wg.Done()
		prods, _ = s.orbit.GetProductCode(ctx)
	}()
	go func() {
		defer wg.Done()
		plans, _ = s.orbit.GetSubscriptionPlans(ctx, "chatgpt")
	}()
	go func() {
		defer wg.Done()
		regData, _ = s.orbit.GetSubscriptionPaymentRegions(ctx, planKey)
		if s.zovo != nil && s.zovo.IsConfigured() {
			if isCreditPlan(planKey) {
				zovoDirectRaw, _ = s.zovo.GetDirectPlans(ctx, "gpt")
			} else {
				pricingRaw, _ = s.zovo.GetGPTPricing(ctx, pricingPlanKey, "", "lowest")
			}
		}
	}()
	wg.Wait()

	if balErr != nil || bal == nil {
		cand.Reason = "Orbitcard 余额拉取失败"
		return cand
	}
	cand.WalletUSD = round2(parseFloatDefault(bal.AvailableBalance, 0))

	// Check plan service fee & availability
	serviceFee := 0.15
	if plans != nil && len(plans.Plans) > 0 {
		foundPlan := false
		for _, pl := range plans.Plans {
			if strings.EqualFold(pl.Type, planKey) {
				foundPlan = true
				serviceFee = parseFloatDefault(pl.ServiceFee, 0.15)
				break
			}
		}
		if !foundPlan {
			cand.Reason = fmt.Sprintf("Orbitcard 未开放套餐 %s", planKey)
			return cand
		}
	}
	cand.ServiceFeeUSD = round2(serviceFee)

	// Pick best Orbitcard card product code (pinned or cheapest available)
	var chosenCardProd *orbitcard.CardProduct
	if prods != nil && len(prods.List) > 0 {
		for i := range prods.List {
			if product.OrbitProductCode != "" && strings.EqualFold(prods.List[i].ProductCode, product.OrbitProductCode) {
				chosenCardProd = &prods.List[i]
				break
			}
		}
		if chosenCardProd == nil {
			// Pick first available product with lowest open_card_fee
			avail := make([]orbitcard.CardProduct, 0, len(prods.List))
			for _, cp := range prods.List {
				if cp.OpenCardInventoryMode == "unlimited" || cp.RemainingOpenCardNum > 0 || cp.RemainingOpenCardNum == 0 {
					avail = append(avail, cp)
				}
			}
			sort.SliceStable(avail, func(i, j int) bool {
				return parseFloatDefault(avail[i].OpenCardFee, 2.0) < parseFloatDefault(avail[j].OpenCardFee, 2.0)
			})
			if len(avail) > 0 {
				cp := avail[0]
				chosenCardProd = &cp
			}
		}
	}

	openFee := 2.0
	minInit := 10.0
	minRetained := 0.0
	orbitBinPriceUSD := 0.0
	if chosenCardProd != nil {
		cand.CardProdCode = chosenCardProd.ProductCode
		if v := parseFloatDefault(chosenCardProd.OpenCardFee, -1); v >= 0 {
			openFee = v
		}
		minInit = parseFloatDefault(chosenCardProd.MinInitialAmount, 10.0)
		minRetained = parseFloatDefault(chosenCardProd.MinRetainedBalance, 0.0)
		// Look up Orbitcard's own gpt_plan_prices for this BIN (often US list price or default region)
		for _, gp := range chosenCardProd.GPTPlanPrices {
			if matchOrbitGPTPrice(gp, planKey) {
				if p := parseFloatDefault(gp.Price, 0); p > 0 {
					orbitBinPriceUSD = round2(p)
					break
				}
			}
		}
	}
	cand.OpenFeeUSD = round2(openFee)

	// Dynamically resolve the lowest-priced payment region actually supported by Orbitcard for this plan!
	orbitSupported := map[string]string{}
	defaultOrbitRegion := ""
	if regData != nil {
		for _, pr := range regData.PaymentRegions {
			cc := strings.ToUpper(strings.TrimSpace(pr.Code))
			if cc != "" {
				orbitSupported[cc] = ""
				if pr.Default || defaultOrbitRegion == "" {
					defaultOrbitRegion = cc
				}
			}
		}
	}
	pinnedRegion := strings.ToUpper(strings.TrimSpace(product.PaymentRegion))
	autoRegion := pinnedRegion == "" || pinnedRegion == "AUTO" || strings.EqualFold(product.UpstreamProvider, "auto")
	if len(pricingRaw) > 0 {
		if autoRegion {
			if lowUSD, lowCC, lowCur := pickLowestPricingForRegions(pricingRaw, pricingPlanKey, orbitSupported); lowUSD > 0 {
				cand.PlanPriceUSD = round2(lowUSD)
				cand.Region = lowCC
				cand.Currency = lowCur
			}
		} else {
			if pinUSD, pinCC, pinCur := pickLowestPricingForRegions(pricingRaw, pricingPlanKey, map[string]string{pinnedRegion: ""}); pinUSD > 0 {
				cand.PlanPriceUSD = round2(pinUSD)
				cand.Region = pinCC
				cand.Currency = pinCur
			}
		}
	}
	if cand.Region == "" {
		cand.Region = defaultOrbitRegion
	}
	if cand.PlanPriceUSD <= 0 && len(zovoDirectRaw) > 0 {
		if estUSD, estCur := estimateRegistryPlanUSD(ctx, s.zovo, zovoDirectRaw, pricingPlanKey); estUSD > 0 {
			cand.PlanPriceUSD = round2(estUSD)
			if cand.Currency == "" && estCur != "" {
				cand.Currency = estCur
			}
			if cand.Region == "" && estCur == "PHP" {
				cand.Region = "PH"
			}
		}
	}
	if orbitBinPriceUSD > 0 && (cand.PlanPriceUSD <= 0 || orbitBinPriceUSD < cand.PlanPriceUSD) {
		cand.PlanPriceUSD = orbitBinPriceUSD
	}

	cfgReq := parseFloatDefault(product.RequiredCardBalance, 0)
	if cand.PlanPriceUSD <= 0 {
		if isCreditPlan(planKey) {
			// Never let a stale default RequiredCardBalance (e.g. $16.00 from GPT Plus) underestimate Codex credits
			cand.PlanPriceUSD = round2(math.Max(defaultGPTRequiredUSD(planKey), cfgReq))
		} else if cfgReq > 0 {
			cand.PlanPriceUSD = round2(cfgReq)
		} else {
			cand.PlanPriceUSD = round2(defaultGPTRequiredUSD(planKey))
		}
	}
	requiredBal := math.Max(cand.PlanPriceUSD, cfgReq)
	if isCreditPlan(planKey) {
		// Foreign-currency Codex credits (PHP -> USD) need a small FX buffer to avoid card decline
		requiredBal = math.Max(requiredBal, cand.PlanPriceUSD+0.5)
	}

	maxUses := float64(maxInt(1, product.CardMaxUsage))
	cand.TotalCostUSD = round2(cand.PlanPriceUSD + (cand.OpenFeeUSD / maxUses) + cand.ServiceFeeUSD)

	// Check fulfillment capability: 1) existing active Orbitcard pool cards
	minRecharge := parseFloatDefault(product.MinRechargeAmount, 10.0)
	if product.CardMode != "create_only" {
		var poolCards []model.CardPoolItem
		_ = s.db.WithContext(ctx).
			Where("upstream_provider = ? AND status = ? AND usage_count < max_usage", "orbitcard", "active").
			Order("usage_count ASC, id ASC").Limit(3).Find(&poolCards).Error

		for _, pc := range poolCards {
			raw, err := s.orbit.CardDetail(ctx, orbitcard.CardDetailRequest{CardID: pc.OrbitCardID})
			if err != nil {
				continue
			}
			var info struct {
				Status             string `json:"status"`
				AvailableAmount    string `json:"available_amount"`
				AvailableBalance   string `json:"available_balance"`
				MinRetainedBalance string `json:"min_retained_balance"`
			}
			if json.Unmarshal(raw, &info) != nil {
				continue
			}
			if info.Status != "" && !strings.EqualFold(info.Status, "ACTIVE") {
				continue
			}
			cardBal := parseFloatDefault(firstNonEmpty(info.AvailableAmount, info.AvailableBalance), 0)
			cardRet := parseFloatDefault(info.MinRetainedBalance, minRetained)
			neededOnCard := requiredBal + cardRet
			if cardBal >= neededOnCard && cand.WalletUSD >= cand.ServiceFeeUSD {
				cand.PoolReadyCards++
				cand.CanFulfill = true
				cand.Reason = fmt.Sprintf("卡池卡 #%d 余额 $%.2f 充足（钱包 $%.2f）", pc.OrbitCardID, cardBal, cand.WalletUSD)
				return cand
			}
			if product.AutoRechargeCard {
				deficit := neededOnCard - cardBal
				topup := math.Max(deficit, minRecharge)
				if cand.WalletUSD >= topup+cand.ServiceFeeUSD {
					cand.CanFulfill = true
					cand.Reason = fmt.Sprintf("卡池卡 #%d 可自动补差 $%.2f（钱包 $%.2f）", pc.OrbitCardID, topup, cand.WalletUSD)
					return cand
				}
			}
		}
	}

	// 2) Fallback: can open a new Orbitcard?
	if product.CardMode != "pool_only" && cand.CardProdCode != "" {
		initAmt := math.Max(requiredBal+minRetained, minInit)
		if cfgInit := parseFloatDefault(product.InitialCardAmount, 0); cfgInit > initAmt {
			initAmt = cfgInit
		}
		needWallet := initAmt + cand.OpenFeeUSD + cand.ServiceFeeUSD
		if cand.WalletUSD >= needWallet {
			cand.CanFulfill = true
			cand.Reason = fmt.Sprintf("钱包 $%.2f 足够自动开卡（需约 $%.2f）", cand.WalletUSD, needWallet)
			return cand
		}
		cand.Reason = fmt.Sprintf("可用余额 $%.2f 不足（需约 $%.2f）", cand.WalletUSD, needWallet)
		return cand
	}

	cand.Reason = fmt.Sprintf("无可用卡池卡且未配置可自动开卡产品（钱包 $%.2f）", cand.WalletUSD)
	return cand
}

func (s *RedeemService) evaluateZovoCandidate(ctx context.Context, product *model.Product) UpstreamCandidate {
	cand := UpstreamCandidate{
		Provider: "zovocard",
		Region:   strings.ToUpper(strings.TrimSpace(product.PaymentRegion)),
		Currency: strings.ToUpper(strings.TrimSpace(product.PaymentCurrency)),
	}
	if cand.Region == "AUTO" {
		cand.Region = ""
	}
	if cand.Currency == "AUTO" {
		cand.Currency = ""
	}
	if s.zovo == nil || !s.zovo.IsConfigured() {
		cand.Reason = "未启用或未配置 ZovoCard 密钥"
		return cand
	}
	cand.Configured = true

	if !isGPTServiceCode(product.ServiceCode) {
		cand.Reason = "非 GPT 产品请直接指定 ZovoCard 通道"
		return cand
	}
	planKey := toZovoGPTPlan(product.PlanType)
	cand.PlanKey = planKey

	pricingPlanKey := planKey
	if pricingPlanKey == "plus_auto" || pricingPlanKey == "plus_half" {
		pricingPlanKey = "plus"
	}

	var (
		bal        *zovocard.AccountBalance
		balErr     error
		cardProds  []zovocard.CardProduct
		directRaw  json.RawMessage
		pricingRaw json.RawMessage
		wg         sync.WaitGroup
	)
	wg.Add(4)
	go func() {
		defer wg.Done()
		bal, balErr = s.zovo.GetBalance(ctx)
	}()
	go func() {
		defer wg.Done()
		cardProds, _ = s.zovo.GetProducts(ctx)
	}()
	go func() {
		defer wg.Done()
		directRaw, _ = s.zovo.GetDirectPlans(ctx, "gpt")
	}()
	go func() {
		defer wg.Done()
		pricingRaw, _ = s.zovo.GetGPTPricing(ctx, pricingPlanKey, "", "lowest")
	}()
	wg.Wait()

	if balErr != nil || bal == nil {
		cand.Reason = "ZovoCard 余额拉取失败"
		return cand
	}
	cand.WalletUSD = round2(bal.SpendableBalance)

	// Parse direct plans: service fee & supported payment regions
	serviceFee := 0.15
	supportedRegions := map[string]string{}
	if len(directRaw) > 0 {
		var dp struct {
			Registry []struct {
				Key                string `json:"key"`
				ServiceFeeUSDMinor int64  `json:"service_fee_usd_minor"`
				Purchasable        *bool  `json:"purchasable"`
			} `json:"registry"`
			PaymentRegions []struct {
				Country  string `json:"country"`
				Code     string `json:"code"`
				Currency string `json:"currency"`
			} `json:"payment_regions"`
		}
		if json.Unmarshal(directRaw, &dp) == nil {
			for _, pr := range dp.PaymentRegions {
				c := strings.ToUpper(firstNonEmpty(pr.Country, pr.Code))
				if c != "" {
					supportedRegions[c] = strings.ToUpper(pr.Currency)
				}
			}
			lookupKey := planKey
			if lookupKey == "plus_auto" {
				lookupKey = "plus"
			}
			found := false
			for _, r := range dp.Registry {
				if r.Key == lookupKey {
					found = true
					if r.Purchasable != nil && !*r.Purchasable {
						cand.Reason = fmt.Sprintf("ZovoCard 套餐 %s 暂未开放购买", planKey)
						return cand
					}
					serviceFee = float64(r.ServiceFeeUSDMinor) / 100.0
					break
				}
			}
			if len(dp.Registry) > 0 && !found {
				cand.Reason = fmt.Sprintf("ZovoCard 未开放套餐 %s", planKey)
				return cand
			}
		}
	}
	cand.ServiceFeeUSD = round2(serviceFee)

	// Pick lowest-priced supported GPT direct region from live ZovoCard pricing
	if len(pricingRaw) > 0 {
		if bestUSD, bestCountry, bestCurrency := pickLowestPricingForRegions(pricingRaw, pricingPlanKey, supportedRegions); bestUSD > 0 {
			if planKey == "plus_half" {
				bestUSD = bestUSD * 0.5
			}
			cand.PlanPriceUSD = round2(bestUSD)
			cand.Region = bestCountry
			cand.Currency = bestCurrency
		}
	}
	// For plans absent from /pricing/gpt (e.g. Codex credits credit250..credit25000),
	// derive live USD cost from /gpt-direct/plans registry checkout_amount_minor + live FX rate.
	if cand.PlanPriceUSD <= 0 && len(directRaw) > 0 {
		if estUSD, estCur := estimateRegistryPlanUSD(ctx, s.zovo, directRaw, planKey); estUSD > 0 {
			cand.PlanPriceUSD = round2(estUSD)
			if estCur != "" {
				cand.Currency = estCur
			}
			if cand.Region == "" && estCur == "PHP" {
				cand.Region = "PH"
			}
		}
	}
	if cand.Region == "" {
		cand.Region, cand.Currency = defaultZovoRegionCurrency("gpt", product.PaymentRegion, product.PaymentCurrency)
	}

	// Pick ZovoCard product code (pinned ZovoProductCode / matching OrbitProductCode / cheapest GPT-allowed card)
	var chosenZovoCard *zovocard.CardProduct
	pinnedCode := strings.TrimSpace(product.ZovoProductCode)
	for i := range cardProds {
		if pinnedCode != "" && strings.EqualFold(cardProds[i].ProductCode, pinnedCode) {
			chosenZovoCard = &cardProds[i]
			break
		}
	}
	if chosenZovoCard == nil && strings.TrimSpace(product.OrbitProductCode) != "" {
		for i := range cardProds {
			if strings.EqualFold(cardProds[i].ProductCode, product.OrbitProductCode) {
				chosenZovoCard = &cardProds[i]
				break
			}
		}
	}
	if chosenZovoCard == nil && len(cardProds) > 0 {
		allowed := make([]zovocard.CardProduct, 0, len(cardProds))
		for _, cp := range cardProds {
			if !cp.GoogleChatGPTBlocked {
				allowed = append(allowed, cp)
			}
		}
		if len(allowed) == 0 {
			allowed = cardProds
		}
		sort.SliceStable(allowed, func(i, j int) bool {
			return allowed[i].OpenFee < allowed[j].OpenFee
		})
		cp := allowed[0]
		chosenZovoCard = &cp
	}

	openFee := 1.5
	rechargeFeeRate := 0.0
	minInit := 10.0
	if chosenZovoCard != nil {
		cand.CardProdCode = chosenZovoCard.ProductCode
		openFee = chosenZovoCard.OpenFee
		rechargeFeeRate = chosenZovoCard.RechargeFee
		if chosenZovoCard.MinAmount > 0 {
			minInit = chosenZovoCard.MinAmount
		}
	}
	cand.OpenFeeUSD = round2(openFee)
	cand.RechargeFeePct = round2(rechargeFeeRate * 100)

	requiredBal := cand.PlanPriceUSD
	if requiredBal <= 0 {
		cfgReq := parseFloatDefault(product.RequiredCardBalance, 0)
		if isCreditPlan(planKey) {
			requiredBal = math.Max(defaultGPTRequiredUSD(planKey), cfgReq)
		} else if cfgReq > 0 {
			requiredBal = cfgReq
		} else {
			requiredBal = defaultGPTRequiredUSD(planKey)
		}
		cand.PlanPriceUSD = round2(requiredBal)
	}
	// Add $0.50 small FX buffer for ZovoCard foreign-currency settlement check
	checkRequired := requiredBal + 0.5
	maxUses := float64(maxInt(1, product.CardMaxUsage))
	cand.TotalCostUSD = round2(cand.PlanPriceUSD + (cand.OpenFeeUSD / maxUses) + (cand.PlanPriceUSD * rechargeFeeRate) + cand.ServiceFeeUSD)

	// Check fulfillment capability: 1) existing active ZovoCard pool cards
	minRecharge := parseFloatDefault(product.MinRechargeAmount, 10.0)
	if product.CardMode != "create_only" {
		var poolCards []model.CardPoolItem
		_ = s.db.WithContext(ctx).
			Where("upstream_provider = ? AND status = ? AND usage_count < max_usage", "zovocard", "active").
			Order("usage_count ASC, id ASC").Limit(3).Find(&poolCards).Error

		for _, pc := range poolCards {
			detail, err := s.zovo.GetCardDetail(ctx, pc.OrbitCardID)
			if err != nil || detail == nil {
				continue
			}
			if detail.Status != "" && !strings.EqualFold(detail.Status, "ACTIVE") {
				continue
			}
			if detail.AvailableAmount >= checkRequired && cand.WalletUSD >= cand.ServiceFeeUSD {
				cand.PoolReadyCards++
				cand.CanFulfill = true
				cand.Reason = fmt.Sprintf("卡池卡 #%d 余额 $%.2f 充足（可消费 $%.2f）", pc.OrbitCardID, detail.AvailableAmount, cand.WalletUSD)
				return cand
			}
			if product.AutoRechargeCard {
				deficit := checkRequired - detail.AvailableAmount
				cardMin := math.Max(minRecharge, detail.MinRecharge)
				topup := math.Ceil(math.Max(deficit, cardMin)*100) / 100
				needWallet := topup*(1+rechargeFeeRate) + cand.ServiceFeeUSD
				if cand.WalletUSD >= needWallet {
					cand.CanFulfill = true
					cand.Reason = fmt.Sprintf("卡池卡 #%d 可自动补差 $%.2f（可消费 $%.2f）", pc.OrbitCardID, topup, cand.WalletUSD)
					return cand
				}
			}
		}
	}

	// 2) Fallback: can open a new ZovoCard?
	if product.CardMode != "pool_only" && cand.CardProdCode != "" {
		initAmt := math.Max(math.Ceil(checkRequired+1), minInit)
		needWallet := initAmt*(1+rechargeFeeRate) + cand.OpenFeeUSD + cand.ServiceFeeUSD
		if cand.WalletUSD >= needWallet {
			cand.CanFulfill = true
			cand.Reason = fmt.Sprintf("可消费余额 $%.2f 足够自动开卡（需约 $%.2f）", cand.WalletUSD, needWallet)
			return cand
		}
		cand.Reason = fmt.Sprintf("可消费余额 $%.2f 不足（需约 $%.2f）", cand.WalletUSD, needWallet)
		return cand
	}

	cand.Reason = fmt.Sprintf("无可用卡池卡且未找到可开卡产品（可消费 $%.2f）", cand.WalletUSD)
	return cand
}

func buildRoutedProduct(base model.Product, cand UpstreamCandidate) model.Product {
	routed := base
	routed.UpstreamProvider = cand.Provider
	routed.PlanType = cand.PlanKey
	if cand.Region != "" {
		routed.PaymentRegion = cand.Region
	}
	if cand.Currency != "" {
		routed.PaymentCurrency = cand.Currency
	}
	if cand.CardProdCode != "" {
		routed.OrbitProductCode = cand.CardProdCode
	}
	if cand.Provider == "zovocard" {
		routed.ServiceCode = "gpt"
		if cand.PlanPriceUSD > 0 {
			reqBal := math.Max(parseFloatDefault(routed.RequiredCardBalance, 0), cand.PlanPriceUSD+0.5)
			routed.RequiredCardBalance = fmt.Sprintf("%.2f", reqBal)
			if parseFloatDefault(routed.InitialCardAmount, 0) < reqBal+1 {
				routed.InitialCardAmount = fmt.Sprintf("%.2f", math.Ceil(reqBal+1.5))
			}
		}
	} else {
		routed.ServiceCode = "chatgpt"
		if cand.PlanPriceUSD > 0 {
			reqBal := math.Max(parseFloatDefault(routed.RequiredCardBalance, 0), cand.PlanPriceUSD+0.5)
			routed.RequiredCardBalance = fmt.Sprintf("%.2f", reqBal)
			if parseFloatDefault(routed.InitialCardAmount, 0) < reqBal+1 {
				routed.InitialCardAmount = fmt.Sprintf("%.2f", math.Ceil(reqBal+1.5))
			}
		}
	}
	return routed
}

func matchOrbitGPTPrice(gp orbitcard.GPTPlanPrice, orbitPlanKey string) bool {
	id := strings.ToLower(strings.TrimSpace(gp.ID))
	name := strings.ToLower(strings.TrimSpace(gp.Name))
	switch orbitPlanKey {
	case "gpt-plus":
		return id == "gpt-plus" || id == "plus" || strings.Contains(name, "plus")
	case "gpt-pro-5x":
		return id == "gpt-pro-5x" || id == "pro_5x" || strings.Contains(name, "5x") || strings.Contains(name, "100")
	case "gpt-pro-20x":
		return id == "gpt-pro-20x" || id == "pro_20x" || strings.Contains(name, "20x")
	case "gpt-pro-50x":
		return id == "gpt-pro-50x" || id == "pro_50x" || strings.Contains(name, "50x") || strings.Contains(name, "500")
	case "gpt-go":
		return id == "gpt-go" || id == "go" || strings.Contains(name, "go")
	default:
		return id == orbitPlanKey
	}
}

func defaultGPTRequiredUSD(planKey string) float64 {
	switch strings.ToLower(strings.TrimSpace(planKey)) {
	case "go", "gpt-go":
		return 5.0
	case "plus_half":
		return 10.0
	case "plus", "plus_auto", "gpt-plus":
		return 16.5
	case "pro_5x", "gpt-pro-5x":
		return 88.0
	case "pro_20x", "gpt-pro-20x":
		return 145.0
	case "pro_50x", "gpt-pro-50x":
		return 430.0
	case "credit250", "gpt-credits-250":
		return 9.5
	case "credit500", "gpt-credits-500":
		return 18.5
	case "credit1000", "gpt-credits-1000":
		return 36.5
	case "credit2500", "gpt-credits-2500":
		return 91.0
	case "credit5000", "gpt-credits-5000":
		return 182.0
	case "credit25000", "gpt-credits-25000":
		return 910.0
	default:
		return 20.0
	}
}

func currencyMinorDivisor(currency string) float64 {
	switch strings.ToUpper(strings.TrimSpace(currency)) {
	case "JPY", "CLP", "KRW", "VND", "IDR":
		return 1.0
	default:
		return 100.0
	}
}

// extractRegistryCheckoutAmount reads the local checkout amount (major units) and currency for a plan from ZovoCard /gpt-direct/plans.
func extractRegistryCheckoutAmount(directRaw json.RawMessage, planKey string) (float64, string) {
	if len(directRaw) == 0 || planKey == "" {
		return 0, ""
	}
	var dp struct {
		Plans map[string]struct {
			Currency            string `json:"currency"`
			ExpectedAmountMinor int64  `json:"expectedAmountMinor"`
		} `json:"plans"`
		Registry []struct {
			Key                 string `json:"key"`
			CheckoutCurrency    string `json:"checkout_currency"`
			CheckoutAmountMinor int64  `json:"checkout_amount_minor"`
		} `json:"registry"`
	}
	if json.Unmarshal(directRaw, &dp) != nil {
		return 0, ""
	}
	for _, r := range dp.Registry {
		if strings.EqualFold(r.Key, planKey) && r.CheckoutAmountMinor > 0 {
			cur := strings.ToUpper(strings.TrimSpace(r.CheckoutCurrency))
			if cur == "" {
				cur = "PHP"
			}
			return float64(r.CheckoutAmountMinor) / currencyMinorDivisor(cur), cur
		}
	}
	if pl, ok := dp.Plans[planKey]; ok && pl.ExpectedAmountMinor > 0 {
		cur := strings.ToUpper(strings.TrimSpace(pl.Currency))
		if cur == "" {
			cur = "PHP"
		}
		return float64(pl.ExpectedAmountMinor) / currencyMinorDivisor(cur), cur
	}
	return 0, ""
}

// fetchLiveUnitsPerUSD fetches cached live FX units-per-USD for a currency via ZovoCard's FX endpoints.
func fetchLiveUnitsPerUSD(ctx context.Context, zovo *zovocard.Client, currency string) float64 {
	cur := strings.ToUpper(strings.TrimSpace(currency))
	if cur == "" || cur == "USD" {
		return 1.0
	}
	if zovo != nil && zovo.IsConfigured() {
		if raw, err := zovo.GetFXRates(ctx, cur); err == nil && len(raw) > 0 {
			var ref struct {
				Rates []struct {
					Currency    string  `json:"currency"`
					UnitsPerUSD float64 `json:"units_per_usd"`
				} `json:"rates"`
			}
			if json.Unmarshal(raw, &ref) == nil {
				for _, r := range ref.Rates {
					if strings.EqualFold(r.Currency, cur) && r.UnitsPerUSD > 0 {
						return r.UnitsPerUSD
					}
				}
			}
		}
		if raw, err := zovo.GetFXIntraday(ctx, cur); err == nil && len(raw) > 0 {
			var intra struct {
				Selected *struct {
					Currency           string  `json:"currency"`
					CurrentUnitsPerUSD float64 `json:"current_units_per_usd"`
				} `json:"selected"`
				Ranking []struct {
					Currency           string  `json:"currency"`
					CurrentUnitsPerUSD float64 `json:"current_units_per_usd"`
				} `json:"ranking"`
			}
			if json.Unmarshal(raw, &intra) == nil {
				if intra.Selected != nil && strings.EqualFold(intra.Selected.Currency, cur) && intra.Selected.CurrentUnitsPerUSD > 0 {
					return intra.Selected.CurrentUnitsPerUSD
				}
				for _, r := range intra.Ranking {
					if strings.EqualFold(r.Currency, cur) && r.CurrentUnitsPerUSD > 0 {
						return r.CurrentUnitsPerUSD
					}
				}
			}
		}
	}
	return 0
}

// estimateRegistryPlanUSD converts a plan's registry checkout amount into an estimated virtual-card USD settlement cost.
// Includes a 1.5% realistic cross-border card FX spread for non-USD billing currencies (e.g. PHP -> USD).
func estimateRegistryPlanUSD(ctx context.Context, zovo *zovocard.Client, directRaw json.RawMessage, planKey string) (float64, string) {
	major, cur := extractRegistryCheckoutAmount(directRaw, planKey)
	if major <= 0 {
		return 0, cur
	}
	if cur == "USD" {
		return round2(major), cur
	}
	unitsPerUSD := fetchLiveUnitsPerUSD(ctx, zovo, cur)
	if unitsPerUSD <= 0 {
		return 0, cur
	}
	return round2((major / unitsPerUSD) * 1.015), cur
}

func pickLowestPricingForRegions(pricingRaw json.RawMessage, pricingPlanKey string, allowedRegions map[string]string) (float64, string, string) {
	if len(pricingRaw) == 0 {
		return 0, "", ""
	}
	var pr struct {
		Prices []struct {
			CountryCode string  `json:"country_code"`
			Currency    string  `json:"currency"`
			Plan        string  `json:"plan"`
			USDAmount   float64 `json:"usd_amount"`
			CardPrice   *struct {
				USDAmount float64 `json:"usd_amount"`
			} `json:"card_price"`
		} `json:"prices"`
	}
	if json.Unmarshal(pricingRaw, &pr) != nil {
		return 0, "", ""
	}
	bestUSD := 0.0
	bestCountry := ""
	bestCurrency := ""
	for _, row := range pr.Prices {
		if row.Plan != pricingPlanKey {
			continue
		}
		cc := strings.ToUpper(strings.TrimSpace(row.CountryCode))
		if len(allowedRegions) > 0 {
			if _, ok := allowedRegions[cc]; !ok {
				continue
			}
		}
		usd := row.USDAmount
		if row.CardPrice != nil && row.CardPrice.USDAmount > 0 {
			usd = row.CardPrice.USDAmount
		}
		if usd > 0 && (bestUSD == 0 || usd < bestUSD) {
			bestUSD = usd
			bestCountry = cc
			bestCurrency = strings.ToUpper(strings.TrimSpace(row.Currency))
		}
	}
	return bestUSD, bestCountry, bestCurrency
}

// resolveLiveLowestRegionForZovoGPT picks the cheapest supported ZovoCard GPT direct region in real time.
func (s *RedeemService) resolveLiveLowestRegionForZovoGPT(ctx context.Context, planType string) (string, string, float64) {
	if s.zovo == nil || !s.zovo.IsConfigured() {
		return "", "", 0
	}
	planKey := toZovoGPTPlan(planType)
	pricingPlanKey := planKey
	if pricingPlanKey == "plus_auto" || pricingPlanKey == "plus_half" {
		pricingPlanKey = "plus"
	}
	lookupCtx, cancel := context.WithTimeout(ctx, 6*time.Second)
	defer cancel()
	directRaw, _ := s.zovo.GetDirectPlans(lookupCtx, "gpt")
	pricingRaw, _ := s.zovo.GetGPTPricing(lookupCtx, pricingPlanKey, "", "lowest")
	supported := map[string]string{}
	if len(directRaw) > 0 {
		var dp struct {
			PaymentRegions []struct {
				Country  string `json:"country"`
				Code     string `json:"code"`
				Currency string `json:"currency"`
			} `json:"payment_regions"`
		}
		if json.Unmarshal(directRaw, &dp) == nil {
			for _, pr := range dp.PaymentRegions {
				c := strings.ToUpper(firstNonEmpty(pr.Country, pr.Code))
				if c != "" {
					supported[c] = strings.ToUpper(pr.Currency)
				}
			}
		}
	}
	usd, cc, cur := pickLowestPricingForRegions(pricingRaw, pricingPlanKey, supported)
	if usd <= 0 && len(directRaw) > 0 {
		if estUSD, estCur := estimateRegistryPlanUSD(lookupCtx, s.zovo, directRaw, planKey); estUSD > 0 {
			usd = estUSD
			if cur == "" {
				cur = estCur
			}
			if cc == "" && estCur == "PHP" {
				cc = "PH"
			}
		}
	}
	return cc, cur, usd
}

// resolveLiveLowestRegionForZovoGemini picks the cheapest live Gemini region (e.g. TR vs EG vs JP vs US)
// from ZovoCard's /gpt-direct/plans?product=gemini payment_regions[].gemini_plans snapshot.
func (s *RedeemService) resolveLiveLowestRegionForZovoGemini(ctx context.Context, planType string) (string, string, float64) {
	if s.zovo == nil || !s.zovo.IsConfigured() {
		return "", "", 0
	}
	planKey := strings.TrimSpace(planType)
	if planKey == "" {
		return "", "", 0
	}
	lookupCtx, cancel := context.WithTimeout(ctx, 6*time.Second)
	defer cancel()
	directRaw, err := s.zovo.GetDirectPlans(lookupCtx, "gemini")
	if err != nil || len(directRaw) == 0 {
		return "", "", 0
	}
	var dp struct {
		PaymentRegions []struct {
			Country     string `json:"country"`
			Code        string `json:"code"`
			Currency    string `json:"currency"`
			GeminiPlans map[string]struct {
				Currency       string `json:"currency"`
				AmountMicros   int64  `json:"amount_micros"`
				USDApproxMinor int64  `json:"usd_approx_minor"`
			} `json:"gemini_plans"`
		} `json:"payment_regions"`
	}
	if json.Unmarshal(directRaw, &dp) != nil {
		return "", "", 0
	}

	bestCountry := ""
	bestCurrency := ""
	bestUSD := 0.0
	for _, reg := range dp.PaymentRegions {
		gp, ok := reg.GeminiPlans[planKey]
		if !ok {
			continue
		}
		cc := strings.ToUpper(firstNonEmpty(reg.Country, reg.Code))
		cur := strings.ToUpper(firstNonEmpty(gp.Currency, reg.Currency, "USD"))
		localAmt := float64(gp.AmountMicros) / 1_000_000.0

		usd := 0.0
		if cur == "USD" && localAmt > 0 {
			usd = localAmt
		} else if gp.USDApproxMinor > 0 {
			usd = float64(gp.USDApproxMinor) / 100.0
		} else if localAmt > 0 {
			if units := fetchLiveUnitsPerUSD(lookupCtx, s.zovo, cur); units > 0 {
				usd = localAmt / units
			}
		}
		if cc != "" && usd > 0 && (bestUSD == 0 || usd < bestUSD) {
			bestUSD = round2(usd)
			bestCountry = cc
			bestCurrency = cur
		}
	}
	return bestCountry, bestCurrency, bestUSD
}

// resolveLiveLowestRegionForOrbitGPT picks the cheapest supported Orbitcard GPT payment region in real time.
// If global pricing has no entry for this plan (e.g. gpt-credits-500), falls back to Orbitcard's own default region
// and estimates live USD cost from ZovoCard's direct plans registry + FX when configured.
func (s *RedeemService) resolveLiveLowestRegionForOrbitGPT(ctx context.Context, planType string) (string, float64) {
	if s.orbit == nil || !s.orbit.IsConfigured() {
		return "", 0
	}
	orbitPlan := toOrbitGPTPlan(planType)
	pricingPlanKey := toZovoGPTPlan(planType)
	if pricingPlanKey == "plus_auto" || pricingPlanKey == "plus_half" {
		pricingPlanKey = "plus"
	}
	lookupCtx, cancel := context.WithTimeout(ctx, 6*time.Second)
	defer cancel()
	regData, _ := s.orbit.GetSubscriptionPaymentRegions(lookupCtx, orbitPlan)

	supported := map[string]string{}
	defaultOrbitRegion := ""
	if regData != nil {
		for _, pr := range regData.PaymentRegions {
			c := strings.ToUpper(strings.TrimSpace(pr.Code))
			if c != "" {
				supported[c] = ""
				if pr.Default || defaultOrbitRegion == "" {
					defaultOrbitRegion = c
				}
			}
		}
	}
	if s.zovo != nil && s.zovo.IsConfigured() {
		if !isCreditPlan(orbitPlan) {
			if pricingRaw, err := s.zovo.GetGPTPricing(lookupCtx, pricingPlanKey, "", "lowest"); err == nil && len(pricingRaw) > 0 {
				if usd, cc, _ := pickLowestPricingForRegions(pricingRaw, pricingPlanKey, supported); cc != "" {
					return cc, usd
				}
			}
		} else {
			if directRaw, err := s.zovo.GetDirectPlans(lookupCtx, "gpt"); err == nil && len(directRaw) > 0 {
				if estUSD, _ := estimateRegistryPlanUSD(lookupCtx, s.zovo, directRaw, pricingPlanKey); estUSD > 0 {
					return defaultOrbitRegion, estUSD
				}
			}
		}
	}
	if isCreditPlan(orbitPlan) {
		return defaultOrbitRegion, defaultGPTRequiredUSD(orbitPlan)
	}
	return defaultOrbitRegion, 0
}

func maxInt(a, b int) int {
	if a > b {
		return a
	}
	return b
}
