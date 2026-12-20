# OrbitShop

集 **客户端发卡商城（`/`）**、**订单查询（`/orders`）**、**CDK 兑换激活控制台（`/redeem`）** 与 **Orbitcard 后台管理系统（`/admin`）** 于一体的前后端分离安全平台。

## 架构特点

- **安全隔离后端（`backend/`，Go 1.24 + Gin + GORM）**：
  - 完整封装 Orbitcard Open API V1（10 行 Canonical HMAC-SHA256、原始字节签名、异步开卡持久对账）与 Orbitcard 订阅充值 API V1（多服务、动态套餐/地区、人机验证透传、5 并发信号量）。
  - 选卡引擎支持「卡池优先 + 实时自动开卡（一卡一充）」。
  - 可插拔支付网关：内置 **彩虹易支付（支付宝+微信）**、**支付宝当面付 RSA2 官方直连**、**测试/人工确认模式**，密钥经 AES-256-GCM 静态加密存储。
  - 零落地隐私边界：用户 Session JSON 与临时 Captcha 验证链接不落库、不写日志，响应强制 `Cache-Control: no-store`。
- **三端前端（`frontend/`，Next.js 16 + React 19 + Tailwind 4）**：
  - `/`：浅色卡片发卡商城与商品详情弹窗
  - `/orders`：游客订单与卡密查询页
  - `/redeem`：暗黑琥珀金 GPT 激活控制台（本地解析 Session 账号预览 + 实时轮询 + 新窗口人机验证）
  - `/admin`：余额仪表盘、卡列表与敏感卡密审计查看、交易明细与流水、订阅兑换任务、商品映射、CDK 批量生成、订单发货与支付安全设置

## 本地快速启动（零 Docker 依赖，默认 SQLite）

### 1. 启动 Go 后端

```powershell
cd backend
Copy-Item .env.example .env
# 在 .env 中填入你的 ORBITCARD_API_KEY 和 ORBITCARD_API_SECRET（可选，未填时商城和后台仍可运行）
go run ./cmd/server
```

默认监听 `http://127.0.0.1:8080`，首次启动会自动初始化默认管理员：
- 账号：`admin`
- 密码：`Admin@123456`（生产部署请务必在 `.env` 或后台修改）

### 2. 启动前端

```powershell
cd frontend
corepack pnpm install
corepack pnpm dev
```

访问地址：
- 发卡商城：http://127.0.0.1:3012/
- 订单查询：http://127.0.0.1:3012/orders
- CDK 激活控制台：http://127.0.0.1:3012/redeem
- 管理后台：http://127.0.0.1:3012/admin/login

## 生产部署（PostgreSQL 16 + Docker Compose）

```bash
cd deploy
APP_MASTER_KEY=$(openssl rand -hex 32) \
ORBITCARD_API_KEY=your_key \
ORBITCARD_API_SECRET=your_secret \
docker compose up -d --build
```
