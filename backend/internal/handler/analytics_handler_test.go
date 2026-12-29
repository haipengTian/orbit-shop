package handler

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"testing"

	"github.com/gin-gonic/gin"

	"orbit-shop/backend/internal/config"
	"orbit-shop/backend/internal/model"
)

func TestParseUserAgentAndReferrer(t *testing.T) {
	dev, osName, br := parseUserAgent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36")
	if dev != "desktop" || osName != "Windows" || br != "Chrome" {
		t.Fatalf("unexpected desktop UA parse: %s/%s/%s", dev, osName, br)
	}
	dev, osName, br = parseUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 MicroMessenger/8.0.50")
	if dev != "mobile" || osName != "iOS" || br != "WeChat" {
		t.Fatalf("unexpected mobile WeChat UA parse: %s/%s/%s", dev, osName, br)
	}
	dev, _, _ = parseUserAgent("Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)")
	if dev != "bot" {
		t.Fatalf("expected bot device type, got %s", dev)
	}

	if got := extractRefDomain("https://linux.do/t/topic/12345", "ai.thpvip.com"); got != "linux.do" {
		t.Fatalf("expected linux.do, got %s", got)
	}
	if got := extractRefDomain("https://ai.thpvip.com/products/gpt-plus", "ai.thpvip.com"); got != "直接访问" {
		t.Fatalf("expected same-host referrer to normalize to 直接访问, got %s", got)
	}
	if got := cleanTrackPath("/redeem?cdk=SECRET-123"); got != "/redeem" {
		t.Fatalf("expected query params stripped from tracked path, got %s", got)
	}
}

func TestAnalyticsTrackAndSummary(t *testing.T) {
	gin.SetMode(gin.TestMode)
	cfg := &config.Config{
		AppEnv:            "development",
		DBDriver:          "sqlite",
		DBDSN:             ":memory:",
		MasterKey:         "test-master-key-1234567890",
		AdminInitUsername: "admin",
		AdminInitPassword: "Admin@123456",
	}
	db, err := model.InitDB(cfg)
	if err != nil {
		t.Fatalf("init db: %v", err)
	}
	ah := NewAnalyticsHandler(db)
	r := gin.New()
	r.POST("/track", ah.TrackVisit)
	r.GET("/analytics", ah.GetAnalytics)

	// Visit 1: visitor A from linux.do
	req1 := httptest.NewRequest(http.MethodPost, "/track", bytes.NewBufferString(`{"path":"/","title":"瓜皮发卡","referrer":"https://linux.do/t/123","visitor_id":"vid-aaa-111"}`))
	req1.Header.Set("Content-Type", "application/json")
	req1.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0")
	w1 := httptest.NewRecorder()
	r.ServeHTTP(w1, req1)
	if w1.Code != http.StatusOK {
		t.Fatalf("track 1 failed: %d", w1.Code)
	}

	// Visit 2: visitor A visits product page (same UV, +1 PV)
	req2 := httptest.NewRequest(http.MethodPost, "/track", bytes.NewBufferString(`{"path":"/products/gpt-plus-ph?buy=1","title":"GPT Plus","referrer":"https://ai.thpvip.com/","visitor_id":"vid-aaa-111"}`))
	req2.Header.Set("Content-Type", "application/json")
	req2.Header.Set("User-Agent", "Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0.0.0")
	w2 := httptest.NewRecorder()
	r.ServeHTTP(w2, req2)

	// Visit 3: bot visit (excluded by default)
	req3 := httptest.NewRequest(http.MethodPost, "/track", bytes.NewBufferString(`{"path":"/","visitor_id":"vid-bot-999"}`))
	req3.Header.Set("Content-Type", "application/json")
	req3.Header.Set("User-Agent", "Googlebot/2.1")
	w3 := httptest.NewRecorder()
	r.ServeHTTP(w3, req3)

	// Fetch summary
	wAgg := httptest.NewRecorder()
	r.ServeHTTP(wAgg, httptest.NewRequest(http.MethodGet, "/analytics?days=7", nil))
	if wAgg.Code != http.StatusOK {
		t.Fatalf("analytics failed: %d %s", wAgg.Code, wAgg.Body.String())
	}
	body := wAgg.Body.String()
	if !bytes.Contains([]byte(body), []byte(`"today_pv":2`)) || !bytes.Contains([]byte(body), []byte(`"today_uv":1`)) || !bytes.Contains([]byte(body), []byte(`"linux.do"`)) {
		t.Fatalf("unexpected analytics summary payload: %s", body)
	}
}
