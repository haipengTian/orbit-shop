package handler

import (
	"crypto/sha256"
	"encoding/hex"
	"net/url"
	"sort"
	"strconv"
	"strings"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"orbit-shop/backend/internal/model"
)

type AnalyticsHandler struct {
	db *gorm.DB
}

func NewAnalyticsHandler(db *gorm.DB) *AnalyticsHandler {
	return &AnalyticsHandler{db: db}
}

func parseUserAgent(ua string) (deviceType, osName, browser string) {
	lower := strings.ToLower(ua)
	if ua == "" {
		return "desktop", "Unknown", "Unknown"
	}

	// Bot detection
	botKeywords := []string{"bot", "spider", "crawler", "curl/", "wget/", "python-requests", "headlesschrome", "lighthouse", "uptime", "monitor", "slurp", "yandex", "bingpreview", "facebookexternalhit"}
	for _, kw := range botKeywords {
		if strings.Contains(lower, kw) {
			return "bot", "Bot", "Bot"
		}
	}

	// Device & OS
	switch {
	case strings.Contains(lower, "ipad") || (strings.Contains(lower, "android") && !strings.Contains(lower, "mobile")):
		deviceType = "tablet"
	case strings.Contains(lower, "mobile") || strings.Contains(lower, "iphone") || strings.Contains(lower, "ipod") || strings.Contains(lower, "android"):
		deviceType = "mobile"
	default:
		deviceType = "desktop"
	}

	switch {
	case strings.Contains(lower, "iphone") || strings.Contains(lower, "ipad") || strings.Contains(lower, "ipod"):
		osName = "iOS"
	case strings.Contains(lower, "android"):
		osName = "Android"
	case strings.Contains(lower, "windows"):
		osName = "Windows"
	case strings.Contains(lower, "mac os x") || strings.Contains(lower, "macintosh"):
		osName = "macOS"
	case strings.Contains(lower, "linux"):
		osName = "Linux"
	default:
		osName = "Other"
	}

	// Browser
	switch {
	case strings.Contains(lower, "micromessenger"):
		browser = "WeChat"
	case strings.Contains(lower, "edg/") || strings.Contains(lower, "edge/"):
		browser = "Edge"
	case strings.Contains(lower, "firefox/"):
		browser = "Firefox"
	case strings.Contains(lower, "opr/") || strings.Contains(lower, "opera"):
		browser = "Opera"
	case strings.Contains(lower, "chrome/") || strings.Contains(lower, "crios/"):
		browser = "Chrome"
	case strings.Contains(lower, "safari/"):
		browser = "Safari"
	default:
		browser = "Other"
	}

	return deviceType, osName, browser
}

func extractRefDomain(rawRef, currentHost string) string {
	rawRef = strings.TrimSpace(rawRef)
	if rawRef == "" {
		return "直接访问"
	}
	u, err := url.Parse(rawRef)
	if err != nil || u.Host == "" {
		return "直接访问"
	}
	refHost := strings.ToLower(u.Hostname())
	curHost := strings.ToLower(strings.Split(currentHost, ":")[0])
	if refHost == "" || (curHost != "" && refHost == curHost) {
		return "直接访问"
	}
	return refHost
}

func cleanTrackPath(raw string) string {
	p := strings.TrimSpace(raw)
	if p == "" {
		return "/"
	}
	if !strings.HasPrefix(p, "/") {
		p = "/" + p
	}
	// Strip query string & fragment to avoid logging tokens/codes in analytics paths
	if idx := strings.IndexAny(p, "?#"); idx >= 0 {
		p = p[:idx]
	}
	if len(p) > 250 {
		p = p[:250]
	}
	return p
}

func (h *AnalyticsHandler) TrackVisit(c *gin.Context) {
	var req struct {
		Path      string `json:"path"`
		Title     string `json:"title"`
		Referrer  string `json:"referrer"`
		VisitorID string `json:"visitor_id"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		okJSON(c, gin.H{"ok": false})
		return
	}

	cleanPath := cleanTrackPath(req.Path)
	// Never track admin portal internal views
	if strings.HasPrefix(cleanPath, "/admin") || strings.HasPrefix(cleanPath, "/api/") {
		okJSON(c, gin.H{"ok": true, "ignored": true})
		return
	}

	ua := strings.TrimSpace(c.GetHeader("User-Agent"))
	if len(ua) > 250 {
		ua = ua[:250]
	}
	ip := strings.TrimSpace(c.ClientIP())
	vid := strings.TrimSpace(req.VisitorID)
	if len(vid) < 6 || len(vid) > 64 {
		// Fallback deterministic visitor hash from IP + UA + day
		sum := sha256.Sum256([]byte(ip + "|" + ua))
		vid = "ip-" + hex.EncodeToString(sum[:8])
	}

	// Deduplicate accidental React double-mount within 2 seconds
	var recentCount int64
	h.db.Model(&model.PageVisit{}).
		Where("visitor_id = ? AND path = ? AND created_at > ?", vid, cleanPath, time.Now().UTC().Add(-2*time.Second)).
		Count(&recentCount)
	if recentCount > 0 {
		okJSON(c, gin.H{"ok": true, "dedup": true})
		return
	}

	device, osName, browser := parseUserAgent(ua)
	ref := strings.TrimSpace(req.Referrer)
	if len(ref) > 250 {
		ref = ref[:250]
	}
	refDomain := extractRefDomain(ref, c.Request.Host)
	title := strings.TrimSpace(req.Title)
	if len(title) > 120 {
		title = title[:120]
	}

	visit := model.PageVisit{
		VisitorID:  vid,
		Path:       cleanPath,
		PageTitle:  title,
		Referrer:   ref,
		RefDomain:  refDomain,
		ClientIP:   ip,
		DeviceType: device,
		OS:         osName,
		Browser:    browser,
		UserAgent:  ua,
	}
	_ = h.db.Create(&visit).Error
	okJSON(c, gin.H{"ok": true})
}

func (h *AnalyticsHandler) GetAnalytics(c *gin.Context) {
	days, _ := strconv.Atoi(c.DefaultQuery("days", "7"))
	if days < 1 {
		days = 7
	}
	if days > 90 {
		days = 90
	}
	includeBots := c.Query("include_bots") == "1"
	search := strings.TrimSpace(c.Query("search"))

	// Use Asia/Shanghai (+08:00) for human-intuitive "Today" & daily trend buckets
	loc := time.FixedZone("CST", 8*3600)
	nowLocal := time.Now().In(loc)
	todayStartLocal := time.Date(nowLocal.Year(), nowLocal.Month(), nowLocal.Day(), 0, 0, 0, 0, loc)
	yesterdayStartLocal := todayStartLocal.AddDate(0, 0, -1)
	periodStartLocal := todayStartLocal.AddDate(0, 0, -(days - 1))

	yesterdayStartUTC := yesterdayStartLocal.UTC()
	periodStartUTC := periodStartLocal.UTC()
	onlineCutoffUTC := time.Now().UTC().Add(-15 * time.Minute)

	baseQuery := func() *gorm.DB {
		q := h.db.Model(&model.PageVisit{})
		if !includeBots {
			q = q.Where("device_type != ?", "bot")
		}
		return q
	}

	var totalPV, totalUV, online15m int64
	baseQuery().Count(&totalPV)
	baseQuery().Distinct("visitor_id").Count(&totalUV)
	baseQuery().Where("created_at >= ?", onlineCutoffUTC).Distinct("visitor_id").Count(&online15m)

	// Load all visits inside period (and at least yesterday) for fast in-memory aggregation across SQLite & Postgres
	fetchSince := periodStartUTC
	if yesterdayStartUTC.Before(fetchSince) {
		fetchSince = yesterdayStartUTC
	}
	var periodVisits []model.PageVisit
	baseQuery().Where("created_at >= ?", fetchSince).Order("id DESC").Limit(50000).Find(&periodVisits)

	todayKey := todayStartLocal.Format("2006-01-02")
	yesterdayKey := yesterdayStartLocal.Format("2006-01-02")

	type bucketAgg struct {
		pv  int64
		uvs map[string]struct{}
	}
	dayMap := map[string]*bucketAgg{}
	pageMap := map[string]*bucketAgg{}
	refMap := map[string]*bucketAgg{}
	deviceCounts := map[string]int64{}
	browserCounts := map[string]int64{}

	addAgg := func(m map[string]*bucketAgg, key, vid string) {
		b, ok := m[key]
		if !ok {
			b = &bucketAgg{uvs: map[string]struct{}{}}
			m[key] = b
		}
		b.pv++
		b.uvs[vid] = struct{}{}
	}

	var todayPV, yesterdayPV, periodPV int64
	todayUVs := map[string]struct{}{}
	yesterdayUVs := map[string]struct{}{}
	periodUVs := map[string]struct{}{}

	for _, v := range periodVisits {
		localDate := v.CreatedAt.In(loc).Format("2006-01-02")
		if localDate == todayKey {
			todayPV++
			todayUVs[v.VisitorID] = struct{}{}
		}
		if localDate == yesterdayKey {
			yesterdayPV++
			yesterdayUVs[v.VisitorID] = struct{}{}
		}
		if !v.CreatedAt.Before(periodStartUTC) {
			periodPV++
			periodUVs[v.VisitorID] = struct{}{}
			addAgg(dayMap, localDate, v.VisitorID)
			addAgg(pageMap, v.Path, v.VisitorID)
			refKey := v.RefDomain
			if refKey == "" {
				refKey = "直接访问"
			}
			addAgg(refMap, refKey, v.VisitorID)
			deviceCounts[v.DeviceType]++
			browserCounts[v.Browser]++
		}
	}

	// Build contiguous daily trend
	type trendPoint struct {
		Date string `json:"date"`
		PV   int64  `json:"pv"`
		UV   int64  `json:"uv"`
	}
	trend := make([]trendPoint, 0, days)
	for i := 0; i < days; i++ {
		d := periodStartLocal.AddDate(0, 0, i).Format("2006-01-02")
		var pv, uv int64
		if b, ok := dayMap[d]; ok {
			pv = b.pv
			uv = int64(len(b.uvs))
		}
		trend = append(trend, trendPoint{Date: d[5:], PV: pv, UV: uv})
	}

	type rankItem struct {
		Key string `json:"key"`
		PV  int64  `json:"pv"`
		UV  int64  `json:"uv"`
	}
	toTopList := func(m map[string]*bucketAgg, limit int) []rankItem {
		arr := make([]rankItem, 0, len(m))
		for k, b := range m {
			arr = append(arr, rankItem{Key: k, PV: b.pv, UV: int64(len(b.uvs))})
		}
		sort.Slice(arr, func(i, j int) bool {
			if arr[i].PV == arr[j].PV {
				return arr[i].UV > arr[j].UV
			}
			return arr[i].PV > arr[j].PV
		})
		if len(arr) > limit {
			arr = arr[:limit]
		}
		return arr
	}

	type distItem struct {
		Name  string `json:"name"`
		Count int64  `json:"count"`
	}
	toDist := func(m map[string]int64) []distItem {
		arr := make([]distItem, 0, len(m))
		for k, v := range m {
			if k == "" {
				k = "Unknown"
			}
			arr = append(arr, distItem{Name: k, Count: v})
		}
		sort.Slice(arr, func(i, j int) bool { return arr[i].Count > arr[j].Count })
		return arr
	}

	// Period paid/delivered orders for conversion rate reference
	var periodOrders int64
	h.db.Model(&model.ShopOrder{}).
		Where("created_at >= ? AND status IN ?", periodStartUTC, []string{"paid", "delivered"}).
		Count(&periodOrders)

	var convRate float64
	if len(periodUVs) > 0 {
		convRate = float64(periodOrders) / float64(len(periodUVs)) * 100.0
	}

	// Recent visits table (latest 100, searchable)
	recQ := baseQuery()
	if search != "" {
		like := "%" + search + "%"
		recQ = recQ.Where("client_ip LIKE ? OR path LIKE ? OR ref_domain LIKE ? OR browser LIKE ? OR os LIKE ?", like, like, like, like, like)
	}
	var recent []model.PageVisit
	recQ.Order("id DESC").Limit(100).Find(&recent)

	okJSON(c, gin.H{
		"days": days,
		"summary": gin.H{
			"online_15m":      online15m,
			"today_pv":        todayPV,
			"today_uv":        int64(len(todayUVs)),
			"yesterday_pv":    yesterdayPV,
			"yesterday_uv":    int64(len(yesterdayUVs)),
			"period_pv":       periodPV,
			"period_uv":       int64(len(periodUVs)),
			"total_pv":        totalPV,
			"total_uv":        totalUV,
			"period_orders":   periodOrders,
			"conversion_rate": strconv.FormatFloat(convRate, 'f', 2, 64),
		},
		"trend":         trend,
		"top_pages":     toTopList(pageMap, 12),
		"top_referrers": toTopList(refMap, 12),
		"devices":       toDist(deviceCounts),
		"browsers":      toDist(browserCounts),
		"recent":        recent,
	})
}

func (h *AnalyticsHandler) PruneAnalytics(c *gin.Context) {
	keepDays, _ := strconv.Atoi(c.DefaultQuery("keep_days", "30"))
	if keepDays < 1 {
		keepDays = 30
	}
	cutoff := time.Now().UTC().AddDate(0, 0, -keepDays)
	res := h.db.Where("created_at < ?", cutoff).Delete(&model.PageVisit{})
	writeAuditLog(h.db, c, "analytics.prune", "page_visit", strconv.Itoa(keepDays), gin.H{"deleted": res.RowsAffected})
	okJSON(c, gin.H{"deleted": res.RowsAffected, "keep_days": keepDays})
}
