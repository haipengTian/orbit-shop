package worker

import (
	"context"
	"log"
	"time"

	"orbit-shop/backend/internal/service"
)

type Runner struct {
	shop   *service.ShopService
	redeem *service.RedeemService
}

func NewRunner(shop *service.ShopService, redeem *service.RedeemService) *Runner {
	return &Runner{shop: shop, redeem: redeem}
}

// Start runs background reconciliation goroutines until ctx is cancelled.
func (r *Runner) Start(ctx context.Context) {
	go func() {
		expiredTicker := time.NewTicker(30 * time.Second)
		openCardTicker := time.NewTicker(10 * time.Second)
		redeemTicker := time.NewTicker(8 * time.Second)
		balanceTicker := time.NewTicker(15 * time.Minute)
		defer expiredTicker.Stop()
		defer openCardTicker.Stop()
		defer redeemTicker.Stop()
		defer balanceTicker.Stop()

		log.Printf("[worker] background reconciliation started")
		for {
			select {
			case <-ctx.Done():
				log.Printf("[worker] background reconciliation stopped")
				return
			case <-expiredTicker.C:
				if n, err := r.shop.ReleaseExpiredOrders(ctx); err == nil && n > 0 {
					log.Printf("[worker] released %d expired unpaid shop orders", n)
				}
				r.redeem.PurgeSensitiveEphemeralData(ctx)
			case <-openCardTicker.C:
				if n := r.redeem.ReconcilePendingOpenCards(ctx); n > 0 {
					log.Printf("[worker] reconciled %d pending card open orders", n)
				}
			case <-redeemTicker.C:
				if n := r.redeem.ReconcileActiveRedemptions(ctx); n > 0 {
					log.Printf("[worker] polled %d active redemption orders", n)
				}
			case <-balanceTicker.C:
				r.redeem.CheckLowBalancesAndAlert(ctx)
			}
		}
	}()
}
