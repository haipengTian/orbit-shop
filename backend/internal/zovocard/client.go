package zovocard

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
)

const (
	ProdBaseURL    = "https://zovocard.com/openapi/v1"
	SandboxBaseURL = "https://sandbox.zovocard.com/openapi/v1"
)

var (
	ErrNotConfigured = errors.New("ZovoCard API 密钥尚未配置")
)

type StoredConfig struct {
	Enabled             bool   `json:"enabled"`
	ActiveEnv           string `json:"active_env"` // sandbox | production
	SandboxAppID        string `json:"sandbox_app_id"`
	SandboxAPIKey       string `json:"sandbox_api_key"`
	SandboxWebhookSec   string `json:"sandbox_webhook_secret"`
	ProdAppID           string `json:"prod_app_id"`
	ProdAPIKey          string `json:"prod_api_key"`
	ProdWebhookSec      string `json:"prod_webhook_secret"`
	ProxyURL            string `json:"proxy_url"`
	DefaultFirstName    string `json:"default_first_name"`
	DefaultLastName     string `json:"default_last_name"`
}

func (c StoredConfig) EffectiveEnv() string {
	if strings.ToLower(strings.TrimSpace(c.ActiveEnv)) == "production" {
		return "production"
	}
	return "sandbox"
}

func (c StoredConfig) EffectiveBaseURL() string {
	if c.EffectiveEnv() == "production" {
		return ProdBaseURL
	}
	return SandboxBaseURL
}

func (c StoredConfig) EffectiveAPIKey() string {
	if c.EffectiveEnv() == "production" {
		return strings.TrimSpace(c.ProdAPIKey)
	}
	return strings.TrimSpace(c.SandboxAPIKey)
}

func (c StoredConfig) EffectiveAppID() string {
	if c.EffectiveEnv() == "production" {
		return strings.TrimSpace(c.ProdAppID)
	}
	return strings.TrimSpace(c.SandboxAppID)
}

func (c StoredConfig) EffectiveWebhookSecret() string {
	if c.EffectiveEnv() == "production" {
		return strings.TrimSpace(c.ProdWebhookSec)
	}
	return strings.TrimSpace(c.SandboxWebhookSec)
}

func (c StoredConfig) EffectiveCardholder() (string, string) {
	fn := strings.TrimSpace(c.DefaultFirstName)
	ln := strings.TrimSpace(c.DefaultLastName)
	if fn == "" {
		fn = "Alex"
	}
	if ln == "" {
		ln = "Chen"
	}
	return fn, ln
}

type Envelope struct {
	Code      int             `json:"code"`
	ErrorCode string          `json:"error_code,omitempty"`
	Msg       string          `json:"msg"`
	Data      json.RawMessage `json:"data"`
}

type APIResponse struct {
	HTTPStatus         int
	Envelope           *Envelope
	IdempotentReplayed bool
}

type APIError struct {
	HTTPStatus int
	Code       int
	ErrorCode  string
	Message    string
	Data       json.RawMessage
}

func (e *APIError) Error() string {
	if e.ErrorCode != "" {
		return fmt.Sprintf("zovocard error (http=%d, code=%d, err=%s): %s", e.HTTPStatus, e.Code, e.ErrorCode, e.Message)
	}
	return fmt.Sprintf("zovocard error (http=%d, code=%d): %s", e.HTTPStatus, e.Code, e.Message)
}

type cacheEntry struct {
	data      json.RawMessage
	expiresAt time.Time
}

// Client is a dynamic, thread-safe ZovoCard OpenAPI V1 client supporting instant Sandbox <-> Production switching.
type Client struct {
	mu           sync.RWMutex
	cfg          StoredConfig
	overrideBase string // optional, used by unit tests
	httpClient   *http.Client
	cacheMu      sync.RWMutex
	cache        map[string]cacheEntry
}

func NewClient(initial StoredConfig) *Client {
	c := &Client{
		cfg:   initial,
		cache: make(map[string]cacheEntry),
	}
	c.rebuildHTTPClientLocked()
	return c
}

func (c *Client) SetOverrideBaseURL(base string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.overrideBase = strings.TrimRight(strings.TrimSpace(base), "/")
}

func (c *Client) UpdateConfig(next StoredConfig) {
	c.mu.Lock()
	c.cfg = next
	c.rebuildHTTPClientLocked()
	c.mu.Unlock()

	c.cacheMu.Lock()
	c.cache = make(map[string]cacheEntry)
	c.cacheMu.Unlock()
}

func (c *Client) Config() StoredConfig {
	c.mu.RLock()
	defer c.mu.RUnlock()
	return c.cfg
}

func (c *Client) ActiveEnv() string {
	return c.Config().EffectiveEnv()
}

func (c *Client) IsConfigured() bool {
	cfg := c.Config()
	return cfg.Enabled && cfg.EffectiveAPIKey() != ""
}

func (c *Client) rebuildHTTPClientLocked() {
	transport := http.DefaultTransport.(*http.Transport).Clone()
	transport.Proxy = http.ProxyFromEnvironment
	if proxyRaw := strings.TrimSpace(c.cfg.ProxyURL); proxyRaw != "" {
		if parsed, err := url.Parse(proxyRaw); err == nil {
			transport.Proxy = http.ProxyURL(parsed)
		}
	}
	c.httpClient = &http.Client{
		Timeout:   45 * time.Second,
		Transport: transport,
	}
}

func (c *Client) baseURL() string {
	c.mu.RLock()
	defer c.mu.RUnlock()
	if c.overrideBase != "" {
		return c.overrideBase
	}
	return c.cfg.EffectiveBaseURL()
}

func (c *Client) Do(ctx context.Context, method, path string, query url.Values, payload any, idempotencyKey string, timeout time.Duration, out any) (*APIResponse, error) {
	c.mu.RLock()
	cfg := c.cfg
	httpCli := c.httpClient
	base := c.overrideBase
	c.mu.RUnlock()

	if base == "" {
		base = cfg.EffectiveBaseURL()
	}
	apiKey := cfg.EffectiveAPIKey()
	if !cfg.Enabled || apiKey == "" {
		return nil, ErrNotConfigured
	}

	fullURL := base + path
	if len(query) > 0 {
		fullURL += "?" + query.Encode()
	}

	var bodyReader io.Reader
	if payload != nil {
		raw, err := json.Marshal(payload)
		if err != nil {
			return nil, fmt.Errorf("marshal zovocard request: %w", err)
		}
		bodyReader = bytes.NewReader(raw)
	}

	if timeout > 0 {
		var cancel context.CancelFunc
		ctx, cancel = context.WithTimeout(ctx, timeout)
		defer cancel()
	}

	req, err := http.NewRequestWithContext(ctx, method, fullURL, bodyReader)
	if err != nil {
		return nil, err
	}
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "OrbitShop-ZovoCard/1.0")
	req.Header.Set("X-API-Key", apiKey)
	if appID := cfg.EffectiveAppID(); appID != "" {
		req.Header.Set("X-App-Id", appID)
	}
	if payload != nil {
		req.Header.Set("Content-Type", "application/json")
	}
	if strings.TrimSpace(idempotencyKey) != "" {
		req.Header.Set("Idempotency-Key", strings.TrimSpace(idempotencyKey))
	}

	resp, err := httpCli.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	respBytes, err := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
	if err != nil {
		return &APIResponse{HTTPStatus: resp.StatusCode}, err
	}

	apiResp := &APIResponse{
		HTTPStatus:         resp.StatusCode,
		IdempotentReplayed: strings.EqualFold(resp.Header.Get("Idempotent-Replayed"), "true"),
	}

	trimmed := bytes.TrimSpace(respBytes)
	if len(trimmed) == 0 {
		if resp.StatusCode >= 200 && resp.StatusCode < 300 {
			return apiResp, nil
		}
		return apiResp, &APIError{HTTPStatus: resp.StatusCode, Message: "empty response body"}
	}
	if trimmed[0] == '<' {
		return apiResp, fmt.Errorf("ZovoCard 返回 HTTP %d HTML 页面（可能触发 WAF 或网络限制）", resp.StatusCode)
	}

	var env Envelope
	if err := json.Unmarshal(trimmed, &env); err != nil {
		return apiResp, fmt.Errorf("decode zovocard response (http=%d): %w", resp.StatusCode, err)
	}
	apiResp.Envelope = &env

	// HTTP 200 and 202 with code == 0 are valid non-error envelopes (202 = async accepted)
	if (resp.StatusCode != http.StatusOK && resp.StatusCode != http.StatusAccepted && resp.StatusCode != http.StatusCreated) || env.Code != 0 {
		return apiResp, &APIError{
			HTTPStatus: resp.StatusCode,
			Code:       env.Code,
			ErrorCode:  env.ErrorCode,
			Message:    env.Msg,
			Data:       env.Data,
		}
	}

	if out != nil && len(env.Data) > 0 && string(env.Data) != "null" {
		if err := json.Unmarshal(env.Data, out); err != nil {
			return apiResp, fmt.Errorf("decode zovocard data: %w", err)
		}
	}
	return apiResp, nil
}

// DoCachedGET caches read-only GET responses (like /pricing/gpt and /fx/*) in memory for ttl.
func (c *Client) DoCachedGET(ctx context.Context, path string, query url.Values, ttl time.Duration) (json.RawMessage, error) {
	cacheKey := c.ActiveEnv() + ":" + path + "?" + query.Encode()
	now := time.Now()
	c.cacheMu.RLock()
	if entry, ok := c.cache[cacheKey]; ok && entry.expiresAt.After(now) {
		c.cacheMu.RUnlock()
		return entry.data, nil
	}
	c.cacheMu.RUnlock()

	var raw json.RawMessage
	if _, err := c.Do(ctx, http.MethodGet, path, query, nil, "", 25*time.Second, &raw); err != nil {
		return nil, err
	}

	c.cacheMu.Lock()
	c.cache[cacheKey] = cacheEntry{data: raw, expiresAt: now.Add(ttl)}
	c.cacheMu.Unlock()
	return raw, nil
}

// VerifyWebhookSignature validates ZovoCard's X-Signature header (lowercase hex HMAC-SHA256 of raw bytes).
func VerifyWebhookSignature(secret string, rawBody []byte, signature string) bool {
	secret = strings.TrimSpace(secret)
	sig := strings.ToLower(strings.TrimSpace(signature))
	if secret == "" || sig == "" {
		return false
	}
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write(rawBody)
	expected := hex.EncodeToString(mac.Sum(nil))
	return hmac.Equal([]byte(expected), []byte(sig))
}
