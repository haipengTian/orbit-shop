package main

import (
	"context"
	"log"
	"net/http"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"orbit-shop/backend/internal/config"
	"orbit-shop/backend/internal/handler"
	"orbit-shop/backend/internal/model"
	"orbit-shop/backend/internal/notify"
	"orbit-shop/backend/internal/orbitcard"
	"orbit-shop/backend/internal/payment"
	"orbit-shop/backend/internal/service"
	"orbit-shop/backend/internal/worker"
	"orbit-shop/backend/internal/zovocard"
)

func main() {
	cfg := config.Load()

	if strings.EqualFold(cfg.AppEnv, "production") {
		if len(cfg.MasterKey) < 24 || strings.Contains(cfg.MasterKey, "dev-insecure") {
			log.Fatalf("[security] refusing to start in production with weak or default APP_MASTER_KEY")
		}
		if !cfg.CookieSecure {
			log.Printf("[security-warning] COOKIE_SECURE=false in production; recommend setting COOKIE_SECURE=true behind HTTPS")
		}
	}

	db, err := model.InitDB(cfg)
	if err != nil {
		log.Fatalf("[boot] init database failed: %v", err)
	}

	orbitClient, err := orbitcard.NewClient(orbitcard.Config{
		BaseURL:   cfg.OrbitcardBaseURL,
		APIKey:    cfg.OrbitcardAPIKey,
		APISecret: cfg.OrbitcardAPISecret,
		ProxyURL:  cfg.OrbitcardProxyURL,
	})
	if err != nil {
		log.Fatalf("[boot] init orbitcard client failed: %v", err)
	}
	if orbitClient.IsConfigured() {
		log.Printf("[boot] Orbitcard API configured (base=%s)", orbitClient.BaseURL())
	} else {
		log.Printf("[boot] Orbitcard API credentials not set (set ORBITCARD_API_KEY and ORBITCARD_API_SECRET)")
	}

	zovoCfg := service.LoadZovoCardConfig(db, cfg)
	zovoClient := zovocard.NewClient(zovoCfg)
	if zovoClient.IsConfigured() {
		log.Printf("[boot] ZovoCard API configured (env=%s)", zovoClient.ActiveEnv())
	} else {
		log.Printf("[boot] ZovoCard API not yet enabled (configure in Admin -> ZovoCard 中台)")
	}

	payMgr := payment.NewManager(db, cfg.MasterKey)
	notifyMgr := notify.NewManager(db, cfg.MasterKey, cfg.AppBaseURL)
	shopSvc := service.NewShopService(db, cfg, payMgr, zovoClient)
	shopSvc.SetNotifier(notifyMgr)
	redeemSvc := service.NewRedeemService(db, cfg, orbitClient, zovoClient)
	redeemSvc.SetNotifier(notifyMgr)

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	worker.NewRunner(shopSvc, redeemSvc).Start(ctx)

	router := handler.NewRouter(db, cfg, orbitClient, zovoClient, payMgr, shopSvc, redeemSvc, notifyMgr)
	srv := &http.Server{
		Addr:              cfg.ServerAddr,
		Handler:           router,
		ReadHeaderTimeout: 10 * time.Second,
		ReadTimeout:       30 * time.Second,
		WriteTimeout:      100 * time.Second, // >85s Orbitcard createSubscription wait
		IdleTimeout:       120 * time.Second,
	}

	go func() {
		log.Printf("[boot] OrbitShop Go API listening on %s (db=%s, env=%s)", cfg.ServerAddr, cfg.DBDriver, cfg.AppEnv)
		if err := srv.ListenAndServe(); err != nil && err != http.ErrServerClosed {
			log.Fatalf("[boot] server error: %v", err)
		}
	}()

	<-ctx.Done()
	log.Printf("[shutdown] draining server...")
	shutCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = srv.Shutdown(shutCtx)
}
