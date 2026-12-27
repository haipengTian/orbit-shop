package config

import (
	"os"
	"strconv"
	"strings"

	"github.com/joho/godotenv"
)

type Config struct {
	ServerAddr                 string
	AppEnv                     string
	AppBaseURL                 string
	APIPublicURL               string
	DBDriver                   string // postgres | sqlite
	DBDSN                      string
	MasterKey                  string
	CookieSecure               bool
	CORSAllowedOrigins         []string
	AdminInitUsername          string
	AdminInitPassword          string
	OrbitcardBaseURL           string
	OrbitcardAPIKey            string
	OrbitcardAPISecret         string
	OrbitcardProxyURL          string
	ZovoCardEnv                string
	ZovoCardSandboxAPIKey      string
	ZovoCardProdAPIKey         string
	ZovoCardWebhookSecret      string
	ZovoCardProxyURL           string
	SubscriptionMaxConcurrency int
}

func Load() *Config {
	_ = godotenv.Load()

	driver := strings.ToLower(getEnv("DB_DRIVER", "sqlite"))
	defaultDSN := "./data/orbit-shop.db"
	if driver == "postgres" {
		defaultDSN = "host=127.0.0.1 user=postgres password=postgres dbname=orbit_shop port=5432 sslmode=disable TimeZone=Asia/Shanghai"
	}

	originsRaw := getEnv("CORS_ALLOWED_ORIGINS", "http://localhost:3012,http://127.0.0.1:3012")
	var origins []string
	for _, o := range strings.Split(originsRaw, ",") {
		if trimmed := strings.TrimSpace(o); trimmed != "" {
			origins = append(origins, trimmed)
		}
	}

	maxConc := getEnvInt("SUBSCRIPTION_MAX_CONCURRENCY", 5)
	if maxConc < 1 {
		maxConc = 1
	}

	return &Config{
		ServerAddr:                 getEnv("SERVER_ADDR", ":8080"),
		AppEnv:                     getEnv("APP_ENV", "development"),
		AppBaseURL:                 strings.TrimRight(getEnv("APP_BASE_URL", "http://127.0.0.1:3012"), "/"),
		APIPublicURL:               strings.TrimRight(getEnv("API_PUBLIC_URL", "http://127.0.0.1:8080"), "/"),
		DBDriver:                   driver,
		DBDSN:                      getEnv("DB_DSN", defaultDSN),
		MasterKey:                  getEnv("APP_MASTER_KEY", "dev-insecure-master-key-change-me-in-production"),
		CookieSecure:               getEnvBool("COOKIE_SECURE", false),
		CORSAllowedOrigins:         origins,
		AdminInitUsername:          getEnv("ADMIN_INIT_USERNAME", "admin"),
		AdminInitPassword:          getEnv("ADMIN_INIT_PASSWORD", "Admin@123456"),
		OrbitcardBaseURL:           strings.TrimRight(getEnv("ORBITCARD_BASE_URL", "https://orbitcard.cc"), "/"),
		OrbitcardAPIKey:            strings.TrimSpace(os.Getenv("ORBITCARD_API_KEY")),
		OrbitcardAPISecret:         strings.TrimSpace(os.Getenv("ORBITCARD_API_SECRET")),
		OrbitcardProxyURL:          strings.TrimSpace(os.Getenv("ORBITCARD_PROXY_URL")),
		ZovoCardEnv:                strings.ToLower(getEnv("ZOVOCARD_ENV", "sandbox")),
		ZovoCardSandboxAPIKey:      strings.TrimSpace(os.Getenv("ZOVOCARD_SANDBOX_API_KEY")),
		ZovoCardProdAPIKey:         strings.TrimSpace(os.Getenv("ZOVOCARD_PROD_API_KEY")),
		ZovoCardWebhookSecret:      strings.TrimSpace(os.Getenv("ZOVOCARD_WEBHOOK_SECRET")),
		ZovoCardProxyURL:           strings.TrimSpace(os.Getenv("ZOVOCARD_PROXY_URL")),
		SubscriptionMaxConcurrency: maxConc,
	}
}

func getEnv(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func getEnvInt(key string, fallback int) int {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		if n, err := strconv.Atoi(v); err == nil {
			return n
		}
	}
	return fallback
}

func getEnvBool(key string, fallback bool) bool {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		if b, err := strconv.ParseBool(v); err == nil {
			return b
		}
	}
	return fallback
}
