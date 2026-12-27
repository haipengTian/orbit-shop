package handler

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
	"gorm.io/gorm"

	"orbit-shop/backend/internal/config"
	"orbit-shop/backend/internal/orbitcard"
	"orbit-shop/backend/internal/payment"
	"orbit-shop/backend/internal/service"
)

func NewRouter(db *gorm.DB, cfg *config.Config, orbit *orbitcard.Client, payMgr *payment.Manager, shopSvc *service.ShopService, redeemSvc *service.RedeemService) *gin.Engine {
	if cfg.AppEnv == "production" {
		gin.SetMode(gin.ReleaseMode)
	}
	r := gin.New()
	r.Use(gin.Recovery())
	r.Use(CORSMiddleware(cfg.CORSAllowedOrigins))

	// Limit request body size to 128 KiB (generous for 64 KiB Session JSON, protects against memory exhaustion)
	r.Use(func(c *gin.Context) {
		c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, 128<<10)
		c.Next()
	})

	shopH := NewShopHandler(shopSvc, payMgr)
	redeemH := NewRedeemHandler(db, redeemSvc, orbit)
	adminH := NewAdminHandler(db, cfg, orbit, shopSvc, redeemSvc)

	orderLimiter := NewRateLimiter(20, time.Minute)
	redeemLimiter := NewRateLimiter(12, time.Minute)
	loginLimiter := NewRateLimiter(10, time.Minute)

	api := r.Group("/api/v1")
	{
		api.GET("/health", func(c *gin.Context) {
			okJSON(c, gin.H{"status": "ok", "orbit_configured": orbit.IsConfigured()})
		})

		// Public Storefront
		shop := api.Group("/shop")
		{
			shop.GET("/products", shopH.ListProducts)
			shop.GET("/products/:slug", shopH.GetProduct)
			shop.GET("/payment-channels", shopH.ListPaymentChannels)
			shop.POST("/orders", orderLimiter.Middleware("shop_order"), shopH.CreateOrder)
			shop.POST("/orders/query", orderLimiter.Middleware("shop_query"), shopH.QueryOrder)
		}

		// Payment Webhooks (signature-verified, no session cookie)
		api.GET("/webhooks/payment/:provider", shopH.PaymentWebhook)
		api.POST("/webhooks/payment/:provider", shopH.PaymentWebhook)

		// Public CDK Redemption Console (strict no-store on all responses)
		redeem := api.Group("/redeem")
		redeem.Use(NoStoreMiddleware())
		{
			redeem.GET("/meta", redeemH.GetMeta)
			redeem.POST("/submit", redeemLimiter.Middleware("redeem_submit"), redeemH.Submit)
			redeem.GET("/orders/:orderNo", redeemH.GetOrderStatus)
			redeem.POST("/lookup", redeemLimiter.Middleware("redeem_lookup"), redeemH.Lookup)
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

			// Local Business Management
			admin.GET("/products", adminH.ListProducts)
			admin.POST("/products", adminH.UpsertProduct)
			admin.PUT("/products/:id", adminH.UpsertProduct)
			admin.DELETE("/products/:id", adminH.DeleteProduct)

			admin.GET("/cdks", adminH.ListCDKs)
			admin.POST("/cdks/generate", adminH.GenerateCDKs)
			admin.PATCH("/cdks/:id/status", adminH.UpdateCDKStatus)

			admin.GET("/card-pool", adminH.ListCardPool)
			admin.POST("/card-pool", adminH.AddCardToPool)
			admin.PUT("/card-pool/:id", adminH.UpdateCardPoolItem)
			admin.DELETE("/card-pool/:id", adminH.RemoveCardFromPool)

			admin.GET("/orders", adminH.ListShopOrders)
			admin.POST("/orders/:orderNo/deliver", adminH.ManualMarkOrderPaid)

			admin.GET("/redemptions", adminH.ListRedemptions)
			admin.POST("/redemptions/:orderNo/reconcile", adminH.ForceReconcileRedemption)

			admin.GET("/payment-configs", adminH.ListPaymentConfigs)
			admin.PUT("/payment-configs/:provider", adminH.UpdatePaymentConfig)

			admin.GET("/audit-logs", adminH.ListAuditLogs)
		}
	}

	return r
}
