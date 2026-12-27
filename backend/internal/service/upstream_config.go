package service

import (
	"encoding/json"
	"strings"

	"gorm.io/gorm"
	"gorm.io/gorm/clause"

	"orbit-shop/backend/internal/config"
	"orbit-shop/backend/internal/crypto"
	"orbit-shop/backend/internal/model"
	"orbit-shop/backend/internal/zovocard"
)

// LoadZovoCardConfig loads encrypted ZovoCard config from DB, falling back to environment variables if not yet saved.
func LoadZovoCardConfig(db *gorm.DB, cfg *config.Config) zovocard.StoredConfig {
	fallback := zovocard.StoredConfig{
		Enabled:          cfg.ZovoCardSandboxAPIKey != "" || cfg.ZovoCardProdAPIKey != "",
		ActiveEnv:        cfg.ZovoCardEnv,
		SandboxAPIKey:    cfg.ZovoCardSandboxAPIKey,
		ProdAPIKey:       cfg.ZovoCardProdAPIKey,
		SandboxWebhookSec: cfg.ZovoCardWebhookSecret,
		ProdWebhookSec:   cfg.ZovoCardWebhookSecret,
		ProxyURL:         cfg.ZovoCardProxyURL,
		DefaultFirstName: "Alex",
		DefaultLastName:  "Chen",
	}

	var row model.UpstreamConfig
	if err := db.Where("provider = ?", "zovocard").First(&row).Error; err != nil {
		return fallback
	}

	stored := fallback
	if row.ConfigEnc != "" {
		if plain, err := crypto.DecryptAESGCM(cfg.MasterKey, row.ConfigEnc); err == nil {
			_ = json.Unmarshal(plain, &stored)
		}
	}
	stored.Enabled = row.Enabled
	if strings.TrimSpace(row.ActiveEnv) != "" {
		stored.ActiveEnv = row.ActiveEnv
	}
	return stored
}

// SaveZovoCardConfig merges incoming fields (preserving existing secrets when blank or masked) and persists encrypted config.
func SaveZovoCardConfig(db *gorm.DB, cfg *config.Config, cli *zovocard.Client, in zovocard.StoredConfig) (zovocard.StoredConfig, error) {
	existing := LoadZovoCardConfig(db, cfg)

	mergeSecret := func(newVal, oldVal string) string {
		v := strings.TrimSpace(newVal)
		if v == "" || strings.Contains(v, "******") {
			return oldVal
		}
		return v
	}

	next := zovocard.StoredConfig{
		Enabled:           in.Enabled,
		ActiveEnv:         in.EffectiveEnv(),
		SandboxAppID:      strings.TrimSpace(in.SandboxAppID),
		SandboxAPIKey:     mergeSecret(in.SandboxAPIKey, existing.SandboxAPIKey),
		SandboxWebhookSec: mergeSecret(in.SandboxWebhookSec, existing.SandboxWebhookSec),
		ProdAppID:         strings.TrimSpace(in.ProdAppID),
		ProdAPIKey:        mergeSecret(in.ProdAPIKey, existing.ProdAPIKey),
		ProdWebhookSec:    mergeSecret(in.ProdWebhookSec, existing.ProdWebhookSec),
		ProxyURL:          strings.TrimSpace(in.ProxyURL),
		DefaultFirstName:  strings.TrimSpace(in.DefaultFirstName),
		DefaultLastName:   strings.TrimSpace(in.DefaultLastName),
	}
	if next.DefaultFirstName == "" {
		next.DefaultFirstName = existing.DefaultFirstName
	}
	if next.DefaultLastName == "" {
		next.DefaultLastName = existing.DefaultLastName
	}

	plain, err := json.Marshal(next)
	if err != nil {
		return existing, err
	}
	enc, err := crypto.EncryptAESGCM(cfg.MasterKey, plain)
	if err != nil {
		return existing, err
	}

	row := model.UpstreamConfig{
		Provider:  "zovocard",
		Enabled:   next.Enabled,
		ActiveEnv: next.ActiveEnv,
		ConfigEnc: enc,
	}
	if err := db.Clauses(clause.OnConflict{
		Columns:   []clause.Column{{Name: "provider"}},
		DoUpdates: clause.AssignmentColumns([]string{"enabled", "active_env", "config_enc", "updated_at"}),
	}).Create(&row).Error; err != nil {
		return existing, err
	}

	if cli != nil {
		cli.UpdateConfig(next)
	}
	return next, nil
}

func MaskSecret(s string) string {
	s = strings.TrimSpace(s)
	if s == "" {
		return ""
	}
	if len(s) <= 8 {
		return "******"
	}
	return s[:4] + "******" + s[len(s)-4:]
}
