package zovocard

import (
	"context"
	"encoding/json"
	"net/url"
	"time"
)

const defaultFXCacheTTL = 10 * time.Minute

func (c *Client) GetGPTPricing(ctx context.Context, plan, country, bin string) (json.RawMessage, error) {
	q := url.Values{}
	if plan != "" {
		q.Set("plan", plan)
	}
	if country != "" {
		q.Set("country", country)
	}
	if bin != "" {
		q.Set("bin", bin)
	}
	return c.DoCachedGET(ctx, "/pricing/gpt", q, defaultFXCacheTTL)
}

func (c *Client) GetFXRates(ctx context.Context, currency string) (json.RawMessage, error) {
	q := url.Values{}
	if currency != "" {
		q.Set("currency", currency)
	}
	return c.DoCachedGET(ctx, "/fx/rates", q, defaultFXCacheTTL)
}

func (c *Client) GetFXIntraday(ctx context.Context, currency string) (json.RawMessage, error) {
	q := url.Values{}
	if currency != "" {
		q.Set("currency", currency)
	}
	return c.DoCachedGET(ctx, "/fx/intraday", q, 5*time.Minute)
}

func (c *Client) GetCardBinRates(ctx context.Context, bin, currency string) (json.RawMessage, error) {
	q := url.Values{}
	if bin != "" {
		q.Set("bin", bin)
	}
	if currency != "" {
		q.Set("currency", currency)
	}
	return c.DoCachedGET(ctx, "/fx/card-bins", q, defaultFXCacheTTL)
}
