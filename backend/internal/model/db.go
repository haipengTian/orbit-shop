package model

import (
	"fmt"
	"log"
	"os"
	"path/filepath"
	"strings"

	"github.com/glebarez/sqlite"
	"gorm.io/driver/postgres"
	"gorm.io/gorm"
	"gorm.io/gorm/logger"

	"orbit-shop/backend/internal/config"
	"orbit-shop/backend/internal/crypto"
)

func InitDB(cfg *config.Config) (*gorm.DB, error) {
	var dialector gorm.Dialector
	switch strings.ToLower(cfg.DBDriver) {
	case "postgres", "postgresql":
		dialector = postgres.Open(cfg.DBDSN)
	case "sqlite", "sqlite3":
		if !strings.HasPrefix(cfg.DBDSN, ":memory:") && !strings.HasPrefix(cfg.DBDSN, "file:") {
			dir := filepath.Dir(cfg.DBDSN)
			if dir != "" && dir != "." {
				if err := os.MkdirAll(dir, 0o755); err != nil {
					return nil, fmt.Errorf("create sqlite dir: %w", err)
				}
			}
		}
		dsn := cfg.DBDSN
		if !strings.Contains(dsn, "?") {
			dsn += "?_pragma=busy_timeout(5000)&_pragma=journal_mode(WAL)&_pragma=foreign_keys(1)"
		}
		dialector = sqlite.Open(dsn)
	default:
		return nil, fmt.Errorf("unsupported DB_DRIVER: %s", cfg.DBDriver)
	}

	logLevel := logger.Warn
	if cfg.AppEnv == "development" {
		logLevel = logger.Warn
	}

	db, err := gorm.Open(dialector, &gorm.Config{
		Logger: logger.Default.LogMode(logLevel),
	})
	if err != nil {
		return nil, fmt.Errorf("open database: %w", err)
	}
	if cfg.DBDSN == ":memory:" {
		if sqlDB, sErr := db.DB(); sErr == nil {
			sqlDB.SetMaxOpenConns(1)
		}
	}

	if err := db.AutoMigrate(
		&AdminUser{},
		&AdminSession{},
		&Product{},
		&CDKCode{},
		&ShopOrder{},
		&CardPoolItem{},
		&CardOpenOrder{},
		&RedemptionOrder{},
		&PaymentConfig{},
		&UpstreamConfig{},
		&ProxyOrderItem{},
		&WebhookEventLog{},
		&AuditLog{},
		&SiteSetting{},
		&Coupon{},
		&AgentAccount{},
		&AgentSession{},
		&PageVisit{},
	); err != nil {
		return nil, fmt.Errorf("auto migrate: %w", err)
	}

	// Safely drop legacy single-column unique index on card_pool_items.orbit_card_id if upgrading from v0.1.x
	if strings.ToLower(cfg.DBDriver) == "postgres" {
		_ = db.Exec(`DROP INDEX IF EXISTS idx_card_pool_items_orbit_card_id`).Error
	}

	if err := seedDefaults(db, cfg); err != nil {
		return nil, err
	}

	return db, nil
}

func seedDefaults(db *gorm.DB, cfg *config.Config) error {
	// 1. Seed initial superadmin if none exists
	var adminCount int64
	if err := db.Model(&AdminUser{}).Count(&adminCount).Error; err != nil {
		return err
	}
	if adminCount == 0 {
		hash, err := crypto.HashPassword(cfg.AdminInitPassword)
		if err != nil {
			return err
		}
		admin := AdminUser{
			Username:     cfg.AdminInitUsername,
			PasswordHash: hash,
			Role:         "superadmin",
		}
		if err := db.Create(&admin).Error; err != nil {
			return err
		}
		log.Printf("[init] created default admin user %q (please change password in production)", cfg.AdminInitUsername)
	}

	// 2. Seed payment provider slots
	providers := []PaymentConfig{
		{Provider: "manual_mock", DisplayName: "测试 / 人工确认模式", Enabled: cfg.AppEnv == "development"},
		{Provider: "epay", DisplayName: "易支付（支付宝 / 微信）", Enabled: false},
		{Provider: "alipay_f2f", DisplayName: "支付宝当面付（官方直连）", Enabled: false},
	}
	for _, p := range providers {
		var existing PaymentConfig
		if err := db.Where("provider = ?", p.Provider).First(&existing).Error; err != nil {
			if err := db.Create(&p).Error; err != nil {
				return err
			}
		}
	}

	// 3. Seed starter products matching the reference storefront if empty
	var prodCount int64
	if err := db.Model(&Product{}).Count(&prodCount).Error; err != nil {
		return err
	}
	if prodCount == 0 {
		starterProducts := []Product{
			{
				Slug:             "gpt-plus-ph",
				Title:            "GPT Plus 菲区充值 可囤货",
				Subtitle:         "正规银行卡一卡一充 · 极速自动激活",
				Category:         "AI 订阅",
				BadgeText:        "会员充值",
				AccentColor:      "emerald",
				PlanBadge:        "Plus",
				ServiceCode:      "chatgpt",
				PlanType:         "gpt-plus",
				PaymentRegion:    "PH",
				PriceCNY:         "115.00",
				OriginalPriceCNY: "145.00",
				CardMode:          "pool_or_create",
				SingleUseCard:     false,
				CardMaxUsage:      3,
				AutoRechargeCard:  true,
				MinRechargeAmount: "10.00",
				ReuseAccountCard:  true,
				MaxServiceFee:     "1.00",
				StockMode:        "pool",
				CDKPrefix:        "PLUS",
				DetailMarkdown:   "### 充值卡密兑换说明\n\n购买成功后将自动发放专属授权卡密（CDK），请前往兑换控制台提交卡密与 ChatGPT Session JSON 即可自动完成订阅。\n\n- **非成品号，直接充值到您自己的账号**\n- **正规虚拟卡渠道，一卡一充，稳定安全**\n- **自动取消续费，避免次月意外扣款**",
				NoticeMarkdown:   "1. 购买前请确认您的目标账号当前无有效付费订阅（或已到期）。\n2. 请勿在短时间内重复提交同一订单，如遇人机验证请按页面引导在新窗口完成。\n3. 卡密属于数字虚拟商品，一经成功兑换充值不支持退款。",
				SupportMarkdown:  "质保声明：只保订阅成功到账。若因 Session 失效或临时风控导致充值失败，系统将自动释放卡密供您重新提交；如遇持续异常请联系在线客服提供订单号核查。",
				ShowInRedeem:     true,
				Enabled:          true,
				SortOrder:        10,
			},
			{
				Slug:             "gpt-pro-5x",
				Title:            "GPT Pro 100 (5x) 充值 可囤货",
				Subtitle:         "高额度 Pro 100 档位 · 自动分发订阅",
				Category:         "AI 订阅",
				BadgeText:        "会员充值",
				AccentColor:      "blue",
				PlanBadge:        "5x",
				ServiceCode:      "chatgpt",
				PlanType:         "gpt-pro-5x",
				PaymentRegion:    "PH",
				PriceCNY:         "650.00",
				OriginalPriceCNY: "750.00",
				CardMode:          "pool_or_create",
				SingleUseCard:     false,
				CardMaxUsage:      3,
				AutoRechargeCard:  true,
				MinRechargeAmount: "10.00",
				ReuseAccountCard:  true,
				MaxServiceFee:     "2.00",
				StockMode:        "pool",
				CDKPrefix:        "PRO5",
				DetailMarkdown:   "### GPT Pro 10x 订阅说明\n\n适用于高强度开发者与研究用户，购买后在兑换控制台选择 **10x** 档位并粘贴目标账号 Session JSON 即可自动完成订阅。",
				NoticeMarkdown:   "请确保账号可正常网页登录并获取最新完整 Session JSON。",
				SupportMarkdown:  "充值失败自动释放 CDK，支持自助重试或联系客服人工协助。",
				ShowInRedeem:     true,
				Enabled:          true,
				SortOrder:        20,
			},
			{
				Slug:             "gpt-pro-20x",
				Title:            "GPT Pro 20x 充值 可囤货",
				Subtitle:         "顶级 Pro 20x 档位 · 一卡一充",
				Category:         "AI 订阅",
				BadgeText:        "会员充值",
				AccentColor:      "violet",
				PlanBadge:        "20x",
				ServiceCode:      "chatgpt",
				PlanType:         "gpt-pro-20x",
				PaymentRegion:    "PH",
				PriceCNY:         "1050.00",
				OriginalPriceCNY: "1280.00",
				CardMode:          "pool_or_create",
				SingleUseCard:     false,
				CardMaxUsage:      3,
				AutoRechargeCard:  true,
				MinRechargeAmount: "10.00",
				ReuseAccountCard:  true,
				MaxServiceFee:     "3.00",
				StockMode:        "pool",
				CDKPrefix:        "PRO20",
				DetailMarkdown:   "### GPT Pro 20x 订阅说明\n\n购买后发放专属 CDK，在激活控制台选择 **20x** 档位提交即可完成充值。",
				NoticeMarkdown:   "充值过程可能触发人机验证，请留意页面弹出的验证入口并在有效期内完成。",
				SupportMarkdown:  "24 小时自动发货与状态追踪，异常单支持后台对账核验。",
				ShowInRedeem:     true,
				Enabled:          true,
				SortOrder:        30,
			},
			{
				Slug:             "gpt-pro-25x",
				Title:            "GPT Pro 500 (25x) 旗舰充值",
				Subtitle:         "旗舰级 Pro 500 档位 · 专属通道",
				Category:         "AI 订阅",
				BadgeText:        "旗舰套餐",
				AccentColor:      "amber",
				PlanBadge:        "25x",
				ServiceCode:      "chatgpt",
				PlanType:         "gpt-pro-25x",
				PaymentRegion:    "US",
				PriceCNY:         "2480.00",
				OriginalPriceCNY: "2899.00",
				CardMode:          "pool_or_create",
				SingleUseCard:     false,
				CardMaxUsage:      3,
				AutoRechargeCard:  true,
				MinRechargeAmount: "10.00",
				ReuseAccountCard:  true,
				MaxServiceFee:     "5.00",
				StockMode:        "pool",
				CDKPrefix:        "PRO25",
				DetailMarkdown:   "### GPT Pro 50x 旗舰档位\n\n超高配额旗舰套餐，下单后凭 CDK 在激活控制台一键提交。",
				NoticeMarkdown:   "请先确认目标账号状态正常，且在兑换页选择 50x 档位。",
				SupportMarkdown:  "专属通道优先处理，全程记录可追踪。",
				ShowInRedeem:     true,
				Enabled:          true,
				SortOrder:        40,
			},
		}
		for i := range starterProducts {
			if err := db.Create(&starterProducts[i]).Error; err != nil {
				return err
			}
			// Seed 5 demo CDKs per starter product in development so the storefront has stock immediately
			if cfg.AppEnv == "development" {
				for j := 0; j < 5; j++ {
					code, genErr := crypto.GenerateCDK(starterProducts[i].CDKPrefix)
					if genErr != nil {
						return genErr
					}
					if err := db.Create(&CDKCode{
						Code:      code,
						ProductID: starterProducts[i].ID,
						BatchNo:   "SEED-DEMO",
						Status:    "available",
						Note:      "开发环境初始库存",
					}).Error; err != nil {
						return err
					}
				}
			}
		}
	}

	return nil
}
