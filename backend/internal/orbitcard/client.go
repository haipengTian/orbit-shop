package orbitcard

import (
	"bytes"
	"context"
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"
)

const (
	CanonicalVersion = "ORBITCARD-HMAC-SHA256-V1"
	DefaultBaseURL   = "https://orbitcard.cc"
)

var (
	ErrNotConfigured = errors.New("orbitcard api credentials are not configured")
)

type Config struct {
	BaseURL   string
	APIKey    string
	APISecret string
	ProxyURL  string
	Timeout   time.Duration
}

type Client struct {
	baseURL    string
	host       string
	apiKey     string
	apiSecret  string
	httpClient *http.Client
	nowFunc    func() time.Time
	nonceFunc  func() (string, error)
}

type Envelope struct {
	Code    int             `json:"code"`
	Msg     string          `json:"msg"`
	Message string          `json:"message,omitempty"`
	Data    json.RawMessage `json:"data"`
}

func (e *Envelope) DisplayMessage() string {
	if strings.TrimSpace(e.Message) != "" {
		return e.Message
	}
	return e.Msg
}

type APIResponse struct {
	HTTPStatus        int
	Envelope          *Envelope
	RetryAfterSeconds int
	RequestID         string
}

type APIError struct {
	HTTPStatus        int
	Code              int
	Message           string
	RetryAfterSeconds int
	Data              json.RawMessage
}

func (e *APIError) Error() string {
	return fmt.Sprintf("orbitcard api error (http=%d, code=%d): %s", e.HTTPStatus, e.Code, e.Message)
}

func NewClient(cfg Config) (*Client, error) {
	base := strings.TrimSpace(cfg.BaseURL)
	if base == "" {
		base = DefaultBaseURL
	}
	base = strings.TrimRight(base, "/")
	parsed, err := url.Parse(base)
	if err != nil || parsed.Host == "" {
		return nil, fmt.Errorf("invalid orbitcard base url: %q", cfg.BaseURL)
	}
	timeout := cfg.Timeout
	if timeout <= 0 {
		timeout = 35 * time.Second
	}
	transport := http.DefaultTransport.(*http.Transport).Clone()
	transport.Proxy = http.ProxyFromEnvironment
	if proxyRaw := strings.TrimSpace(cfg.ProxyURL); proxyRaw != "" {
		proxyParsed, pErr := url.Parse(proxyRaw)
		if pErr != nil {
			return nil, fmt.Errorf("invalid orbitcard proxy url: %w", pErr)
		}
		transport.Proxy = http.ProxyURL(proxyParsed)
	}
	return &Client{
		baseURL:   base,
		host:      parsed.Host,
		apiKey:    strings.TrimSpace(cfg.APIKey),
		apiSecret: strings.TrimSpace(cfg.APISecret),
		httpClient: &http.Client{
			Timeout:   timeout,
			Transport: transport,
		},
		nowFunc:   func() time.Time { return time.Now().UTC() },
		nonceFunc: GenerateNonce,
	}, nil
}

func (c *Client) IsConfigured() bool {
	return c != nil && c.apiKey != "" && c.apiSecret != ""
}

func (c *Client) BaseURL() string {
	if c == nil {
		return DefaultBaseURL
	}
	return c.baseURL
}

// GenerateNonce creates a 32-char URL-safe random string (within 16-128 chars).
func GenerateNonce() (string, error) {
	buf := make([]byte, 24)
	if _, err := rand.Read(buf); err != nil {
		return "", err
	}
	return base64.RawURLEncoding.EncodeToString(buf), nil
}

// BuildCanonicalRequest builds the exact 10-line canonical request string without trailing newline.
func BuildCanonicalRequest(apiKey, timestamp, nonce, method, host, path, query string, rawBody []byte, idempotencyKey string) string {
	sum := sha256.Sum256(rawBody)
	bodyHash := hex.EncodeToString(sum[:])
	lines := []string{
		CanonicalVersion,
		apiKey,
		timestamp,
		nonce,
		strings.ToUpper(method),
		host,
		path,
		query,
		bodyHash,
		idempotencyKey,
	}
	return strings.Join(lines, "\n")
}

// Sign computes lowercase hex HMAC-SHA256 of the canonical request.
func Sign(secret, canonical string) string {
	mac := hmac.New(sha256.New, []byte(secret))
	mac.Write([]byte(canonical))
	return hex.EncodeToString(mac.Sum(nil))
}

// DoRaw sends exact rawBody bytes over POST with strict Orbitcard HMAC-SHA256 signing.
// It never re-marshals rawBody after signing and never logs secrets or bodies.
func (c *Client) DoRaw(ctx context.Context, path string, rawBody []byte, idempotencyKey string, timeout time.Duration) (*APIResponse, error) {
	if !c.IsConfigured() {
		return nil, ErrNotConfigured
	}
	if len(rawBody) == 0 {
		rawBody = []byte("{}")
	}

	ts := strconv.FormatInt(c.nowFunc().Unix(), 10)
	nonce, err := c.nonceFunc()
	if err != nil {
		return nil, fmt.Errorf("generate nonce: %w", err)
	}

	canonical := BuildCanonicalRequest(c.apiKey, ts, nonce, http.MethodPost, c.host, path, "", rawBody, idempotencyKey)
	sig := Sign(c.apiSecret, canonical)

	if timeout > 0 {
		var cancel context.CancelFunc
		ctx, cancel = context.WithTimeout(ctx, timeout)
		defer cancel()
	}

	req, err := http.NewRequestWithContext(ctx, http.MethodPost, c.baseURL+path, bytes.NewReader(rawBody))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Accept", "application/json")
	req.Header.Set("User-Agent", "OrbitShop-Server/1.0")
	req.Header.Set("X-API-Key", c.apiKey)
	req.Header.Set("X-Timestamp", ts)
	req.Header.Set("X-Nonce", nonce)
	req.Header.Set("X-Signature", sig)
	if idempotencyKey != "" {
		req.Header.Set("Idempotency-Key", idempotencyKey)
	}

	resp, err := c.httpClient.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()

	// Cap response read to 8 MiB for safety
	respBytes, err := io.ReadAll(io.LimitReader(resp.Body, 8<<20))
	if err != nil {
		return &APIResponse{HTTPStatus: resp.StatusCode}, err
	}

	apiResp := &APIResponse{
		HTTPStatus: resp.StatusCode,
		RequestID:  resp.Header.Get("X-Request-Id"),
	}
	if ra := strings.TrimSpace(resp.Header.Get("Retry-After")); ra != "" {
		if secs, convErr := strconv.Atoi(ra); convErr == nil && secs > 0 {
			apiResp.RetryAfterSeconds = secs
		}
	}

	var env Envelope
	trimmed := bytes.TrimSpace(respBytes)
	if len(trimmed) > 0 {
		if trimmed[0] == '<' {
			return apiResp, fmt.Errorf("上游返回 HTTP %d HTML 页面（可能触发 Cloudflare 地区/WAF 限制或需配置出口代理 ORBITCARD_PROXY_URL / IP 白名单）", resp.StatusCode)
		}
		if jsonErr := json.Unmarshal(trimmed, &env); jsonErr != nil {
			return apiResp, fmt.Errorf("decode orbitcard response (http=%d): %w", resp.StatusCode, jsonErr)
		}
		apiResp.Envelope = &env
	}

	return apiResp, nil
}

// DoJSON marshals payload to JSON and invokes DoRaw, validating HTTP 200/201 and code == 0.
func (c *Client) DoJSON(ctx context.Context, path string, payload any, idempotencyKey string, timeout time.Duration, out any) (*APIResponse, error) {
	var rawBody []byte
	var err error
	if payload == nil {
		rawBody = []byte("{}")
	} else {
		rawBody, err = json.Marshal(payload)
		if err != nil {
			return nil, fmt.Errorf("marshal request: %w", err)
		}
	}

	resp, err := c.DoRaw(ctx, path, rawBody, idempotencyKey, timeout)
	if err != nil {
		return resp, err
	}
	if resp.Envelope == nil {
		return resp, &APIError{
			HTTPStatus:        resp.HTTPStatus,
			Message:           "empty response envelope",
			RetryAfterSeconds: resp.RetryAfterSeconds,
		}
	}
	if (resp.HTTPStatus != http.StatusOK && resp.HTTPStatus != http.StatusCreated) || resp.Envelope.Code != 0 {
		return resp, &APIError{
			HTTPStatus:        resp.HTTPStatus,
			Code:              resp.Envelope.Code,
			Message:           resp.Envelope.DisplayMessage(),
			RetryAfterSeconds: resp.RetryAfterSeconds,
			Data:              resp.Envelope.Data,
		}
	}
	if out != nil && len(resp.Envelope.Data) > 0 && string(resp.Envelope.Data) != "null" {
		if err := json.Unmarshal(resp.Envelope.Data, out); err != nil {
			return resp, fmt.Errorf("decode data field: %w", err)
		}
	}
	return resp, nil
}
