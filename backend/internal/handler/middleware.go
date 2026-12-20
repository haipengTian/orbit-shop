package handler

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"orbit-shop/backend/internal/config"
	"orbit-shop/backend/internal/model"
)

const (
	AdminCookieName = "orbit_admin_session"
	CtxAdminUserKey = "admin_user"
)

func okJSON(c *gin.Context, data any) {
	c.JSON(http.StatusOK, gin.H{"code": 0, "msg": "ok", "data": data})
}

func errJSON(c *gin.Context, httpStatus int, msg string) {
	c.JSON(httpStatus, gin.H{"code": httpStatus, "msg": msg, "data": nil})
}

func NoStoreMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		c.Header("Cache-Control", "no-store, no-cache, must-revalidate, private")
		c.Header("Pragma", "no-cache")
		c.Next()
	}
}

func CORSMiddleware(allowedOrigins []string) gin.HandlerFunc {
	allowed := map[string]bool{}
	for _, o := range allowedOrigins {
		allowed[strings.TrimRight(o, "/")] = true
	}
	return func(c *gin.Context) {
		origin := strings.TrimRight(c.GetHeader("Origin"), "/")
		if origin != "" && allowed[origin] {
			c.Header("Access-Control-Allow-Origin", origin)
			c.Header("Access-Control-Allow-Credentials", "true")
			c.Header("Access-Control-Allow-Headers", "Content-Type, Authorization, X-Requested-With")
			c.Header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS")
		}
		if c.Request.Method == http.MethodOptions {
			c.AbortWithStatus(http.StatusNoContent)
			return
		}
		c.Next()
	}
}

// RateLimiter provides an in-memory fixed-window IP rate limiter.
type RateLimiter struct {
	mu      sync.Mutex
	buckets map[string]*bucket
	limit   int
	window  time.Duration
}

type bucket struct {
	count   int
	resetAt time.Time
}

func NewRateLimiter(limit int, window time.Duration) *RateLimiter {
	return &RateLimiter{
		buckets: make(map[string]*bucket),
		limit:   limit,
		window:  window,
	}
}

func (rl *RateLimiter) Middleware(scope string) gin.HandlerFunc {
	return func(c *gin.Context) {
		key := scope + ":" + c.ClientIP()
		now := time.Now()

		rl.mu.Lock()
		b, ok := rl.buckets[key]
		if !ok || now.After(b.resetAt) {
			b = &bucket{count: 0, resetAt: now.Add(rl.window)}
			rl.buckets[key] = b
		}
		b.count++
		exceeded := b.count > rl.limit
		rl.mu.Unlock()

		if exceeded {
			c.Header("Retry-After", "60")
			errJSON(c, http.StatusTooManyRequests, "请求过于频繁，请稍后再试")
			c.Abort()
			return
		}
		c.Next()
	}
}

func hashSessionToken(token string) string {
	sum := sha256.Sum256([]byte(token))
	return hex.EncodeToString(sum[:])
}

func AdminAuthMiddleware(db *gorm.DB, cfg *config.Config) gin.HandlerFunc {
	allowed := map[string]bool{}
	for _, o := range cfg.CORSAllowedOrigins {
		allowed[strings.TrimRight(o, "/")] = true
	}
	allowed[strings.TrimRight(cfg.AppBaseURL, "/")] = true

	return func(c *gin.Context) {
		// CSRF origin check for mutating requests
		if c.Request.Method != http.MethodGet && c.Request.Method != http.MethodHead && c.Request.Method != http.MethodOptions {
			origin := strings.TrimRight(c.GetHeader("Origin"), "/")
			if origin != "" && !allowed[origin] {
				errJSON(c, http.StatusForbidden, "非法请求来源")
				c.Abort()
				return
			}
		}

		token, err := c.Cookie(AdminCookieName)
		if err != nil || strings.TrimSpace(token) == "" {
			errJSON(c, http.StatusUnauthorized, "请先登录管理后台")
			c.Abort()
			return
		}

		var sess model.AdminSession
		if err := db.Where("token_hash = ? AND expires_at > ?", hashSessionToken(token), time.Now().UTC()).First(&sess).Error; err != nil {
			errJSON(c, http.StatusUnauthorized, "登录已过期，请重新登录")
			c.Abort()
			return
		}

		var user model.AdminUser
		if err := db.Where("id = ? AND disabled = ?", sess.AdminID, false).First(&user).Error; err != nil {
			errJSON(c, http.StatusUnauthorized, "管理员账号不可用")
			c.Abort()
			return
		}

		c.Set(CtxAdminUserKey, &user)
		c.Next()
	}
}

func currentAdmin(c *gin.Context) *model.AdminUser {
	if v, ok := c.Get(CtxAdminUserKey); ok {
		if u, ok := v.(*model.AdminUser); ok {
			return u
		}
	}
	return nil
}

func writeAuditLog(db *gorm.DB, c *gin.Context, action, targetType, targetID string, detail any) {
	u := currentAdmin(c)
	var actorID uint
	actorName := "system"
	if u != nil {
		actorID = u.ID
		actorName = u.Username
	}
	detailBytes, _ := json.Marshal(detail)
	_ = db.Create(&model.AuditLog{
		ActorID:    actorID,
		ActorName:  actorName,
		Action:     action,
		TargetType: targetType,
		TargetID:   targetID,
		ClientIP:   c.ClientIP(),
		DetailJSON: string(detailBytes),
	}).Error
}
