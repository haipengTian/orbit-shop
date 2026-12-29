package handler

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"orbit-shop/backend/internal/config"
	"orbit-shop/backend/internal/notify"
	"orbit-shop/backend/internal/orbitcard"
	"orbit-shop/backend/internal/payment"
	"orbit-shop/backend/internal/service"
	"orbit-shop/backend/internal/zovocard"
)

func NewRouter(db *gorm.DB, cfg *config.Config, orbit *orbitcard.Client, zovo *zovocard.Client, payMgr *payment.Manager, shopSvc *service.ShopService, redeemSvc *service.RedeemService, notifyMgr *notify.Manager) *gin.Engine {
	if cfg.AppEnv == "production" {
		gin.SetMode(gin.ReleaseMode)
	}
	r := gin.New()
	_ = r.SetTrustedProxies([]string{"127.0.0.1", "::1", "10.0.0.0/8", "172.16.0.0/12", "192.168.0.0/16"})
	r.Use(gin.Recovery())
	r.Use(SecurityHeadersMiddleware(cfg.CookieSecure))
	r.Use(CORSMiddleware(cfg.CORSAllowedOrigins))

	// Limit request body size to 512 KiB (supports Gemini Google Cookie JSON up to 256 KiB)
	r.Use(func(c *gin.Context) {
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 512<<10)
		c.Next()
	})

	shopH := NewShopHandler(shopSvc, payMgr, notifyMgr)
	analyticsH := NewAnalyticsHandler(db)
	agentH := NewAgentHandler(db, cfg, shopSvc, payMgr)
	redeemH := NewRedeemHandler(db, cfg, redeemSvc, orbit, zovo)
	adminH := NewAdminHandler(db, cfg, orbit, zovo, shopSvc, redeemSvc, notifyMgr)
	zovoH := NewZovoHandler(db, cfg, zovo, redeemSvc)

	orderLimiter := NewRateLimiter(20, time.Minute)
	trackLimiter := NewRateLimiter(120, time.Minute)
	redeemLimiter := NewRateLimiter(12, time.Minute)
	loginLimiter := NewRateLimiter(10, time.Minute)

	api := r.Group("/api/v1")
	{
		api.GET("/health", func(c *gin.Context) {
			okJSON(c, gin.H{
				"status":           "ok",
				"orbit_configured": orbit.IsConfigured(),
				"zovo_configured":  zovo != nil && zovo.IsConfigured(),
				"zovo_env":         func() string { if zovo != nil { return zovo.ActiveEnv() }; return "sandbox" }(),
			})
		})

		// Public Storefront
		shop := api.Group("/shop")
		{
			shop.GET("/site-config", shopH.GetSiteConfig)
			shop.POST("/track", trackLimiter.Middleware("shop_track"), analyticsH.TrackVisit)
			shop.GET("/products", shopH.ListProducts)
			shop.GET("/products/:slug", shopH.GetProduct)
			shop.GET("/payment-channels", shopH.ListPaymentChannels)
			shop.POST("/coupons/validate", orderLimiter.Middleware("coupon_validate"), shopH.ValidateCoupon)
			shop.POST("/orders", orderLimiter.Middleware("shop_order"), shopH.CreateOrder)
			shop.POST("/orders/query", orderLimiter.Middleware("shop_query"), shopH.QueryOrder)
		}

		// Payment & Upstream Webhooks (signature-verified, no session cookie)
		api.GET("/webhooks/payment/:provider", shopH.PaymentWebhook)
		api.POST("/webhooks/payment/:provider", shopH.PaymentWebhook)
		api.POST("/webhooks/upstream/zovocard", zovoH.ReceiveWebhook)

		// Public CDK Redemption Console (strict no-store on all responses)
		redeem := api.Group("/redeem")
		redeem.Use(NoStoreMiddleware())
		{
			redeem.GET("/meta", redeemH.GetMeta)
			redeem.GET("/check-cdk", redeemLimiter.Middleware("redeem_check"), redeemH.CheckCDK)
			redeem.POST("/submit", redeemLimiter.Middleware("redeem_submit"), redeemH.Submit)
			redeem.GET("/orders/:orderNo", redeemH.GetOrderStatus)
			redeem.GET("/orders/:orderNo/captcha-params", redeemH.GetCaptchaParams)
			redeem.POST("/orders/:orderNo/captcha-complete", redeemH.CompleteCaptcha)
			redeem.POST("/lookup", redeemLimiter.Middleware("redeem_lookup"), redeemH.Lookup)
		}

		// Reseller / Sales Agent Portal
		api.POST("/agent/auth/login", loginLimiter.Middleware("agent_login"), agentH.Login)
		agent := api.Group("/agent")
		agent.Use(NoStoreMiddleware(), AgentAuthMiddleware(db))
		{
			agent.POST("/auth/logout", agentH.Logout)
			agent.GET("/auth/me", agentH.Me)
			agent.GET("/products", agentH.ListProducts)
			agent.GET("/products/export", agentH.ExportProductsCSV)
			agent.GET("/payment-channels", agentH.ListPaymentChannels)
			agent.POST("/orders", orderLimiter.Middleware("agent_order"), agentH.CreateOrder)
			agent.GET("/orders", agentH.ListOrders)
		}

		// Admin Auth
		api.POST("/admin/auth/login", loginLimiter.Middleware("admin_login"), adminH.Login)

		// Protected Admin API
		admin := api.Group("/admin")
		admin.Use(NoStoreMiddleware(), AdminAuthMiddleware(db, cfg))
		{
			admin.POST("/auth/logout", adminH.Logout)
			admin.GET("/auth/me", adminH.Me)
			admin.POST("/auth/change-password", adminH.ChangePassword)

			admin.GET("/dashboard", adminH.DashboardOverview)
			admin.GET("/analytics", analyticsH.GetAnalytics)
			admin.DELETE("/analytics/prune", analyticsH.PruneAnalytics)

			// Orbitcard Direct Operations
			orbitGroup := admin.Group("/orbit")
			{
				orbitGroup.GET("/balance", adminH.OrbitBalance)
				orbitGroup.GET("/products", adminH.OrbitProductCodes)
				orbitGroup.GET("/cards", adminH.OrbitCardList)
				orbitGroup.POST("/cards", adminH.OrbitOpenCard)
				orbitGroup.POST("/cards/:id/detail", adminH.OrbitCardDetail)
				orbitGroup.POST("/cards/:id/freeze", adminH.OrbitFreezeCard)
				orbitGroup.POST("/cards/:id/delete", adminH.OrbitDeleteCard)
				orbitGroup.POST("/cards/:id/recharge", adminH.OrbitFundCard("recharge"))
				orbitGroup.POST("/cards/:id/refund", adminH.OrbitFundCard("refund"))
				orbitGroup.GET("/transactions", adminH.OrbitTransactions)
				orbitGroup.GET("/card-flow", adminH.OrbitCardFlow)
				orbitGroup.GET("/subscription-plans", adminH.OrbitSubscriptionPlans)
				orbitGroup.GET("/subscription-regions", adminH.OrbitSubscriptionRegions)
				orbitGroup.GET("/subscriptions", adminH.OrbitSubscriptionList)
			}

			// ZovoCard Operations (Sandbox / Production switchable)
			zovoGroup := admin.Group("/zovo")
			{
				zovoGroup.GET("/config", zovoH.GetConfig)
				zovoGroup.PUT("/config", zovoH.UpdateConfig)
				zovoGroup.POST("/test", zovoH.TestConnection)
				zovoGroup.GET("/balance", zovoH.Balance)
				zovoGroup.GET("/balance-logs", zovoH.BalanceLogs)
				zovoGroup.GET("/products", zovoH.Products)
				zovoGroup.GET("/cards", zovoH.CardList)
				zovoGroup.POST("/cards", zovoH.OpenCard)
				zovoGroup.POST("/cards/:id/detail", zovoH.CardDetail)
				zovoGroup.POST("/cards/:id/recharge", zovoH.RechargeCard)
				zovoGroup.POST("/cards/:id/refund", zovoH.RefundCard)
				zovoGroup.POST("/cards/:id/freeze", zovoH.FreezeCard)
				zovoGroup.POST("/cards/:id/delete", zovoH.DeleteCard)
				zovoGroup.GET("/cards/:id/openai-payments", zovoH.CardOpenAIPayments)
				zovoGroup.GET("/transactions", zovoH.Transactions)
				zovoGroup.GET("/direct/plans", zovoH.DirectPlans)
				zovoGroup.GET("/direct/catalog", zovoH.DirectCatalog)
				zovoGroup.GET("/direct/orders", zovoH.DirectOrders)
				zovoGroup.GET("/direct/card-rules", zovoH.GetCardRules)
				zovoGroup.PUT("/direct/card-rules", zovoH.UpdateCardRules)
				zovoGroup.POST("/direct/reset-usage", zovoH.ResetCardUsage)
				zovoGroup.GET("/fx/gpt-pricing", zovoH.GPTPricing)
				zovoGroup.GET("/fx/rates", zovoH.FXRates)
				zovoGroup.GET("/fx/card-bins", zovoH.CardBinRates)
				zovoGroup.GET("/fx/intraday", zovoH.FXIntraday)
				zovoGroup.GET("/pricing-fx", zovoH.PublicPricingFX)
				zovoGroup.GET("/proxy/plans", zovoH.ProxyPlans)
				zovoGroup.GET("/proxy/ips", zovoH.ProxyIPs)
				zovoGroup.GET("/proxy/ips/:id/renew-quote", zovoH.ProxyRenewQuote)
				zovoGroup.POST("/proxy/ips/:id/renew", zovoH.ProxyRenew)
				zovoGroup.GET("/proxy/ips/:id/devices", zovoH.ProxyDevices)
				zovoGroup.POST("/proxy/ips/:id/devices/:action", zovoH.ProxyOperateDevice)
				zovoGroup.GET("/webhooks", zovoH.ListWebhooks)
			}

			// Local Business Management
			admin.GET("/products", adminH.ListProducts)
			admin.POST("/products", adminH.UpsertProduct)
			admin.PUT("/products/:id", adminH.UpsertProduct)
			admin.PATCH("/products/:id/enabled", adminH.ToggleProductEnabled)
			admin.DELETE("/products/:id", adminH.DeleteProduct)
			admin.GET("/routing/preview", adminH.PreviewAutoRoute)

			admin.GET("/cdks", adminH.ListCDKs)
			admin.GET("/cdks/export", adminH.ExportCDKsCSV)
			admin.POST("/cdks/generate", adminH.GenerateCDKs)
			admin.PATCH("/cdks/:id/status", adminH.UpdateCDKStatus)

			admin.GET("/card-pool", adminH.ListCardPool)
			admin.POST("/card-pool", adminH.AddCardToPool)
			admin.PUT("/card-pool/:id", adminH.UpdateCardPoolItem)
			admin.DELETE("/card-pool/:id", adminH.RemoveCardFromPool)

			admin.GET("/orders", adminH.ListShopOrders)
			admin.GET("/orders/export", adminH.ExportOrdersCSV)
			admin.POST("/orders/:orderNo/deliver", adminH.ManualMarkOrderPaid)
			admin.POST("/orders/:orderNo/refund", adminH.RefundShopOrder)

			admin.GET("/coupons", adminH.ListCoupons)
			admin.POST("/coupons", adminH.UpsertCoupon)
			admin.PUT("/coupons/:id", adminH.UpsertCoupon)
			admin.DELETE("/coupons/:id", adminH.DeleteCoupon)

			admin.GET("/agents", adminH.ListAgents)
			admin.POST("/agents", adminH.UpsertAgent)
			admin.PUT("/agents/:id", adminH.UpsertAgent)
			admin.DELETE("/agents/:id", adminH.DeleteAgent)

			admin.GET("/site-settings", adminH.GetSiteSettings)
			admin.PUT("/site-settings", adminH.UpdateSiteSettings)
			admin.POST("/site-settings/test-email", adminH.TestSMTPEmail)
			admin.POST("/site-settings/test-alert", adminH.TestAdminAlert)

			admin.GET("/redemptions", adminH.ListRedemptions)
			admin.POST("/redemptions/:orderNo/reconcile", adminH.ForceReconcileRedemption)
			admin.POST("/check-promo", redeemH.CheckPromo)

			admin.GET("/payment-configs", adminH.ListPaymentConfigs)
			admin.PUT("/payment-configs/:provider", adminH.UpdatePaymentConfig)

			admin.GET("/audit-logs", adminH.ListAuditLogs)
		}
	}

	return r
}
