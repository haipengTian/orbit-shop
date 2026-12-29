package service

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"strings"

	"orbit-shop/backend/internal/zovocard"
)

type PromoPlanItem struct {
	Plan            string `json:"plan"`
	Label           string `json:"label"`
	Eligible        bool   `json:"eligible"`
	DiscountPercent int    `json:"discount_percent,omitempty"`
}

// PromoCheckResult is returned by zero-charge eligibility checks (no order, no fee freeze, no credential storage).
type PromoCheckResult struct {
	Product         string          `json:"product"` // gpt | grok
	Eligible        bool            `json:"eligible"`
	Uncertain       bool            `json:"uncertain,omitempty"`
	AccountEmail    string          `json:"account_email,omitempty"`
	CurrentPlan     string          `json:"current_plan,omitempty"`
	DiscountPercent int             `json:"discount_percent,omitempty"`
	BlockingReason  string          `json:"blocking_reason,omitempty"`
	Summary         string          `json:"summary"`
	Plans           []PromoPlanItem `json:"plans,omitempty"`
}

func maskCheckEmail(email string) string {
	email = strings.TrimSpace(email)
	at := strings.Index(email, "@")
	if at <= 0 {
		return email
	}
	local := email[:at]
	domain := email[at:]
	if len(local) <= 2 {
		return local[:1] + "***" + domain
	}
	return local[:2] + "***" + local[len(local)-1:] + domain
}

// CheckPromoEligibility performs a zero-cost read-only preflight check for ChatGPT Plus half-price
// or Grok first-month half-price eligibility. Credentials are kept strictly in memory and never persisted.
func (s *RedeemService) CheckPromoEligibility(ctx context.Context, product string, rawCredential json.RawMessage) (*PromoCheckResult, error) {
	if s.zovo == nil || !s.zovo.IsConfigured() {
		return nil, errors.New("当前检测服务暂未开启，请联系管理员")
	}

	zovoProd := normalizeZovoProduct(product)
	if zovoProd != "gpt" && zovoProd != "grok" {
		return nil, errors.New("目前仅支持检测 ChatGPT 与 Grok 的半价优惠资格")
	}

	credStr, fallbackEmail, err := extractZovoCredential(zovoProd, rawCredential)
	if err != nil {
		return nil, err
	}

	plan := "plus_half"
	payCountry, payCurrency := "PH", "PHP"
	if zovoProd == "grok" {
		plan = "premium_monthly_half"
		payCountry, payCurrency = "US", "USD"
	}

	pf, pfErr := s.zovo.Preflight(ctx, zovocard.PreflightRequest{
		Product:         zovoProd,
		Plan:            plan,
		Credential:      zovocard.DirectCredential{Mode: "session", Session: credStr},
		PaymentCountry:  payCountry,
		PaymentCurrency: payCurrency,
	})
	if pfErr != nil {
		return nil, errors.New(mapZovoErrorMessage(pfErr))
	}
	if pf == nil {
		return nil, errors.New("预检暂未返回结果，请稍后重试")
	}

	email := strings.TrimSpace(pf.Email)
	if email == "" {
		email = fallbackEmail
	}

	res := &PromoCheckResult{
		Product:        zovoProd,
		AccountEmail:   maskCheckEmail(email),
		CurrentPlan:    strings.TrimSpace(pf.CurrentPlan),
		BlockingReason: strings.TrimSpace(pf.BlockingReason),
	}

	// Parse promotions map
	type promoEntry struct {
		Eligible        *bool `json:"eligible"`
		DiscountPercent int   `json:"discount_percent"`
		AmountMinor     int64 `json:"amount_minor"`
		ListAmountMinor int64 `json:"list_amount_minor"`
	}
	promos := map[string]promoEntry{}
	if len(pf.Promotions) > 0 && string(pf.Promotions) != "null" {
		_ = json.Unmarshal(pf.Promotions, &promos)
	}

	if zovoProd == "gpt" {
		entry, ok := promos["plus_half"]
		if !ok {
			entry, ok = promos["plus_auto"]
		}
		if ok && entry.Eligible != nil {
			res.Eligible = *entry.Eligible
			res.DiscountPercent = entry.DiscountPercent
			if res.Eligible && res.DiscountPercent <= 0 {
				if entry.ListAmountMinor > 0 && entry.AmountMinor > 0 && entry.AmountMinor < entry.ListAmountMinor {
					res.DiscountPercent = int((entry.ListAmountMinor - entry.AmountMinor) * 100 / entry.ListAmountMinor)
				} else {
					res.DiscountPercent = 50
				}
			}
		} else if ok && entry.Eligible == nil {
			res.Uncertain = true
		}

		res.Plans = []PromoPlanItem{
			{
				Plan:            "plus_half",
				Label:           "ChatGPT Plus 半价月付",
				Eligible:        res.Eligible,
				DiscountPercent: res.DiscountPercent,
			},
		}

		switch {
		case res.Eligible:
			res.Summary = fmt.Sprintf("恭喜！该账号支持 ChatGPT Plus 半价优惠（约 %d%% 折扣），可直接选购半价或标准 Plus 档位！", res.DiscountPercent)
		case strings.Contains(strings.ToLower(res.CurrentPlan), "plus") || strings.Contains(strings.ToLower(res.CurrentPlan), "pro"):
			res.Summary = fmt.Sprintf("该账号当前已是 %s 会员（生效中），暂无法叠加 Plus 半价活动。", res.CurrentPlan)
		case res.Uncertain:
			res.Summary = "上游暂未返回明确半价结论，请稍后再试；若急需开通可直接购买标准 Plus 档位（有半价自动享）。"
		default:
			res.Summary = "该账号暂未命中 OpenAI 半价促销活动，建议直接购买标准 ChatGPT Plus 档位。"
		}
		return res, nil
	}

	// Grok first-month half-price eligibility across Premium / Super / Ultra monthly plans
	grokSpecs := []struct {
		key   string
		half  string
		label string
	}{
		{"premium_monthly", "premium_monthly_half", "Grok Premium 月付"},
		{"super_monthly", "super_monthly_half", "Grok Super 月付"},
		{"ultra_monthly", "ultra_monthly_half", "Grok Ultra 月付"},
	}

	// Also inspect quotes[<plan>].discounted as fallback
	type quoteEntry struct {
		Discounted      bool  `json:"discounted"`
		AmountMinor     int64 `json:"amountMinor"`
		ListAmountMinor int64 `json:"listAmountMinor"`
	}
	quotes := map[string]quoteEntry{}
	if len(pf.Quotes) > 0 && string(pf.Quotes) != "null" {
		_ = json.Unmarshal(pf.Quotes, &quotes)
	}

	anyEligible := false
	bestPct := 0
	for _, gs := range grokSpecs {
		elig := false
		pct := 0
		if p, ok := promos[gs.half]; ok && p.Eligible != nil && *p.Eligible {
			elig = true
			pct = p.DiscountPercent
		} else if p, ok := promos[gs.key]; ok && p.Eligible != nil && *p.Eligible {
			elig = true
			pct = p.DiscountPercent
		} else if q, ok := quotes[gs.key]; ok && q.Discounted {
			elig = true
			if q.ListAmountMinor > 0 && q.AmountMinor > 0 && q.AmountMinor < q.ListAmountMinor {
				pct = int((q.ListAmountMinor - q.AmountMinor) * 100 / q.ListAmountMinor)
			}
		}
		if elig {
			if pct <= 0 {
				pct = 50
			}
			anyEligible = true
			if pct > bestPct {
				bestPct = pct
			}
		}
		res.Plans = append(res.Plans, PromoPlanItem{
			Plan:            gs.half,
			Label:           gs.label,
			Eligible:        elig,
			DiscountPercent: pct,
		})
	}

	res.Eligible = anyEligible
	res.DiscountPercent = bestPct
	if anyEligible {
		res.Summary = fmt.Sprintf("恭喜！该 Grok 账号支持首月半价优惠（最高立减 %d%%），可直接选购对应的半价档位！", bestPct)
	} else {
		res.Summary = "该 Grok 账号暂未检测到首月半价折扣，建议直接选购标准正价月付/年付档位。"
	}
	return res, nil
}
