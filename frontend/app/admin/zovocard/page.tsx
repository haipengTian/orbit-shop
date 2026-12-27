"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import {
  Globe,
  RefreshCw,
  CreditCard,
  Plus,
  Eye,
  ArrowDownToLine,
  ArrowUpFromLine,
  Lock,
  Unlock,
  Trash2,
  ShieldAlert,
  Copy,
  CheckCircle2,
  TrendingDown,
  Wifi,
  Bell,
  Server,
  Ban,
  UserX,
  RotateCcw,
  ShoppingBag,
  Database,
  ExternalLink,
  Sparkles,
  Pencil,
  SlidersHorizontal,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DataTableFrame, DataTableActionCell } from "@/components/credit/data-table-frame";
import {
  AdminEmptyState,
  AdminPageHeader,
  ConfirmDialog,
  CREDIT_TABS_LIST,
  CREDIT_TAB_TRIGGER,
  StatusBadge,
  formatMoney,
} from "@/components/admin/ui-kit";

interface ZovoConfigDTO {
  enabled: boolean;
  active_env: "sandbox" | "production";
  base_url: string;
  configured: boolean;
  sandbox_app_id: string;
  sandbox_api_key: string;
  sandbox_has_key: boolean;
  sandbox_webhook_secret: string;
  prod_app_id: string;
  prod_api_key: string;
  prod_has_key: boolean;
  prod_webhook_secret: string;
  proxy_url: string;
  default_first_name: string;
  default_last_name: string;
  webhook_url: string;
}

interface ZovoBalance {
  balance: number;
  spendable_balance: number;
  account_reserve_amount: number;
  minimum_deposit_amount: number;
  currency: string;
}

interface ZovoCardProduct {
  product_code: string;
  issuer?: string;
  network: string;
  issuing_area: string;
  open_fee: number;
  recharge_fee: number;
  min_amount: number;
  max_amount: number;
  min_recharge?: number;
  restricted_merchants?: string[];
  google_chatgpt_blocked?: boolean;
}

interface ZovoCardRow {
  id: number;
  card_number?: string;
  product_code?: string;
  issuer?: string;
  network?: string;
  issuing_area?: string;
  available_amount?: number;
  min_recharge?: number;
  status?: string;
  first_name?: string;
  last_name?: string;
  created_at?: string;
}

interface ZovoCardDetail {
  card_id?: string;
  card_number?: string;
  card_number_masked?: string;
  cvv?: string;
  expire?: string;
  status?: string;
  user_name?: string;
  available_amount?: number;
  min_recharge?: number;
  product_code?: string;
  issuer?: string;
  network?: string;
  first_name?: string;
  last_name?: string;
  create_time?: string;
  card_address?: Record<string, string>;
  [key: string]: unknown;
}

interface ZovoPoolItem {
  id: number;
  upstream_provider: string;
  orbit_card_id: number;
  product_code: string;
  masked_card_no: string;
  status: string;
  usage_count: number;
  max_usage: number;
  locked_by_order_no: string;
  note: string;
}

interface GPTPriceRow {
  country_code: string;
  currency: string;
  currency_symbol: string;
  plan: string;
  amount: number;
  usd_amount?: number;
  tax_percent?: number;
  card_price?: {
    bin: string;
    units_per_usd: number;
    usd_amount: number;
    observed_at: string;
  };
}

interface CardBinRateRow {
  bin: string;
  issuer: string;
  network: string;
  product_codes?: string[];
  currency: string;
  units_per_usd: number;
  reference_units_per_usd?: number;
  markup_percent?: number;
  observed_at: string;
}

interface ProxyPlan {
  plan_key: string;
  isp_location_cn: string;
  isp_location: string;
  days: number;
  price: number;
  isp_type: number;
}

interface ProxyIPRow {
  id: number;
  ip: string;
  direct_ip: string;
  isp_location_cn: string;
  isp_location: string;
  plan_key: string;
  days: number;
  price: number;
  expire_time: string;
  renewal_status?: string;
}

interface WebhookLogRow {
  id: number;
  event_type: string;
  card_id: number;
  masked_card_no: string;
  merchant_name: string;
  amount: string;
  currency: string;
  otp?: string;
  summary: string;
  created_at: string;
}

interface ZovoCardRule {
  product: string;
  count_failures: boolean;
  light_max_uses: number;
  pro20_max_uses: number;
  select_mode: string;
  strict_select: boolean;
  auto_switch_on_fail: boolean;
  max_auto_switches: number;
}

interface ZovoRegistryPlan {
  key: string;
  product: string;
  label: string;
  checkout_currency?: string;
  checkout_amount_minor?: number;
  service_fee_usd_minor?: number;
  purchasable?: boolean;
  is_credit?: boolean;
}

interface ZovoCatalogEntry {
  product: string;
  available: boolean;
  error?: string;
  data?: {
    registry?: ZovoRegistryPlan[];
    payment_regions?: {
      country?: string;
      code?: string;
      currency?: string;
      gemini_plans?: Record<string, { currency: string; amount_micros: number; usd_approx_minor: number }>;
    }[];
  };
}

interface CatalogRowItem {
  id: string;
  product: string;
  planKey: string;
  label: string;
  currency: string;
  region: string;
  localPriceText?: string;
  regionNote?: string;
  isLowestRegion?: boolean;
  estUSD: number;
  serviceFeeUSD: number;
  purchasable: boolean;
}

const PRODUCT_META: Record<
  string,
  { name: string; category: string; accent: "emerald" | "blue" | "violet" | "amber"; prefix: string; credTip: string; autoCancel: string }
> = {
  gemini: {
    name: "Google Gemini",
    category: "Gemini",
    accent: "blue",
    prefix: "GEM",
    credTip: "支持 Google 登录 Cookie JSON 或 `邮箱----密码`（开启 2FA 请用 `邮箱----密码----TOTP密钥`）",
    autoCancel: "开通成功后自动取消续费，本期权益保留至到期。",
  },
  claude: {
    name: "Claude AI",
    category: "Claude",
    accent: "amber",
    prefix: "CLD",
    credTip: "在兑换控制台粘贴 Claude 登录 Cookie 中的 `sessionKey`（以 `sk-ant-...` 开头）",
    autoCancel: "请在 Claude 账号设置中按需管理自动续费。",
  },
  grok: {
    name: "Grok (x.ai)",
    category: "Grok",
    accent: "violet",
    prefix: "GRK",
    credTip: "在兑换控制台粘贴 grok.com 的 `sso` Cookie 值（`eyJ...`）",
    autoCancel: "开通成功后自动取消续费，避免次月意外扣款。",
  },
  nous: {
    name: "Hermes (Nous)",
    category: "Hermes",
    accent: "emerald",
    prefix: "HRM",
    credTip: "支持含 `nas-session` 的 Cookie 串，或 `邮箱----收信链接`",
    autoCancel: "开通成功后自动取消续费。",
  },
  opencode: {
    name: "opencode.ai",
    category: "opencode",
    accent: "blue",
    prefix: "OPC",
    credTip: "粘贴 opencode.ai 登录 Cookie `__Host-console_session`（`st_...` 令牌）",
    autoCancel: "开通成功后自动取消续费。",
  },
  x: {
    name: "X Premium",
    category: "X Premium",
    accent: "violet",
    prefix: "XPR",
    credTip: "粘贴 x.com 登录 Cookie 中的 `auth_token`",
    autoCancel: "请在 X 账号设置中管理自动续费。",
  },
  devin: {
    name: "Devin AI",
    category: "Devin",
    accent: "emerald",
    prefix: "DVN",
    credTip: "支持 `邮箱----密码` 或 `auth1_...` 登录令牌",
    autoCancel: "请在 Devin 账单设置中管理自动续费。",
  },
  gpt: {
    name: "ChatGPT",
    category: "AI 订阅",
    accent: "emerald",
    prefix: "GPT",
    credTip: "粘贴 `chatgpt.com/api/auth/session` 完整 Session JSON（含 accessToken 与 statsigContext）",
    autoCancel: "开通成功后自动取消续费。",
  },
};

function resolveGeminiLowestRegion(
  planKey: string,
  regions: ZovoCatalogEntry["data"] | undefined,
  fxRates: Record<string, number>,
  binRates: CardBinRateRow[]
): { region: string; currency: string; usd: number; localText?: string; note?: string; isLowest: boolean } | null {
  const list = regions?.payment_regions || [];
  if (list.length === 0) return null;

  const candidates: { region: string; currency: string; usd: number; localText: string }[] = [];
  for (const reg of list) {
    const gp = reg.gemini_plans?.[planKey];
    if (!gp) continue;
    const country = (reg.country || reg.code || "").toUpperCase();
    const cur = (gp.currency || reg.currency || "USD").toUpperCase();
    const localAmt = gp.amount_micros > 0 ? gp.amount_micros / 1_000_000 : 0;

    let usd = 0;
    if (cur === "USD" && localAmt > 0) {
      usd = localAmt;
    } else if (localAmt > 0) {
      // Prefer real best BIN FX rate for this currency if observed; fallback to live FX rate; then Zovo approx
      const matchingBins = binRates.filter((b) => b.currency.toUpperCase() === cur && b.units_per_usd > 0);
      const bestBinUnits = matchingBins.length > 0 ? Math.max(...matchingBins.map((b) => b.units_per_usd)) : 0;
      const unitsPerUSD = bestBinUnits || fxRates[cur] || 0;
      if (unitsPerUSD > 0) {
        usd = localAmt / unitsPerUSD;
      } else if (gp.usd_approx_minor > 0) {
        usd = gp.usd_approx_minor / 100;
      }
    } else if (gp.usd_approx_minor > 0) {
      usd = gp.usd_approx_minor / 100;
    }

    if (usd > 0 && country) {
      const sym = cur === "JPY" ? "¥" : cur === "USD" ? "$" : `${cur} `;
      const localText =
        cur === "JPY" ? `${sym}${Math.round(localAmt).toLocaleString()}` : `${sym}${localAmt > 0 ? localAmt.toFixed(2) : usd.toFixed(2)}`;
      candidates.push({ region: country, currency: cur, usd, localText });
    }
  }

  if (candidates.length === 0) return null;
  candidates.sort((a, b) => a.usd - b.usd);
  const best = candidates[0];
  const otherSummary = candidates
    .slice(1)
    .map((c) => `${c.region} $${c.usd.toFixed(2)}`)
    .join(" / ");
  return {
    region: best.region,
    currency: best.currency,
    usd: best.usd,
    localText: best.localText,
    note: otherSummary ? `低于 ${otherSummary}` : undefined,
    isLowest: candidates.length > 1,
  };
}

function estimatePlanUSD(
  product: string,
  plan: ZovoRegistryPlan,
  fxRates: Record<string, number>
): number {
  const cur = (plan.checkout_currency || "USD").toUpperCase();
  const minor = plan.checkout_amount_minor || 0;
  if (cur === "USD" && minor > 0) return minor / 100;
  if (cur === "JPY" && minor > 0) return minor / (fxRates.JPY || 155);
  if (cur === "PHP" && minor > 0) return minor / 100 / (fxRates.PHP || 58.5);
  const fallbackMap: Record<string, number> = {
    ai_plus_monthly: 4.99,
    ai_pro_monthly: 19.99,
    ai_pro_yearly: 199.99,
    ai_ultra_20tb_monthly: 99.99,
    ai_ultra_monthly: 249.99,
    hermes_plus: 20,
    hermes_super: 100,
    hermes_ultra: 200,
    go: 10,
    go_3mo: 28.5,
    go_6mo: 55.5,
    go_yr: 108,
    go_plus: 40,
    go_plus_3mo: 114,
    go_plus_6mo: 222,
    go_plus_yr: 432,
    go_teams: 20,
    plus: 16,
    plus_half: 9,
    plus_auto: 16,
    pro_5x: 88,
    pro_20x: 145,
    pro_50x: 430,
  };
  return fallbackMap[plan.key] || 20;
}

function maskPAN(pan?: string): string {
  if (!pan) return "-";
  if (pan.includes("*")) return pan;
  if (pan.length >= 10) return `${pan.slice(0, 6)}******${pan.slice(-4)}`;
  return pan;
}

function groupPAN(raw?: string): string {
  if (!raw) return "••••  ••••  ••••  ••••";
  return raw.replace(/\s+/g, "").replace(/(.{4})/g, "$1  ").trim();
}

export default function AdminZovoCardPage() {
  // Config & Balance
  const [cfg, setCfg] = useState<ZovoConfigDTO | null>(null);
  const [balance, setBalance] = useState<ZovoBalance | null>(null);
  const [savingCfg, setSavingCfg] = useState(false);
  const [testing, setTesting] = useState(false);

  // Cards & Pool
  const [cards, setCards] = useState<ZovoCardRow[]>([]);
  const [cardProducts, setCardProducts] = useState<ZovoCardProduct[]>([]);
  const [poolItems, setPoolItems] = useState<ZovoPoolItem[]>([]);
  const [loadingCards, setLoadingCards] = useState(false);
  const [openCardDialog, setOpenCardDialog] = useState(false);
  const [newProdCode, setNewProdCode] = useState("");
  const [newInitAmt, setNewInitAmt] = useState("20");
  const [newMaxUse, setNewMaxUse] = useState("3");
  const [newFirstName, setNewFirstName] = useState("Alex");
  const [newLastName, setNewLastName] = useState("Chen");
  const [openingCard, setOpeningCard] = useState(false);

  // Card Detail & Fund
  const [detailDialog, setDetailDialog] = useState<{
    open: boolean;
    cardId: number;
    data: ZovoCardDetail | null;
    sensitive: boolean;
    openaiPrices?: { tier: string; label: string; amount: number; found: boolean; time: string }[];
  }>({ open: false, cardId: 0, data: null, sensitive: false });

  const [fundDialog, setFundDialog] = useState<{
    open: boolean;
    cardId: number;
    action: "recharge" | "refund";
    amount: string;
  }>({ open: false, cardId: 0, action: "recharge", amount: "20" });
  const [deleteCardId, setDeleteCardId] = useState<number | null>(null);
  const [deletingCard, setDeletingCard] = useState(false);

  // Local ZovoCard Pool Edit / Remove & Upstream Card Rules
  const [editPoolDialog, setEditPoolDialog] = useState<{
    open: boolean;
    item: ZovoPoolItem | null;
    maxUsage: string;
    status: string;
    note: string;
  }>({ open: false, item: null, maxUsage: "3", status: "active", note: "" });
  const [savingPoolItem, setSavingPoolItem] = useState(false);
  const [removePoolTarget, setRemovePoolTarget] = useState<ZovoPoolItem | null>(null);
  const [removingPoolItem, setRemovingPoolItem] = useState(false);
  const [resettingUsage, setResettingUsage] = useState(false);
  const [cardRulesDialog, setCardRulesDialog] = useState<{
    open: boolean;
    loading: boolean;
    saving: boolean;
    rules: ZovoCardRule[];
    activeProduct: string;
    form: ZovoCardRule;
  }>({
    open: false,
    loading: false,
    saving: false,
    rules: [],
    activeProduct: "gpt",
    form: {
      product: "gpt",
      count_failures: false,
      light_max_uses: 3,
      pro20_max_uses: 1,
      select_mode: "least_used",
      strict_select: false,
      auto_switch_on_fail: true,
      max_auto_switches: 2,
    },
  });

  // Global GPT Pricing & FX
  const [gptPrices, setGptPrices] = useState<GPTPriceRow[]>([]);
  const [binRates, setBinRates] = useState<CardBinRateRow[]>([]);
  const [pricePlanFilter, setPricePlanFilter] = useState("plus");
  const [loadingFX, setLoadingFX] = useState(false);

  // Static Residential Proxy IPs
  const [proxyPlans, setProxyPlans] = useState<ProxyPlan[]>([]);
  const [proxyIPs, setProxyIPs] = useState<ProxyIPRow[]>([]);
  const [ispType, setIspType] = useState("0");
  const [loadingProxy, setLoadingProxy] = useState(false);
  const [deviceDialog, setDeviceDialog] = useState<{
    open: boolean;
    proxyId: number;
    connected: string[];
    banned: string[];
  }>({ open: false, proxyId: 0, connected: [], banned: [] });
  const [renewDialog, setRenewDialog] = useState<{
    open: boolean;
    proxyId: number;
    days: number;
    price: number;
    currentExpire: string;
  }>({ open: false, proxyId: 0, days: 30, price: 0, currentExpire: "" });

  // Multi-product Direct Catalog & Proxy Pricing
  const [catalogEntries, setCatalogEntries] = useState<ZovoCatalogEntry[]>([]);
  const [catalogFilter, setCatalogFilter] = useState("all");
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [defaultCardProductCode, setDefaultCardProductCode] = useState("");
  const [fxRateCNY, setFxRateCNY] = useState("7.20");
  const [fxMeta, setFxMeta] = useState<{ source: string; updatedAt: string } | null>(null);
  const [liveFxRates, setLiveFxRates] = useState<Record<string, number>>({});
  const [openCardFeeUSD, setOpenCardFeeUSD] = useState("1.50");
  const [cardMaxUsesForCost, setCardMaxUsesForCost] = useState("3");
  const [rechargeFeePct, setRechargeFeePct] = useState("0");
  const [customPricesCNY, setCustomPricesCNY] = useState<Record<string, string>>({});
  const [proxyPricesCNY, setProxyPricesCNY] = useState<Record<string, string>>({});
  const [existingProductKeys, setExistingProductKeys] = useState<Set<string>>(new Set());
  const [publishingKey, setPublishingKey] = useState<string | null>(null);

  // Webhooks & 3DS
  const [webhooks, setWebhooks] = useState<WebhookLogRow[]>([]);
  const [whFilter, setWhFilter] = useState("all");

  const copyText = (text: string, label: string) => {
    if (!text) return;
    navigator.clipboard.writeText(text);
    toast.success(`已复制${label}`);
  };

  const loadConfigAndBalance = useCallback(async () => {
    try {
      const c = await apiRequest<ZovoConfigDTO>("/api/v1/admin/zovo/config");
      setCfg(c);
      setNewFirstName(c.default_first_name || "Alex");
      setNewLastName(c.default_last_name || "Chen");
      if (c.configured) {
        const b = await apiRequest<{ balance?: ZovoBalance }>("/api/v1/admin/zovo/balance");
        setBalance(b.balance || null);
      } else {
        setBalance(null);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载 ZovoCard 配置失败");
    }
  }, []);

  const loadCardsAndPool = useCallback(async (sync = false) => {
    setLoadingCards(true);
    try {
      const [cRes, pRes] = await Promise.allSettled([
        apiRequest<{ list?: ZovoCardRow[] }>(`/api/v1/admin/zovo/cards?page=1&page_size=50${sync ? "&sync=1" : ""}`),
        apiRequest<{ pool: ZovoPoolItem[] }>("/api/v1/admin/card-pool?provider=zovocard"),
      ]);
      if (cRes.status === "fulfilled") setCards(cRes.value.list || []);
      if (pRes.status === "fulfilled") setPoolItems(pRes.value.pool || []);
    } finally {
      setLoadingCards(false);
    }
  }, []);

  const loadFX = useCallback(async () => {
    setLoadingFX(true);
    try {
      const [gRes, bRes] = await Promise.allSettled([
        apiRequest<{ prices?: GPTPriceRow[] }>("/api/v1/admin/zovo/fx/gpt-pricing?plan=plus,pro_5x,pro_20x,pro_50x&bin=lowest"),
        apiRequest<{ rates?: CardBinRateRow[] }>("/api/v1/admin/zovo/fx/card-bins"),
      ]);
      if (gRes.status === "fulfilled") setGptPrices(gRes.value.prices || []);
      if (bRes.status === "fulfilled") setBinRates(bRes.value.rates || []);
    } finally {
      setLoadingFX(false);
    }
  }, []);

  const loadProxy = useCallback(async (typeVal = ispType) => {
    setLoadingProxy(true);
    try {
      const [plRes, ipRes] = await Promise.allSettled([
        apiRequest<ProxyPlan[]>(`/api/v1/admin/zovo/proxy/plans?isp_type=${typeVal}`),
        apiRequest<ProxyIPRow[]>("/api/v1/admin/zovo/proxy/ips"),
      ]);
      if (plRes.status === "fulfilled") setProxyPlans(plRes.value || []);
      if (ipRes.status === "fulfilled") setProxyIPs(ipRes.value || []);
    } finally {
      setLoadingProxy(false);
    }
  }, [ispType]);

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const [catRes, localRes, prodRes, fxRes] = await Promise.allSettled([
        apiRequest<{
          products?: ZovoCatalogEntry[];
          usd_cny?: { rate?: number; source?: string; updated_at?: string };
          fx_rates?: Record<string, number>;
        }>("/api/v1/admin/zovo/direct/catalog"),
        apiRequest<{ list?: { upstream_provider?: string; service_code?: string; plan_type?: string }[] }>(
          "/api/v1/admin/products"
        ),
        apiRequest<ZovoCardProduct[]>("/api/v1/admin/zovo/products"),
        apiRequest<{ pricing?: { prices?: GPTPriceRow[] }; card_bins?: { rates?: CardBinRateRow[] } }>(
          "/api/v1/admin/zovo/pricing-fx"
        ),
      ]);
      if (catRes.status === "fulfilled") {
        setCatalogEntries(catRes.value.products || []);
        if (catRes.value.fx_rates) {
          setLiveFxRates(catRes.value.fx_rates);
        }
        const liveRate = catRes.value.usd_cny?.rate;
        if (liveRate && liveRate > 1) {
          setFxRateCNY(liveRate.toFixed(3));
          setFxMeta({
            source: catRes.value.usd_cny?.source || "实时参考汇率",
            updatedAt: catRes.value.usd_cny?.updated_at || "",
          });
        }
      }
      if (localRes.status === "fulfilled") {
        const set = new Set<string>();
        (localRes.value.list || []).forEach((p) => {
          if (p.upstream_provider === "zovocard") {
            set.add(`${p.service_code}:${p.plan_type}`);
          }
        });
        setExistingProductKeys(set);
      }
      if (prodRes.status === "fulfilled" && prodRes.value?.length) {
        setCardProducts(prodRes.value);
        const gptAllowed = prodRes.value.filter((p) => !p.google_chatgpt_blocked);
        const pool = gptAllowed.length > 0 ? gptAllowed : prodRes.value;
        const cheapestCard = [...pool].sort((a, b) => (a.open_fee || 0) - (b.open_fee || 0))[0];
        if (cheapestCard) {
          setDefaultCardProductCode((prev) => prev || cheapestCard.product_code);
          setOpenCardFeeUSD(String(Number(cheapestCard.open_fee || 0).toFixed(2)));
          setRechargeFeePct(String(Number((cheapestCard.recharge_fee || 0) * 100).toFixed(2)));
        }
      }
      if (fxRes.status === "fulfilled") {
        if (fxRes.value.pricing?.prices?.length) {
          setGptPrices(fxRes.value.pricing.prices);
        }
        if (fxRes.value.card_bins?.rates?.length) {
          setBinRates(fxRes.value.card_bins.rates);
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载多产品目录失败");
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  const loadWebhooks = useCallback(async () => {
    try {
      const res = await apiRequest<{ list: WebhookLogRow[] }>(
        `/api/v1/admin/zovo/webhooks?event_type=${encodeURIComponent(whFilter)}`
      );
      setWebhooks(res.list || []);
    } catch {
      // ignore
    }
  }, [whFilter]);

  useEffect(() => {
    loadConfigAndBalance();
    loadCardsAndPool(false);
    loadProxy("0");
    loadCatalog();
    loadWebhooks();
  }, [loadConfigAndBalance, loadCardsAndPool, loadProxy, loadCatalog, loadWebhooks]);

  async function saveConfig(override?: Partial<ZovoConfigDTO>) {
    if (!cfg) return;
    const next = { ...cfg, ...override };
    setSavingCfg(true);
    try {
      const updated = await apiRequest<ZovoConfigDTO>("/api/v1/admin/zovo/config", {
        method: "PUT",
        body: JSON.stringify(next),
      });
      setCfg(updated);
      toast.success(
        `已保存（当前：${updated.active_env === "production" ? "生产环境" : "沙盒环境"}）`
      );
      if (updated.configured) {
        loadConfigAndBalance();
        loadCardsAndPool(false);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSavingCfg(false);
    }
  }

  async function testConnection() {
    setTesting(true);
    try {
      const res = await apiRequest<{ active_env: string; balance: ZovoBalance }>("/api/v1/admin/zovo/test", {
        method: "POST",
      });
      setBalance(res.balance);
      toast.success(
        `连接成功（${res.active_env === "production" ? "生产" : "沙盒"}）· 可消费余额 $${formatMoney(res.balance.spendable_balance)}`
      );
      loadCardsAndPool(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "连接测试失败");
    } finally {
      setTesting(false);
    }
  }

  async function openNewCardModal() {
    setOpenCardDialog(true);
    try {
      const list = await apiRequest<ZovoCardProduct[]>("/api/v1/admin/zovo/products");
      setCardProducts(list || []);
      if (list?.length && !newProdCode) {
        const preferred = list.find((p) => !p.google_chatgpt_blocked) || list[0];
        setNewProdCode(preferred.product_code);
        if (preferred.min_amount) setNewInitAmt(String(preferred.min_amount));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "拉取 ZovoCard 产品失败");
    }
  }

  async function submitOpenCard() {
    setOpeningCard(true);
    try {
      const res = await apiRequest<{ id: number; max_usage: number }>("/api/v1/admin/zovo/cards", {
        method: "POST",
        body: JSON.stringify({
          product_code: newProdCode.trim(),
          first_name: newFirstName.trim(),
          last_name: newLastName.trim(),
          init_amount: Number(newInitAmt) || 20,
          max_usage: Math.max(1, Number(newMaxUse) || 3),
        }),
      });
      toast.success(`开卡成功！ZovoCard #${res.id} 已自动加入卡池（上限 ${res.max_usage} 次）`);
      setOpenCardDialog(false);
      loadCardsAndPool(true);
      loadConfigAndBalance();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "开卡失败");
    } finally {
      setOpeningCard(false);
    }
  }

  async function viewCardDetail(cardId: number, reveal = false) {
    try {
      const [detail, openaiRes] = await Promise.allSettled([
        apiRequest<ZovoCardDetail>(`/api/v1/admin/zovo/cards/${cardId}/detail`, {
          method: "POST",
          body: JSON.stringify({ reveal_sensitive: reveal }),
        }),
        apiRequest<{ tier: string; label: string; amount: number; found: boolean; time: string }[]>(
          `/api/v1/admin/zovo/cards/${cardId}/openai-payments`
        ),
      ]);
      if (detail.status === "fulfilled") {
        setDetailDialog({
          open: true,
          cardId,
          data: detail.value,
          sensitive: reveal,
          openaiPrices: openaiRes.status === "fulfilled" ? openaiRes.value : undefined,
        });
        if (reveal) toast.warning("已记录敏感卡密审计日志");
      } else {
        throw detail.reason;
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "查询卡详情失败");
    }
  }

  async function submitFund() {
    try {
      const res = await apiRequest<{ pending?: boolean }>(
        `/api/v1/admin/zovo/cards/${fundDialog.cardId}/${fundDialog.action}`,
        {
          method: "POST",
          body: JSON.stringify({ amount: Number(fundDialog.amount) }),
        }
      );
      if (res.pending) {
        toast.info("上游已受理（异步确认中），请稍后刷新核对，切勿重复提交");
      } else {
        toast.success(fundDialog.action === "recharge" ? "充值成功" : "退款已退回余额");
      }
      setFundDialog((prev) => ({ ...prev, open: false }));
      loadCardsAndPool(true);
      loadConfigAndBalance();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败");
    }
  }

  async function toggleFreeze(cardId: number, freeze: boolean) {
    try {
      await apiRequest(`/api/v1/admin/zovo/cards/${cardId}/freeze`, {
        method: "POST",
        body: JSON.stringify({ freeze }),
      });
      toast.success(freeze ? "已冻结" : "已解冻");
      loadCardsAndPool(true);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败");
    }
  }

  async function confirmDeleteZovoCard() {
    if (!deleteCardId) return;
    setDeletingCard(true);
    try {
      const res = await apiRequest<{ pending?: boolean }>(`/api/v1/admin/zovo/cards/${deleteCardId}/delete`, {
        method: "POST",
      });
      toast.success(res.pending ? "删卡已受理（异步确认中）" : "删卡成功，余额已退回");
      setDeleteCardId(null);
      loadCardsAndPool(true);
      loadConfigAndBalance();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删卡失败");
    } finally {
      setDeletingCard(false);
    }
  }

  async function addCardToZovoPool(c: ZovoCardRow) {
    try {
      await apiRequest("/api/v1/admin/card-pool", {
        method: "POST",
        body: JSON.stringify({
          upstream_provider: "zovocard",
          orbit_card_id: c.id,
          product_code: c.product_code || "",
          masked_card_no: maskPAN(c.card_number),
          max_usage: 3,
          note: "ZovoCard 一键入池（默认一卡3充）",
        }),
      });
      toast.success(`ZovoCard #${c.id} 已加入本地卡池（上限 3 次）`);
      loadCardsAndPool(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "入池失败");
    }
  }

  async function savePoolItemEdit() {
    if (!editPoolDialog.item) return;
    setSavingPoolItem(true);
    try {
      const maxUse = Math.max(1, Number(editPoolDialog.maxUsage) || 1);
      await apiRequest(`/api/v1/admin/card-pool/${editPoolDialog.item.id}`, {
        method: "PUT",
        body: JSON.stringify({
          max_usage: maxUse,
          status: editPoolDialog.status,
          note: editPoolDialog.note,
        }),
      });
      toast.success(`已更新卡池配置（上限 ${maxUse} 次）`);
      setEditPoolDialog((prev) => ({ ...prev, open: false, item: null }));
      loadCardsAndPool(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "更新卡池项失败");
    } finally {
      setSavingPoolItem(false);
    }
  }

  async function confirmRemovePoolItem() {
    if (!removePoolTarget) return;
    setRemovingPoolItem(true);
    try {
      await apiRequest(`/api/v1/admin/card-pool/${removePoolTarget.id}`, {
        method: "DELETE",
      });
      toast.success(`已将 ZovoCard #${removePoolTarget.orbit_card_id} 移出本地卡池`);
      setRemovePoolTarget(null);
      loadCardsAndPool(false);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "移出卡池失败");
    } finally {
      setRemovingPoolItem(false);
    }
  }

  async function handleResetFailedUsage() {
    setResettingUsage(true);
    try {
      await apiRequest("/api/v1/admin/zovo/direct/reset-usage", {
        method: "POST",
        body: JSON.stringify({ card_ids: [], scope: "failed" }),
      });
      toast.success("已一键清理所有卡片的失败冷却记录");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "清理失败冷却失败");
    } finally {
      setResettingUsage(false);
    }
  }

  async function openCardRulesModal() {
    setCardRulesDialog((prev) => ({ ...prev, open: true, loading: true }));
    try {
      const res = await apiRequest<ZovoCardRule[] | { rules?: ZovoCardRule[]; list?: ZovoCardRule[] }>(
        "/api/v1/admin/zovo/direct/card-rules"
      );
      const list: ZovoCardRule[] = Array.isArray(res) ? res : res?.rules || res?.list || [];
      const first = list.find((r) => r.product === "gpt") || list[0];
      setCardRulesDialog((prev) => ({
        ...prev,
        loading: false,
        rules: list,
        activeProduct: first?.product || prev.activeProduct,
        form: first ? { ...first } : prev.form,
      }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "读取上游选卡规则失败");
      setCardRulesDialog((prev) => ({ ...prev, loading: false }));
    }
  }

  async function saveCardRule() {
    setCardRulesDialog((prev) => ({ ...prev, saving: true }));
    try {
      await apiRequest("/api/v1/admin/zovo/direct/card-rules", {
        method: "PUT",
        body: JSON.stringify(cardRulesDialog.form),
      });
      toast.success(`已更新 ZovoCard ${cardRulesDialog.form.product} 上游选卡规则`);
      setCardRulesDialog((prev) => ({ ...prev, saving: false, open: false }));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存上游选卡规则失败");
      setCardRulesDialog((prev) => ({ ...prev, saving: false }));
    }
  }

  // Supported GPT direct regions from ZovoCard (typically PH, US, JP, CL, EG)
  const gptSupportedCountries = (() => {
    const gptEntry = catalogEntries.find((e) => e.product === "gpt");
    const regs = gptEntry?.data?.payment_regions || [];
    const set = new Set<string>();
    regs.forEach((r) => {
      const code = (r.country || r.code || "").toUpperCase();
      if (code) set.add(code);
    });
    return set;
  })();

  const lowestGptPriceMap = (() => {
    const map: Record<string, { usd: number; country: string; currency: string; bin: string; localText: string }> = {};
    for (const row of gptPrices) {
      if (gptSupportedCountries.size > 0 && !gptSupportedCountries.has(row.country_code.toUpperCase())) {
        continue;
      }
      const usd = row.card_price?.usd_amount ?? row.usd_amount ?? 0;
      if (usd <= 0) continue;
      if (!map[row.plan] || usd < map[row.plan].usd) {
        map[row.plan] = {
          usd,
          country: row.country_code,
          currency: row.currency,
          bin: row.card_price?.bin || "",
          localText: `${row.currency_symbol || ""}${row.amount}`,
        };
      }
    }
    return map;
  })();

  const catalogRows: CatalogRowItem[] = catalogEntries.flatMap((entry) => {
    if (!entry.available || !entry.data?.registry) return [];
    return entry.data.registry
      .filter((r) => r.purchasable !== false)
      .map((r) => {
        const isGPT = entry.product === "gpt";
        const isGemini = entry.product === "gemini";
        let region = isGPT ? "PH" : "US";
        let currency = isGPT ? "PHP" : (r.checkout_currency || "USD");
        let estUSD = estimatePlanUSD(entry.product, r, liveFxRates);
        let localPriceText: string | undefined;
        let regionNote: string | undefined;
        let isLowestRegion = false;

        if (isGemini) {
          const bestGem = resolveGeminiLowestRegion(r.key, entry.data, liveFxRates, binRates);
          if (bestGem) {
            region = bestGem.region;
            currency = bestGem.currency;
            estUSD = bestGem.usd;
            localPriceText = bestGem.localText;
            regionNote = bestGem.note;
            isLowestRegion = bestGem.isLowest;
          }
        } else if (isGPT) {
          // Use real lowest supported direct region price for GPT plans
          const liveLow = lowestGptPriceMap[r.key];
          if (liveLow) {
            estUSD = liveLow.usd;
            region = liveLow.country;
            currency = liveLow.currency;
            localPriceText = liveLow.localText;
            regionNote = liveLow.bin ? `最优 BIN ${liveLow.bin}` : undefined;
            isLowestRegion = true;
          } else if (r.key === "plus_half" && lowestGptPriceMap.plus) {
            estUSD = lowestGptPriceMap.plus.usd * 0.5;
            region = lowestGptPriceMap.plus.country;
            currency = lowestGptPriceMap.plus.currency;
            localPriceText = `半价(${lowestGptPriceMap.plus.localText}×0.5)`;
            isLowestRegion = true;
          } else if (r.key === "plus_auto" && lowestGptPriceMap.plus) {
            estUSD = lowestGptPriceMap.plus.usd;
            region = lowestGptPriceMap.plus.country;
            currency = lowestGptPriceMap.plus.currency;
            localPriceText = lowestGptPriceMap.plus.localText;
            isLowestRegion = true;
          }
        } else {
          regionNote = "官方美元恒价";
        }

        return {
          id: `${entry.product}:${r.key}`,
          product: entry.product,
          planKey: r.key,
          label: r.label || r.key,
          currency,
          region,
          localPriceText,
          regionNote,
          isLowestRegion,
          estUSD,
          serviceFeeUSD: (r.service_fee_usd_minor || 0) / 100,
          purchasable: r.purchasable !== false,
        };
      });
  });

  const filteredCatalogRows = catalogRows.filter(
    (r) => catalogFilter === "all" || r.product === catalogFilter
  );

  const usdToCny = Math.max(1, Number(fxRateCNY) || 7.3);
  const openFeeNum = Math.max(0, Number(openCardFeeUSD) || 0);
  const maxUsesNum = Math.max(1, Math.round(Number(cardMaxUsesForCost) || 3));
  const amortizedOpenFeeUSD = openFeeNum / maxUsesNum;
  const rechargeRate = Math.max(0, Number(rechargeFeePct) || 0) / 100;

  function calcDirectCostBreakdown(row: CatalogRowItem) {
    const planUSD = row.estUSD;
    const rechargeFeeUSD = planUSD * rechargeRate;
    const opFeeUSD = row.serviceFeeUSD;
    const totalUSD = planUSD + amortizedOpenFeeUSD + rechargeFeeUSD + opFeeUSD;
    const totalCNY = totalUSD * usdToCny;
    return { planUSD, amortizedOpenFeeUSD, rechargeFeeUSD, opFeeUSD, totalUSD, totalCNY };
  }

  async function publishDirectPlan(row: CatalogRowItem) {
    const meta = PRODUCT_META[row.product] || PRODUCT_META.gpt;
    const bd = calcDirectCostBreakdown(row);
    const costCNY = bd.totalCNY.toFixed(2);
    const suggestedCNY = Math.max(15, Math.ceil(bd.totalCNY * 1.25)).toFixed(2);
    const saleCNY = (customPricesCNY[row.id] || suggestedCNY).trim();
    const requiredBal = Math.max(5, Math.ceil(row.estUSD + 1)).toFixed(2);
    const initCardAmt = Math.max(20, Math.ceil(row.estUSD + 2)).toFixed(2);
    const badgeShort = row.label
      .replace(/^Google\s+AI\s+/i, "")
      .replace(/^Claude\s+/i, "")
      .replace(/^Grok\s+/i, "")
      .replace(/^Hermes\s+/i, "")
      .replace(/^opencode\s+/i, "")
      .slice(0, 14);

    const cleanTitle = row.label.toLowerCase().startsWith(meta.name.split(" ")[0].toLowerCase())
      ? `${row.label} 自助直充`
      : `${meta.name} ${row.label} 自助直充`;

    setPublishingKey(row.id);
    try {
      await apiRequest("/api/v1/admin/products", {
        method: "POST",
        body: JSON.stringify({
          title: cleanTitle,
          subtitle: `ZovoCard 官方直充通道 · 付款秒发卡密 · 极速激活本人账号`,
          slug: `zovo-${row.product}-${row.planKey}`.toLowerCase().replace(/[^a-z0-9-]+/g, "-"),
          category: meta.category,
          badge_text: "AI 直充",
          accent_color: meta.accent,
          plan_badge: badgeShort,
          upstream_provider: "zovocard",
          fulfillment_type: "subscription",
          service_code: row.product,
          plan_type: row.planKey,
          payment_region: row.region,
          payment_currency: row.currency,
          cost_cny: costCNY,
          price_cny: saleCNY,
          original_price_cny: (Number(saleCNY) * 1.2).toFixed(2),
          card_mode: "pool_or_create",
          orbit_product_code: defaultCardProductCode,
          initial_card_amount: initCardAmt,
          required_card_balance: requiredBal,
          card_max_usage: maxUsesNum,
          single_use_card: maxUsesNum === 1,
          auto_recharge_card: true,
          min_recharge_amount: "10.00",
          reuse_account_card: true,
          stock_mode: "auto_generate",
          cdk_prefix: meta.prefix,
          show_in_redeem: true,
          enabled: true,
          sort_order: 30,
          detail_markdown: `### ${meta.name} ${row.label} 充值说明\n\n购买成功后系统自动发放专属 CDK 卡密，前往激活控制台即可直充到您自己的账号。\n\n- **所需凭据**：${meta.credTip}\n- **续费说明**：${meta.autoCancel}\n- **售后保障**：若因凭据失效或临时风控导致充值未成功，卡密将自动解锁释放供您重试。`,
        }),
      });
      const profit = Number(saleCNY) - Number(costCNY);
      toast.success(`已一键上架「${meta.name} ${row.label}」（成本 ¥${costCNY} · 售价 ¥${saleCNY} · 预计盈利 ${profit >= 0 ? "+" : ""}¥${profit.toFixed(2)}）`);
      setExistingProductKeys((prev) => new Set(prev).add(row.id));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "上架失败（可能已存在同 Slug 商品）");
    } finally {
      setPublishingKey(null);
    }
  }

  async function publishProxyAsProduct(plan: ProxyPlan) {
    const costCNY = (plan.price * usdToCny).toFixed(2);
    const suggestedCNY = Math.max(15, Math.ceil(plan.price * usdToCny * 1.35)).toFixed(2);
    const saleCNY = (proxyPricesCNY[plan.plan_key] || suggestedCNY).trim();
    try {
      await apiRequest("/api/v1/admin/products", {
        method: "POST",
        body: JSON.stringify({
          title: `${plan.isp_location_cn} ${plan.isp_type === 0 ? "独享" : "共享"}静态家宽 IP (${plan.days}天)`,
          subtitle: `原生住宅静态 IP · 含中转线路 · 支持 HTTP/HTTPS/SOCKS5`,
          slug: `proxy-${plan.plan_key.toLowerCase()}`,
          category: "住宅代理 IP",
          badge_text: plan.isp_type === 0 ? "独享家宽" : "共享家宽",
          accent_color: "blue",
          plan_badge: `${plan.days}天`,
          upstream_provider: "zovocard",
          fulfillment_type: "proxy_ip",
          service_code: "proxy",
          plan_type: plan.plan_key,
          proxy_plan_key: plan.plan_key,
          proxy_isp_type: plan.isp_type,
          proxy_days: plan.days,
          cost_cny: costCNY,
          price_cny: saleCNY,
          original_price_cny: (Number(saleCNY) * 1.25).toFixed(2),
          stock_mode: "auto_generate",
          show_in_redeem: false,
          enabled: true,
          sort_order: 60,
          detail_markdown: `### 静态住宅家宽代理说明\n\n- **线路地区**：${plan.isp_location_cn}（${plan.isp_location}）\n- **有效期**：${plan.days} 天\n- **交付内容**：付款后自动采购并实时发放 **原始 IP** + **高速中转线路**，同时支持 HTTP / HTTPS / SOCKS5 协议。\n- **提取方式**：付款成功后在「订单查询」页凭下单邮箱与查单密码随时提取最新中转地址。`,
        }),
      });
      const profit = Number(saleCNY) - Number(costCNY);
      toast.success(`已一键上架到商城（成本 ¥${costCNY} · 售价 ¥${saleCNY} · 预计盈利 ${profit >= 0 ? "+" : ""}¥${profit.toFixed(2)}）`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "上架失败（可能已存在同名商品）");
    }
  }

  async function openRenewModal(proxyId: number) {
    try {
      const q = await apiRequest<{ proxy_id: number; days: number; price: number; current_expire_time: string }>(
        `/api/v1/admin/zovo/proxy/ips/${proxyId}/renew-quote`
      );
      setRenewDialog({
        open: true,
        proxyId,
        days: q.days,
        price: q.price,
        currentExpire: q.current_expire_time,
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "获取续费报价失败");
    }
  }

  async function confirmProxyRenew() {
    try {
      const res = await apiRequest<{ status: string; expire_time: string }>(
        `/api/v1/admin/zovo/proxy/ips/${renewDialog.proxyId}/renew`,
        {
          method: "POST",
          body: JSON.stringify({
            expected_price: renewDialog.price,
            expected_days: renewDialog.days,
          }),
        }
      );
      toast.success(
        res.status === "succeeded"
          ? `续费成功！新到期时间：${res.expire_time}`
          : `已扣款进入核对（${res.status}），请勿重复提交`
      );
      setRenewDialog((prev) => ({ ...prev, open: false }));
      loadProxy();
      loadConfigAndBalance();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "续费失败");
    }
  }

  async function openDevicesModal(proxyId: number) {
    try {
      const d = await apiRequest<{ connected: string[]; banned: string[] }>(
        `/api/v1/admin/zovo/proxy/ips/${proxyId}/devices`
      );
      setDeviceDialog({ open: true, proxyId, connected: d.connected || [], banned: d.banned || [] });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "查询设备失败");
    }
  }

  async function operateDevice(action: "kick" | "ban" | "unban", ip: string) {
    try {
      const d = await apiRequest<{ connected: string[]; banned: string[] }>(
        `/api/v1/admin/zovo/proxy/ips/${deviceDialog.proxyId}/devices/${action}`,
        {
          method: "POST",
          body: JSON.stringify({ ip }),
        }
      );
      setDeviceDialog((prev) => ({ ...prev, connected: d.connected || [], banned: d.banned || [] }));
      toast.success(`已对 ${ip} 执行 ${action}（最多 5 分钟生效）`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "设备操作失败");
    }
  }

  // Cheapest country per plan for KPI cards
  const cheapestByPlan = (planKey: string) => {
    const rows = gptPrices
      .filter((r) => r.plan === planKey && ((r.card_price?.usd_amount ?? r.usd_amount ?? 0) > 0))
      .sort((a, b) => (a.card_price?.usd_amount ?? a.usd_amount ?? 9999) - (b.card_price?.usd_amount ?? b.usd_amount ?? 9999));
    return rows[0];
  };

  const filteredGptPrices = gptPrices
    .filter((r) => pricePlanFilter === "all" || r.plan === pricePlanFilter)
    .sort((a, b) => (a.card_price?.usd_amount ?? a.usd_amount ?? 9999) - (b.card_price?.usd_amount ?? b.usd_amount ?? 9999));

  return (
    <div className="space-y-6 pb-10">
      <AdminPageHeader
        title="ZovoCard 综合中台"
        description="支持一键切换沙盒 / 生产环境 · 多产品 AI 直充（GPT/半价/50x/Claude/Gemini/Grok/X/Devin/opencode）· 全球低价区 BIN 汇率 · 静态家宽 IP 分销 · 3DS Webhook"
        actions={
          <div className="flex items-center gap-2">
            {cfg && (
              <Badge
                variant={cfg.active_env === "production" ? "default" : "secondary"}
                className="font-mono text-xs px-2.5 py-1"
              >
                {cfg.active_env === "production" ? "PROD 生产" : "SANDBOX 沙盒"}
              </Badge>
            )}
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={testConnection} disabled={testing}>
              <CheckCircle2 className="size-3.5 mr-1.5" />
              {testing ? "测试中..." : "测试连接"}
            </Button>
          </div>
        }
      />

      {/* Balance Strip */}
      {balance && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="rounded-xl border border-border/70 bg-card p-3.5">
            <div className="text-[11px] text-muted-foreground">可消费余额 (Spendable)</div>
            <div className="font-mono text-xl font-semibold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
              ${formatMoney(balance.spendable_balance)}
            </div>
          </div>
          <div className="rounded-xl border border-border/70 bg-card p-3.5">
            <div className="text-[11px] text-muted-foreground">账面总余额</div>
            <div className="font-mono text-xl font-semibold mt-1 tabular-nums">
              ${formatMoney(balance.balance)}
            </div>
          </div>
          <div className="rounded-xl border border-border/70 bg-card p-3.5">
            <div className="text-[11px] text-muted-foreground">风控保证金锁定</div>
            <div className="font-mono text-xl font-semibold mt-1 tabular-nums">
              ${formatMoney(balance.account_reserve_amount)}
            </div>
          </div>
          <div className="rounded-xl border border-border/70 bg-card p-3.5">
            <div className="text-[11px] text-muted-foreground">链上最低充值</div>
            <div className="font-mono text-xl font-semibold mt-1 tabular-nums">
              ${formatMoney(balance.minimum_deposit_amount || 10)} U
            </div>
          </div>
        </div>
      )}

      <Tabs
        defaultValue="config"
        className="space-y-5"
        onValueChange={(v) => {
          if (v === "fx" && gptPrices.length === 0) loadFX();
          if (v === "proxy" && proxyPlans.length === 0) loadProxy();
          if (v === "webhooks") loadWebhooks();
        }}
      >
        <TabsList className={CREDIT_TABS_LIST}>
          <TabsTrigger value="config" className={CREDIT_TAB_TRIGGER}>
            <Globe className="size-3.5 mr-1.5" />
            通道与环境切换
          </TabsTrigger>
          <TabsTrigger value="cards" className={CREDIT_TAB_TRIGGER}>
            <CreditCard className="size-3.5 mr-1.5" />
            卡务与卡池 ({cards.length})
          </TabsTrigger>
          <TabsTrigger value="catalog" className={CREDIT_TAB_TRIGGER}>
            <Sparkles className="size-3.5 mr-1.5" />
            多产品一键上架 ({catalogRows.length})
          </TabsTrigger>
          <TabsTrigger value="fx" className={CREDIT_TAB_TRIGGER}>
            <TrendingDown className="size-3.5 mr-1.5" />
            全球低价区与 BIN 汇率
          </TabsTrigger>
          <TabsTrigger value="proxy" className={CREDIT_TAB_TRIGGER}>
            <Wifi className="size-3.5 mr-1.5" />
            静态家宽 IP (可售 {proxyPlans.length} / 已购 {proxyIPs.length})
          </TabsTrigger>
          <TabsTrigger value="webhooks" className={CREDIT_TAB_TRIGGER}>
            <Bell className="size-3.5 mr-1.5" />
            3DS 与 Webhook ({webhooks.length})
          </TabsTrigger>
        </TabsList>

        {/* TAB 1: CONFIG & SANDBOX/PROD SWITCH */}
        <TabsContent value="config" className="space-y-5">
          {cfg && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <div className="rounded-xl border border-border/70 bg-card p-5 space-y-4">
                <div className="flex items-center justify-between border-b border-border/60 pb-3">
                  <div>
                    <h3 className="text-sm font-semibold">全局开关与环境一键切换</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      先在沙盒完成开卡/直充/家宽全流程联调，确认无误后一键切生产
                    </p>
                  </div>
                  <Switch
                    checked={cfg.enabled}
                    onCheckedChange={(v) => setCfg({ ...cfg, enabled: v })}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => saveConfig({ active_env: "sandbox" })}
                    className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                      cfg.active_env === "sandbox"
                        ? "border-amber-500 bg-amber-500/10 ring-1 ring-amber-500/30"
                        : "border-border hover:border-border/90"
                    }`}
                  >
                    <div className="text-xs font-semibold">沙盒环境 (Sandbox)</div>
                    <div className="text-[11px] text-muted-foreground font-mono mt-1">
                      sandbox.zovocard.com
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-1">
                      {cfg.sandbox_has_key ? "✓ 已保存沙盒密钥" : "未配置密钥"}
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => saveConfig({ active_env: "production" })}
                    className={`rounded-xl border p-3.5 text-left transition-all cursor-pointer ${
                      cfg.active_env === "production"
                        ? "border-emerald-500 bg-emerald-500/10 ring-1 ring-emerald-500/30"
                        : "border-border hover:border-border/90"
                    }`}
                  >
                    <div className="text-xs font-semibold">生产环境 (Production)</div>
                    <div className="text-[11px] text-muted-foreground font-mono mt-1">
                      zovocard.com
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-1">
                      {cfg.prod_has_key ? "✓ 已保存生产密钥" : "未配置密钥"}
                    </div>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">自动开卡默认持卡人名 (first_name)</Label>
                    <Input
                      value={cfg.default_first_name}
                      onChange={(e) => setCfg({ ...cfg, default_first_name: e.target.value })}
                      placeholder="Alex"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">自动开卡默认持卡人姓 (last_name)</Label>
                    <Input
                      value={cfg.default_last_name}
                      onChange={(e) => setCfg({ ...cfg, default_last_name: e.target.value })}
                      placeholder="Chen"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label className="text-xs">Webhook 回调接收地址（复制到 ZovoCard 开发者页）</Label>
                  <div className="flex gap-2">
                    <Input readOnly value={cfg.webhook_url} className="font-mono text-xs bg-muted/40" />
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => copyText(cfg.webhook_url, "Webhook 接收地址")}
                    >
                      <Copy className="size-3.5" />
                    </Button>
                  </div>
                  <p className="text-[11px] text-muted-foreground">
                    建议在 ZovoCard 开发者页订阅事件：<code className="font-mono">gpt_direct.*</code>、
                    <code className="font-mono">card_3ds_otp</code>、<code className="font-mono">card_transaction</code>、
                    <code className="font-mono">balance_change</code>
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-border/70 bg-card p-5 space-y-4">
                <h3 className="text-sm font-semibold border-b border-border/60 pb-3">
                  沙盒与生产 API 凭据（AES-256-GCM 加密存储）
                </h3>

                <div className="space-y-3 rounded-lg border border-amber-500/25 bg-amber-500/[0.03] p-3.5">
                  <div className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                    沙盒环境凭据（sandbox.zovocard.com）
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-[11px]">Sandbox App ID (ak_ 可选)</Label>
                      <Input
                        value={cfg.sandbox_app_id}
                        onChange={(e) => setCfg({ ...cfg, sandbox_app_id: e.target.value })}
                        placeholder="ak_..."
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Sandbox API Key (sk_ 必填)</Label>
                      <Input
                        value={cfg.sandbox_api_key}
                        onChange={(e) => setCfg({ ...cfg, sandbox_api_key: e.target.value })}
                        placeholder="sk_..."
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Sandbox Webhook Secret (whsec_)</Label>
                    <Input
                      value={cfg.sandbox_webhook_secret}
                      onChange={(e) => setCfg({ ...cfg, sandbox_webhook_secret: e.target.value })}
                      placeholder="whsec_..."
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="space-y-3 rounded-lg border border-emerald-500/25 bg-emerald-500/[0.03] p-3.5">
                  <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                    生产环境凭据（zovocard.com）
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="space-y-1">
                      <Label className="text-[11px]">Prod App ID (ak_ 可选)</Label>
                      <Input
                        value={cfg.prod_app_id}
                        onChange={(e) => setCfg({ ...cfg, prod_app_id: e.target.value })}
                        placeholder="ak_..."
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-[11px]">Prod API Key (sk_ 必填)</Label>
                      <Input
                        value={cfg.prod_api_key}
                        onChange={(e) => setCfg({ ...cfg, prod_api_key: e.target.value })}
                        placeholder="sk_..."
                        className="h-8 text-xs font-mono"
                      />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <Label className="text-[11px]">Prod Webhook Secret (whsec_，多个密钥可用逗号分隔)</Label>
                    <Input
                      value={cfg.prod_webhook_secret}
                      onChange={(e) => setCfg({ ...cfg, prod_webhook_secret: e.target.value })}
                      placeholder="whsec_密钥级,whsec_通用回调（可选逗号拼接双密钥）"
                      className="h-8 text-xs font-mono"
                    />
                  </div>
                </div>

                <div className="flex justify-end gap-2 pt-1">
                  <Button size="sm" onClick={() => saveConfig()} disabled={savingCfg}>
                    {savingCfg ? "保存中..." : "保存配置"}
                  </Button>
                </div>
              </div>
            </div>
          )}
        </TabsContent>

        {/* TAB 2: ZOVOCARD CARDS & POOL */}
        <TabsContent value="cards" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => loadCardsAndPool(true)} disabled={loadingCards}>
                <RefreshCw className={`size-3.5 mr-1.5 ${loadingCards ? "animate-spin" : ""}`} />
                实时同步余额 (sync=1)
              </Button>
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={openCardRulesModal}>
                <SlidersHorizontal className="size-3.5 mr-1.5" />
                上游选卡规则
              </Button>
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={handleResetFailedUsage} disabled={resettingUsage}>
                <RotateCcw className={`size-3.5 mr-1.5 ${resettingUsage ? "animate-spin" : ""}`} />
                {resettingUsage ? "清理中..." : "一键清理失败冷却"}
              </Button>
            </div>
            <Button size="sm" className="h-8 text-xs" onClick={openNewCardModal}>
              <Plus className="size-3.5 mr-1.5" />
              申请 ZovoCard 新卡
            </Button>
          </div>

          <DataTableFrame>
            <TableHeader className="bg-muted/30">
              <TableRow className="border-b border-dashed hover:bg-transparent">
                <TableHead className="px-4 text-xs">卡 ID</TableHead>
                <TableHead className="px-4 text-xs">脱敏卡号 / 渠道</TableHead>
                <TableHead className="px-4 text-xs">产品码 / 发行地</TableHead>
                <TableHead className="px-4 text-xs">状态</TableHead>
                <TableHead className="px-4 text-xs">可用余额</TableHead>
                <TableHead className="sticky right-0 z-20 bg-muted px-4 text-center text-xs w-52 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.08)]">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {cards.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6}>
                    <AdminEmptyState
                      icon={CreditCard}
                      title="暂无 ZovoCard 卡片"
                      description="请先在「通道与环境切换」保存 API Key 并启用通道，或点击右上角申请新卡。"
                    />
                  </TableCell>
                </TableRow>
              ) : (
                cards.map((c) => (
                  <TableRow key={c.id} className="border-dashed group hover:bg-muted/40">
                    <TableCell className="px-4 py-2.5 font-mono text-xs font-medium">#{c.id}</TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs">
                      <div>{maskPAN(c.card_number)}</div>
                      <div className="text-[11px] text-muted-foreground">
                        {c.network || "-"} {c.issuer ? `· 渠道 ${c.issuer}` : ""}
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-xs">
                      <div className="font-mono">{c.product_code || "-"}</div>
                      <div className="text-[11px] text-muted-foreground">{c.issuing_area || "-"}</div>
                    </TableCell>
                    <TableCell className="px-4 py-2.5">
                      <StatusBadge status={c.status} />
                    </TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs font-semibold tabular-nums">
                      ${formatMoney(c.available_amount)}
                    </TableCell>
                    <DataTableActionCell>
                      <div className="inline-flex items-center gap-0.5">
                        <Button size="icon" variant="ghost" className="size-7" title="卡详情与三档参考价" onClick={() => viewCardDetail(c.id, false)}>
                          <Eye className="size-3.5" />
                        </Button>
                        <Button size="icon" variant="ghost" className="size-7" title="卡充值" onClick={() => setFundDialog({ open: true, cardId: c.id, action: "recharge", amount: String(c.min_recharge || 20) })}>
                          <ArrowDownToLine className="size-3.5 text-emerald-600" />
                        </Button>
                        <Button size="icon" variant="ghost" className="size-7" title="卡退款" onClick={() => setFundDialog({ open: true, cardId: c.id, action: "refund", amount: "10" })}>
                          <ArrowUpFromLine className="size-3.5 text-amber-600" />
                        </Button>
                        {c.status === "ACTIVE" ? (
                          <Button size="icon" variant="ghost" className="size-7" title="冻结" onClick={() => toggleFreeze(c.id, true)}>
                            <Lock className="size-3.5" />
                          </Button>
                        ) : (
                          <Button size="icon" variant="ghost" className="size-7" title="解冻" onClick={() => toggleFreeze(c.id, false)}>
                            <Unlock className="size-3.5" />
                          </Button>
                        )}
                        <Button size="sm" variant="outline" className="h-6 text-[11px] px-2 mx-1" onClick={() => addCardToZovoPool(c)}>
                          入池
                        </Button>
                        <Button size="icon" variant="ghost" className="size-7 text-destructive" title="删卡" onClick={() => setDeleteCardId(c.id)}>
                          <Trash2 className="size-3.5" />
                        </Button>
                      </div>
                    </DataTableActionCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </DataTableFrame>

          <div className="space-y-2.5">
            <h3 className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5">
              <Database className="size-3.5" />
              本地 ZovoCard 自动化卡池 ({poolItems.length})
            </h3>
            <DataTableFrame>
              <TableHeader className="bg-muted/30">
                <TableRow className="border-b border-dashed hover:bg-transparent">
                  <TableHead className="px-4 text-xs">卡 ID</TableHead>
                  <TableHead className="px-4 text-xs">产品码</TableHead>
                  <TableHead className="px-4 text-xs">脱敏卡号</TableHead>
                  <TableHead className="px-4 text-xs">已用 / 上限</TableHead>
                  <TableHead className="px-4 text-xs">状态</TableHead>
                  <TableHead className="px-4 text-xs">锁定订单 / 备注</TableHead>
                  <TableHead className="sticky right-0 z-20 bg-muted px-4 text-center text-xs w-28 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.08)]">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {poolItems.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={7} className="text-center text-xs text-muted-foreground py-6">
                      暂无已入池 ZovoCard 卡片，可在上方卡列表点击「入池」或申请新卡自动入池
                    </TableCell>
                  </TableRow>
                ) : (
                  poolItems.map((item) => (
                    <TableRow key={item.id} className="border-dashed group hover:bg-muted/40">
                      <TableCell className="px-4 py-2 font-mono text-xs">#{item.orbit_card_id}</TableCell>
                      <TableCell className="px-4 py-2 font-mono text-xs">{item.product_code || "通用"}</TableCell>
                      <TableCell className="px-4 py-2 font-mono text-xs">{item.masked_card_no || "-"}</TableCell>
                      <TableCell className="px-4 py-2 font-mono text-xs">{item.usage_count} / {item.max_usage}</TableCell>
                      <TableCell className="px-4 py-2"><StatusBadge status={item.status} /></TableCell>
                      <TableCell className="px-4 py-2 font-mono text-xs text-muted-foreground">
                        <div>{item.locked_by_order_no || "-"}</div>
                        {item.note && <div className="text-[10px] truncate max-w-[180px]">{item.note}</div>}
                      </TableCell>
                      <DataTableActionCell>
                        <div className="inline-flex items-center gap-0.5">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-7"
                            title="调整上限与状态"
                            onClick={() =>
                              setEditPoolDialog({
                                open: true,
                                item,
                                maxUsage: String(item.max_usage || 3),
                                status: item.status || "active",
                                note: item.note || "",
                              })
                            }
                          >
                            <Pencil className="size-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-7 text-destructive"
                            title="移出本地卡池（不删上游卡）"
                            onClick={() => setRemovePoolTarget(item)}
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </div>
                      </DataTableActionCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </DataTableFrame>
          </div>
        </TabsContent>

        {/* TAB: MULTI-PRODUCT DIRECT CATALOG 1-CLICK LISTING */}
        <TabsContent value="catalog" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: "all", label: "全部" },
                { key: "gemini", label: "Gemini" },
                { key: "claude", label: "Claude" },
                { key: "grok", label: "Grok" },
                { key: "nous", label: "Hermes" },
                { key: "opencode", label: "opencode" },
                { key: "x", label: "X Premium" },
                { key: "devin", label: "Devin" },
                { key: "gpt", label: "ChatGPT" },
              ].map((item) => {
                const entry = catalogEntries.find((e) => e.product === item.key);
                const disabled = item.key !== "all" && entry && !entry.available;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setCatalogFilter(item.key)}
                    className={`px-3 py-1 rounded-full text-xs border transition-colors cursor-pointer ${
                      catalogFilter === item.key
                        ? "border-primary bg-primary text-primary-foreground font-medium"
                        : disabled
                          ? "border-border/50 bg-muted/30 text-muted-foreground/60"
                          : "border-border bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {item.label}
                    {disabled ? " (未开)" : ""}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {cardProducts.length > 0 && (
                <Select
                  value={defaultCardProductCode || "__none"}
                  onValueChange={(v) => {
                    const code = v === "__none" ? "" : v;
                    setDefaultCardProductCode(code);
                    const picked = cardProducts.find((p) => p.product_code === code);
                    if (picked) {
                      setOpenCardFeeUSD(String(Number(picked.open_fee || 0).toFixed(2)));
                      setRechargeFeePct(String(Number((picked.recharge_fee || 0) * 100).toFixed(2)));
                    }
                  }}
                >
                  <SelectTrigger className="h-8! w-52 text-xs">
                    <SelectValue placeholder="默认自动开卡卡段" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="__none">不指定默认开卡段</SelectItem>
                    {cardProducts.map((cp) => (
                      <SelectItem key={cp.product_code} value={cp.product_code}>
                        {cp.product_code} · 开卡${cp.open_fee} · 充{(cp.recharge_fee * 100).toFixed(1)}%
                        {cp.google_chatgpt_blocked ? " [禁GPT]" : ""}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
              <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border/70 bg-muted/30 px-2.5 py-1 text-xs">
                <span className="text-muted-foreground">开卡费 $</span>
                <Input
                  type="number"
                  step="0.1"
                  value={openCardFeeUSD}
                  onChange={(e) => setOpenCardFeeUSD(e.target.value)}
                  className="h-6 w-14 px-1.5 font-mono text-xs bg-background"
                />
                <span className="text-muted-foreground">÷ 每卡</span>
                <Input
                  type="number"
                  min={1}
                  value={cardMaxUsesForCost}
                  onChange={(e) => setCardMaxUsesForCost(e.target.value)}
                  className="h-6 w-12 px-1.5 font-mono text-xs bg-background"
                />
                <span className="text-muted-foreground">充 · 充卡费</span>
                <Input
                  type="number"
                  step="0.1"
                  value={rechargeFeePct}
                  onChange={(e) => setRechargeFeePct(e.target.value)}
                  className="h-6 w-14 px-1.5 font-mono text-xs bg-background"
                />
                <span className="text-muted-foreground">% · 1U=¥</span>
                <Input
                  type="number"
                  step="0.01"
                  value={fxRateCNY}
                  onChange={(e) => setFxRateCNY(e.target.value)}
                  className="h-6 w-16 px-1.5 font-mono text-xs bg-background"
                />
              </div>
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={loadCatalog} disabled={loadingCatalog}>
                <RefreshCw className={`size-3.5 mr-1.5 ${loadingCatalog ? "animate-spin" : ""}`} />
                同步可售产品
              </Button>
            </div>
          </div>

          <div className="text-[11px] text-muted-foreground font-mono px-1 space-y-0.5">
            <div>
              成本公式 = 最低可直充地区套餐实付 + (开卡费 ${openFeeNum.toFixed(2)} ÷ {maxUsesNum}次 = ${amortizedOpenFeeUSD.toFixed(2)})
              {rechargeRate > 0 ? ` + 套餐×${(rechargeRate * 100).toFixed(1)}%` : ""} + ZovoCard 直充API费（按成功次扣，失败退回），再 × 汇率 {usdToCny.toFixed(3)}
            </div>
            {fxMeta && (
              <div className="text-emerald-600 dark:text-emerald-400">
                已自动同步实时汇率 1U = ¥{usdToCny.toFixed(3)} · 来源：{fxMeta.source}
                {fxMeta.updatedAt ? ` (${fxMeta.updatedAt})` : ""}（可在上方输入框按实际买 U 成本微调）
              </div>
            )}
          </div>

          <DataTableFrame>
            <TableHeader className="bg-muted/30">
              <TableRow className="border-b border-dashed hover:bg-transparent">
                <TableHead className="px-4 text-xs">产品线 / 套餐档位</TableHead>
                <TableHead className="px-4 text-xs">真实成本价（套餐+开卡摊销+操作费）</TableHead>
                <TableHead className="px-4 text-xs w-36">上架售价 (CNY)</TableHead>
                <TableHead className="px-4 text-xs">单笔预估盈利</TableHead>
                <TableHead className="sticky right-0 z-20 bg-muted px-4 text-center text-xs w-32 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.08)]">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredCatalogRows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5}>
                    <AdminEmptyState
                      icon={Sparkles}
                      title={loadingCatalog ? "正在拉取 ZovoCard 多产品实时目录..." : "该产品线暂未对当前账号开放"}
                      description="已开放的 Gemini、Claude、Grok、Hermes、opencode、X、Devin、ChatGPT 可售档位都会自动显示在这里，支持改价后一键上架到发卡商城。"
                    />
                  </TableCell>
                </TableRow>
              ) : (
                filteredCatalogRows.map((row) => {
                  const meta = PRODUCT_META[row.product] || PRODUCT_META.gpt;
                  const bd = calcDirectCostBreakdown(row);
                  const suggested = Math.max(15, Math.ceil(bd.totalCNY * 1.25)).toFixed(2);
                  const val = customPricesCNY[row.id] ?? suggested;
                  const saleNum = Number(val) || 0;
                  const profitCNY = saleNum - bd.totalCNY;
                  const marginPct = saleNum > 0 ? (profitCNY / saleNum) * 100 : 0;
                  const alreadyListed = existingProductKeys.has(row.id);
                  return (
                    <TableRow key={row.id} className="border-dashed hover:bg-muted/40">
                      <TableCell className="px-4 py-2.5 text-xs">
                        <div className="flex items-center gap-1.5">
                          <Badge variant="outline" className="text-[10px] font-mono">
                            {meta.name}
                          </Badge>
                          <span className="font-medium text-foreground">{row.label}</span>
                        </div>
                        <div className="text-[11px] text-muted-foreground font-mono mt-0.5 flex flex-wrap items-center gap-1.5">
                          <span>{row.planKey}</span>
                          <span>·</span>
                          <span className={row.isLowestRegion ? "text-emerald-600 dark:text-emerald-400 font-semibold" : ""}>
                            {row.isLowestRegion ? "最低区 " : ""}
                            {row.region}/{row.currency}
                            {row.localPriceText ? ` (${row.localPriceText})` : ""}
                          </span>
                          {row.regionNote && <span className="text-muted-foreground/80">· {row.regionNote}</span>}
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-2.5 font-mono text-xs tabular-nums">
                        <div className="font-semibold text-foreground">
                          ¥{bd.totalCNY.toFixed(2)}{" "}
                          <span className="text-[11px] font-normal text-muted-foreground">
                            (${bd.totalUSD.toFixed(2)})
                          </span>
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          套餐 ${bd.planUSD.toFixed(2)} + 卡摊 ${bd.amortizedOpenFeeUSD.toFixed(2)}
                          {bd.rechargeFeeUSD > 0 ? ` + 充费 $${bd.rechargeFeeUSD.toFixed(2)}` : ""} + 直充费 ${bd.opFeeUSD.toFixed(2)}
                        </div>
                      </TableCell>
                      <TableCell className="px-4 py-2.5">
                        <Input
                          type="number"
                          step="1"
                          value={val}
                          onChange={(e) =>
                            setCustomPricesCNY((prev) => ({ ...prev, [row.id]: e.target.value }))
                          }
                          className="h-7 w-28 font-mono text-xs"
                        />
                      </TableCell>
                      <TableCell className="px-4 py-2.5 font-mono text-xs tabular-nums">
                        <div
                          className={`font-semibold ${
                            profitCNY >= 0
                              ? "text-emerald-600 dark:text-emerald-400"
                              : "text-rose-600 dark:text-rose-400"
                          }`}
                        >
                          {profitCNY >= 0 ? "+" : ""}¥{profitCNY.toFixed(2)}
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          毛利率 {marginPct.toFixed(1)}%
                        </div>
                      </TableCell>
                      <DataTableActionCell>
                        {alreadyListed ? (
                          <Badge variant="secondary" className="text-[11px] font-normal">
                            已上架
                          </Badge>
                        ) : (
                          <Button
                            size="sm"
                            variant="outline"
                            className="h-7 text-[11px]"
                            disabled={publishingKey === row.id}
                            onClick={() => publishDirectPlan(row)}
                          >
                            <ShoppingBag className="size-3 mr-1" />
                            {publishingKey === row.id ? "上架中..." : "一键上架"}
                          </Button>
                        )}
                      </DataTableActionCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </DataTableFrame>
        </TabsContent>

        {/* TAB 3: GLOBAL GPT TAX-FREE PRICING & CARD BIN FX */}
        <TabsContent value="fx" className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Select value={pricePlanFilter} onValueChange={setPricePlanFilter}>
                <SelectTrigger className="h-8! w-40 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="plus">ChatGPT Plus</SelectItem>
                  <SelectItem value="pro_5x">Pro 5x</SelectItem>
                  <SelectItem value="pro_20x">Pro 20x</SelectItem>
                  <SelectItem value="pro_50x">Pro 50x</SelectItem>
                  <SelectItem value="all">全部套餐</SelectItem>
                </SelectContent>
              </Select>
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={loadFX} disabled={loadingFX}>
                <RefreshCw className={`size-3.5 mr-1.5 ${loadingFX ? "animate-spin" : ""}`} />
                刷新行情
              </Button>
            </div>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" className="h-8 text-xs" asChild>
                <Link href="/admin/pricing">
                  独立页面查看
                  <ExternalLink className="size-3 ml-1.5" />
                </Link>
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              { key: "plus", label: "Plus 全球最低" },
              { key: "pro_5x", label: "Pro 5x 全球最低" },
              { key: "pro_20x", label: "Pro 20x 全球最低" },
              { key: "pro_50x", label: "Pro 50x 全球最低" },
            ].map((item) => {
              const best = cheapestByPlan(item.key);
              const usd = best?.card_price?.usd_amount ?? best?.usd_amount;
              return (
                <div key={item.key} className="rounded-xl border border-border/70 bg-card p-3.5">
                  <div className="text-[11px] text-muted-foreground">{item.label}</div>
                  <div className="font-mono text-xl font-semibold text-emerald-600 dark:text-emerald-400 mt-1">
                    {usd ? `$${formatMoney(usd)}` : "-"}
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5 font-mono">
                    {best
                      ? `${best.country_code} (${best.currency}) ${best.card_price?.bin ? `· BIN ${best.card_price.bin}` : ""}`
                      : "加载中或暂无样本"}
                  </div>
                </div>
              );
            })}
          </div>

          <DataTableFrame>
            <TableHeader className="bg-muted/30">
              <TableRow className="border-b border-dashed hover:bg-transparent">
                <TableHead className="px-4 text-xs">国家 / 币种</TableHead>
                <TableHead className="px-4 text-xs">套餐</TableHead>
                <TableHead className="px-4 text-xs">当地免税价</TableHead>
                <TableHead className="px-4 text-xs">参考美元</TableHead>
                <TableHead className="px-4 text-xs">最优 BIN 实付 (USD)</TableHead>
                <TableHead className="px-4 text-xs">最优 BIN / 实测汇率</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredGptPrices.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6}>
                    <AdminEmptyState icon={TrendingDown} title="暂无价格行情" description="配置 ZovoCard API Key 后点击「刷新行情」即可拉取全球免税价与最优卡段。" />
                  </TableCell>
                </TableRow>
              ) : (
                filteredGptPrices.slice(0, 40).map((row, idx) => (
                  <TableRow key={`${row.country_code}-${row.plan}-${idx}`} className="border-dashed">
                    <TableCell className="px-4 py-2 font-mono text-xs font-medium">
                      {row.country_code} · {row.currency}
                    </TableCell>
                    <TableCell className="px-4 py-2 font-mono text-xs">{row.plan}</TableCell>
                    <TableCell className="px-4 py-2 font-mono text-xs tabular-nums">
                      {row.currency_symbol}
                      {row.amount}
                    </TableCell>
                    <TableCell className="px-4 py-2 font-mono text-xs tabular-nums">
                      {row.usd_amount ? `$${formatMoney(row.usd_amount)}` : "-"}
                    </TableCell>
                    <TableCell className="px-4 py-2 font-mono text-xs font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                      {row.card_price?.usd_amount ? `$${formatMoney(row.card_price.usd_amount)}` : "-"}
                    </TableCell>
                    <TableCell className="px-4 py-2 font-mono text-xs text-muted-foreground">
                      {row.card_price
                        ? `${row.card_price.bin || "USD"} (1 USD = ${Number(row.card_price.units_per_usd).toFixed(4)})`
                        : "-"}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </DataTableFrame>

          {binRates.length > 0 && (
            <div className="space-y-2.5">
              <h3 className="text-xs font-semibold text-muted-foreground">你账户可用卡 BIN 实测换汇加价率</h3>
              <DataTableFrame>
                <TableHeader className="bg-muted/30">
                  <TableRow className="border-b border-dashed hover:bg-transparent">
                    <TableHead className="px-4 text-xs">BIN / 组织</TableHead>
                    <TableHead className="px-4 text-xs">对应产品码</TableHead>
                    <TableHead className="px-4 text-xs">消费币种</TableHead>
                    <TableHead className="px-4 text-xs">实测汇率</TableHead>
                    <TableHead className="px-4 text-xs">换汇加价率</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {binRates.slice(0, 30).map((b, i) => (
                    <TableRow key={`${b.bin}-${b.currency}-${i}`} className="border-dashed">
                      <TableCell className="px-4 py-2 font-mono text-xs">{b.bin} · {b.network} ({b.issuer})</TableCell>
                      <TableCell className="px-4 py-2 font-mono text-xs">{b.product_codes?.join(", ") || "-"}</TableCell>
                      <TableCell className="px-4 py-2 font-mono text-xs">{b.currency}</TableCell>
                      <TableCell className="px-4 py-2 font-mono text-xs">{b.units_per_usd}</TableCell>
                      <TableCell className="px-4 py-2 font-mono text-xs">
                        {b.markup_percent !== undefined ? `${b.markup_percent > 0 ? "+" : ""}${b.markup_percent.toFixed(2)}%` : "-"}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </DataTableFrame>
            </div>
          )}
        </TabsContent>

        {/* TAB 4: STATIC RESIDENTIAL PROXY IPS */}
        <TabsContent value="proxy" className="space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold flex items-center gap-1.5">
                <Server className="size-4 text-primary" />
                已购静态住宅家宽 IP ({proxyIPs.length})
              </h3>
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => loadProxy()} disabled={loadingProxy}>
                <RefreshCw className={`size-3.5 mr-1.5 ${loadingProxy ? "animate-spin" : ""}`} />
                刷新 IP 与套餐
              </Button>
            </div>

            <DataTableFrame>
              <TableHeader className="bg-muted/30">
                <TableRow className="border-b border-dashed hover:bg-transparent">
                  <TableHead className="px-4 text-xs">IP ID / 地区</TableHead>
                  <TableHead className="px-4 text-xs">原始代理 (HTTP/SOCKS5)</TableHead>
                  <TableHead className="px-4 text-xs">推荐中转代理</TableHead>
                  <TableHead className="px-4 text-xs">到期时间</TableHead>
                  <TableHead className="sticky right-0 z-20 bg-muted px-4 text-center text-xs w-36 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.08)]">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {proxyIPs.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-xs text-muted-foreground py-6">
                      暂无已购家宽 IP；客户在商城下单家宽商品后将自动采购并展示在此
                    </TableCell>
                  </TableRow>
                ) : (
                  proxyIPs.map((ip) => (
                    <TableRow key={ip.id} className="border-dashed">
                      <TableCell className="px-4 py-2.5 text-xs">
                        <div className="font-mono font-medium">#{ip.id}</div>
                        <div className="text-[11px] text-muted-foreground">{ip.isp_location_cn || ip.isp_location}</div>
                      </TableCell>
                      <TableCell className="px-4 py-2.5 font-mono text-[11px]">
                        <button type="button" onClick={() => copyText(ip.ip, "原始代理")} className="hover:underline text-left cursor-pointer">
                          {ip.ip}
                        </button>
                      </TableCell>
                      <TableCell className="px-4 py-2.5 font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                        <button type="button" onClick={() => copyText(ip.direct_ip, "中转代理")} className="hover:underline text-left cursor-pointer">
                          {ip.direct_ip || "-"}
                        </button>
                      </TableCell>
                      <TableCell className="px-4 py-2.5 font-mono text-xs">{ip.expire_time}</TableCell>
                      <DataTableActionCell>
                        <div className="inline-flex items-center gap-1">
                          <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => openRenewModal(ip.id)}>
                            <RotateCcw className="size-3 mr-1" />
                            续费
                          </Button>
                          <Button size="sm" variant="ghost" className="h-7 text-[11px]" onClick={() => openDevicesModal(ip.id)}>
                            设备
                          </Button>
                        </div>
                      </DataTableActionCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </DataTableFrame>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold">可售家宽套餐行情（点击一键上架到发卡商城）</h3>
              <Select
                value={ispType}
                onValueChange={(v) => {
                  setIspType(v);
                  loadProxy(v);
                }}
              >
                <SelectTrigger className="h-8! w-36 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="0">独享住宅 ISP</SelectItem>
                  <SelectItem value="1">共享住宅 ISP</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <DataTableFrame>
              <TableHeader className="bg-muted/30">
                <TableRow className="border-b border-dashed hover:bg-transparent">
                  <TableHead className="px-4 text-xs">地区线路 / 周期</TableHead>
                  <TableHead className="px-4 text-xs">成本价 (USD / CNY)</TableHead>
                  <TableHead className="px-4 text-xs w-36">上架售价 (CNY)</TableHead>
                  <TableHead className="px-4 text-xs">单笔预估盈利</TableHead>
                  <TableHead className="sticky right-0 z-20 bg-muted px-4 text-center text-xs w-32 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.08)]">操作</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {proxyPlans.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-center text-xs text-muted-foreground py-6">
                      暂无家宽套餐数据，请先配置 ZovoCard 密钥并点击刷新
                    </TableCell>
                  </TableRow>
                ) : (
                  proxyPlans.slice(0, 50).map((pl) => {
                    const costCNY = pl.price * usdToCny;
                    const suggested = Math.max(15, Math.ceil(costCNY * 1.35)).toFixed(2);
                    const val = proxyPricesCNY[pl.plan_key] ?? suggested;
                    const saleNum = Number(val) || 0;
                    const profitCNY = saleNum - costCNY;
                    const marginPct = saleNum > 0 ? (profitCNY / saleNum) * 100 : 0;
                    return (
                      <TableRow key={pl.plan_key} className="border-dashed">
                        <TableCell className="px-4 py-2 text-xs">
                          <div className="font-medium">
                            {pl.isp_location_cn} <span className="font-mono text-muted-foreground">({pl.days}天)</span>
                          </div>
                          <div className="text-[11px] text-muted-foreground font-mono">
                            {pl.plan_key} · {pl.isp_location}
                          </div>
                        </TableCell>
                        <TableCell className="px-4 py-2 font-mono text-xs tabular-nums">
                          <div className="font-semibold text-foreground">¥{costCNY.toFixed(2)}</div>
                          <div className="text-[11px] text-muted-foreground">${formatMoney(pl.price)}</div>
                        </TableCell>
                        <TableCell className="px-4 py-2">
                          <Input
                            type="number"
                            step="1"
                            value={val}
                            onChange={(e) =>
                              setProxyPricesCNY((prev) => ({ ...prev, [pl.plan_key]: e.target.value }))
                            }
                            className="h-7 w-28 font-mono text-xs"
                          />
                        </TableCell>
                        <TableCell className="px-4 py-2 font-mono text-xs tabular-nums">
                          <div
                            className={`font-semibold ${
                              profitCNY >= 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            {profitCNY >= 0 ? "+" : ""}¥{profitCNY.toFixed(2)}
                          </div>
                          <div className="text-[11px] text-muted-foreground">
                            毛利率 {marginPct.toFixed(1)}%
                          </div>
                        </TableCell>
                        <DataTableActionCell>
                          <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => publishProxyAsProduct(pl)}>
                            <ShoppingBag className="size-3 mr-1" />
                            一键上架
                          </Button>
                        </DataTableActionCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </DataTableFrame>
          </div>
        </TabsContent>

        {/* TAB 5: 3DS OTP & WEBHOOK STREAM */}
        <TabsContent value="webhooks" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Select value={whFilter} onValueChange={setWhFilter}>
              <SelectTrigger className="h-8! w-48 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部事件</SelectItem>
                <SelectItem value="card_3ds_otp">仅看 3DS 验证码</SelectItem>
                <SelectItem value="gpt_direct.completed">直充成功</SelectItem>
                <SelectItem value="gpt_direct.failed">直充失败</SelectItem>
                <SelectItem value="card_transaction">卡消费交易</SelectItem>
                <SelectItem value="balance_change">余额变动</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={loadWebhooks}>
              <RefreshCw className="size-3.5 mr-1.5" />
              刷新事件流
            </Button>
          </div>

          <DataTableFrame>
            <TableHeader className="bg-muted/30">
              <TableRow className="border-b border-dashed hover:bg-transparent">
                <TableHead className="px-4 text-xs">事件类型</TableHead>
                <TableHead className="px-4 text-xs">卡片 / 商户</TableHead>
                <TableHead className="px-4 text-xs">3DS 验证码 / 摘要</TableHead>
                <TableHead className="px-4 text-xs">接收时间</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {webhooks.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4}>
                    <AdminEmptyState
                      icon={Bell}
                      title="暂无 Webhook 事件"
                      description="在 ZovoCard 开发者页填好上方的回调地址与 Webhook Secret 后，所有 3DS 验证码、直充状态、消费与资金变动都会实时推送到这里。"
                    />
                  </TableCell>
                </TableRow>
              ) : (
                webhooks.map((w) => (
                  <TableRow key={w.id} className="border-dashed">
                    <TableCell className="px-4 py-2.5 font-mono text-xs">
                      <Badge variant={w.event_type === "card_3ds_otp" ? "destructive" : "outline"} className="text-[11px] font-mono">
                        {w.event_type}
                      </Badge>
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-xs">
                      <div className="font-mono">{w.card_id > 0 ? `#${w.card_id} ${w.masked_card_no}` : w.masked_card_no || "-"}</div>
                      <div className="text-[11px] text-muted-foreground">{w.merchant_name || "-"}</div>
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-xs">
                      {w.otp && (
                        <button
                          type="button"
                          onClick={() => copyText(w.otp!, "3DS 验证码")}
                          className="inline-flex items-center gap-1.5 rounded-md bg-amber-500/15 border border-amber-500/40 px-2 py-0.5 font-mono text-sm font-bold text-amber-600 dark:text-amber-300 mr-2 cursor-pointer"
                        >
                          {w.otp}
                          <Copy className="size-3" />
                        </button>
                      )}
                      <span>{w.summary}</span>
                    </TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-[11px] text-muted-foreground">
                      {new Date(w.created_at).toLocaleString("zh-CN")}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </DataTableFrame>
        </TabsContent>
      </Tabs>

      {/* Open ZovoCard Modal */}
      <Dialog open={openCardDialog} onOpenChange={setOpenCardDialog}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>申请 ZovoCard 虚拟卡</DialogTitle>
            <DialogDescription>注意检查「禁用商户」标记，刷 ChatGPT 请优先选不禁用 OpenAI 的卡段</DialogDescription>
          </DialogHeader>
          <div className="space-y-3.5">
            <div className="space-y-1.5">
              <Label className="text-xs">卡产品 (product_code)</Label>
              {cardProducts.length > 0 ? (
                <Select
                  value={newProdCode}
                  onValueChange={(v) => {
                    setNewProdCode(v);
                    const picked = cardProducts.find((p) => p.product_code === v);
                    if (picked?.min_amount) setNewInitAmt(String(picked.min_amount));
                  }}
                >
                  <SelectTrigger className="w-full h-9 text-xs">
                    <SelectValue placeholder="选择卡产品" />
                  </SelectTrigger>
                  <SelectContent>
                    {cardProducts.map((p) => (
                      <SelectItem key={p.product_code} value={p.product_code}>
                        {p.product_code} · {p.network} · {p.issuing_area} · 开卡费 ${p.open_fee} · 首充≥${p.min_amount}
                        {p.google_chatgpt_blocked ? " [禁GPT]" : " [可刷GPT]"}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input value={newProdCode} onChange={(e) => setNewProdCode(e.target.value)} placeholder="如 P5378OX" />
              )}
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">持卡人名 (first_name)</Label>
                <Input value={newFirstName} onChange={(e) => setNewFirstName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">持卡人姓 (last_name)</Label>
                <Input value={newLastName} onChange={(e) => setNewLastName(e.target.value)} />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">初始充值金额 (USD)</Label>
                <Input type="number" value={newInitAmt} onChange={(e) => setNewInitAmt(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">入池最大充值次数（默认 3）</Label>
                <Input type="number" min={1} value={newMaxUse} onChange={(e) => setNewMaxUse(e.target.value)} />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setOpenCardDialog(false)}>取消</Button>
            <Button size="sm" onClick={submitOpenCard} disabled={openingCard}>
              {openingCard ? "开卡中..." : "确认开卡"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Visual Metallic Card Detail Modal */}
      <Dialog open={detailDialog.open} onOpenChange={(o) => setDetailDialog((p) => ({ ...p, open: o, data: o ? p.data : null }))}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle>ZovoCard 虚拟卡 #{detailDialog.cardId}</DialogTitle>
            <DialogDescription>默认脱敏，点击下方审计按钮可查看完整卡号、有效期与 CVV</DialogDescription>
          </DialogHeader>
          {detailDialog.data && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-white/15 bg-gradient-to-br from-[#141824] via-[#0c1018] to-[#07090e] p-5 text-white space-y-4">
                <div className="flex items-start justify-between">
                  <div>
                    <div className="font-mono text-sm font-bold tracking-widest">{detailDialog.data.network || "CARD"}</div>
                    <div className="text-[11px] text-zinc-400 font-mono">
                      #{detailDialog.cardId} · {detailDialog.data.product_code || "-"} · 最低充值 ${detailDialog.data.min_recharge ?? 0}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="font-mono text-lg font-semibold text-emerald-300">
                      ${formatMoney(detailDialog.data.available_amount)}
                    </div>
                    <div className="text-[10px] text-zinc-400">{detailDialog.data.status}</div>
                  </div>
                </div>
                <div className="font-mono text-lg sm:text-xl font-semibold tracking-[0.14em] select-all">
                  {groupPAN(detailDialog.sensitive ? detailDialog.data.card_number : detailDialog.data.card_number_masked)}
                </div>
                <div className="grid grid-cols-3 gap-3 pt-2 border-t border-white/10 text-xs">
                  <div>
                    <div className="text-[9px] text-zinc-400 uppercase">CARDHOLDER</div>
                    <div>{detailDialog.data.user_name || `${detailDialog.data.first_name || ""} ${detailDialog.data.last_name || ""}`}</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-zinc-400 uppercase">EXPIRES</div>
                    <div className="font-mono">{detailDialog.sensitive ? detailDialog.data.expire || "-" : "••/••"}</div>
                  </div>
                  <div>
                    <div className="text-[9px] text-zinc-400 uppercase">CVV</div>
                    <div className="font-mono">{detailDialog.sensitive ? detailDialog.data.cvv || "-" : "•••"}</div>
                  </div>
                </div>
              </div>

              {detailDialog.openaiPrices && detailDialog.openaiPrices.length > 0 && (
                <div className="rounded-xl border border-border/70 bg-muted/25 p-3 space-y-2">
                  <div className="text-[11px] text-muted-foreground">该卡段 OpenAI 最新实扣参考（三档）：</div>
                  <div className="grid grid-cols-3 gap-2">
                    {detailDialog.openaiPrices.map((p) => (
                      <div key={p.tier} className="rounded-lg bg-background border px-2.5 py-1.5 text-xs">
                        <div className="text-[10px] text-muted-foreground">{p.label}</div>
                        <div className="font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                          {p.found ? `$${formatMoney(p.amount)}` : "暂无"}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
          <DialogFooter className="flex justify-between">
            {!detailDialog.sensitive ? (
              <Button variant="destructive" size="sm" onClick={() => viewCardDetail(detailDialog.cardId, true)}>
                <ShieldAlert className="size-3.5 mr-1.5" />
                审计查看完整卡密
              </Button>
            ) : (
              <Button
                variant="secondary"
                size="sm"
                onClick={() =>
                  copyText(
                    `${detailDialog.data?.card_number}|${detailDialog.data?.expire}|${detailDialog.data?.cvv}`,
                    "卡密信息"
                  )
                }
              >
                <Copy className="size-3.5 mr-1.5" />
                复制卡号|效期|CVV
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setDetailDialog({ open: false, cardId: 0, data: null, sensitive: false })}>
              关闭
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Fund Dialog */}
      <Dialog open={fundDialog.open} onOpenChange={(o) => setFundDialog((p) => ({ ...p, open: o }))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{fundDialog.action === "recharge" ? "ZovoCard 卡充值" : "ZovoCard 卡退款"} #{fundDialog.cardId}</DialogTitle>
            <DialogDescription>
              {fundDialog.action === "recharge"
                ? "从 ZovoCard 可消费余额充入该卡（低于卡最低充值额会被拒绝）"
                : "卡内余额免手续费退回平台钱包（退款后卡内需至少保留 $1）"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5">
            <Label className="text-xs">金额 (USD)</Label>
            <Input type="number" value={fundDialog.amount} onChange={(e) => setFundDialog((p) => ({ ...p, amount: e.target.value }))} />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setFundDialog((p) => ({ ...p, open: false }))}>取消</Button>
            <Button size="sm" onClick={submitFund}>确认提交</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Proxy Renew Modal */}
      <Dialog open={renewDialog.open} onOpenChange={(o) => setRenewDialog((p) => ({ ...p, open: o }))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>续费静态家宽 IP #{renewDialog.proxyId}</DialogTitle>
            <DialogDescription>已获取实时续费报价，提交时严格锁定报价防止变价扣款</DialogDescription>
          </DialogHeader>
          <div className="rounded-xl border bg-muted/30 p-3.5 space-y-2 text-xs">
            <div className="flex justify-between"><span className="text-muted-foreground">当前到期时间</span><span className="font-mono">{renewDialog.currentExpire}</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">续费周期</span><span className="font-mono">{renewDialog.days} 天</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">实付报价</span><span className="font-mono font-semibold text-emerald-600">${formatMoney(renewDialog.price)} USD</span></div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setRenewDialog((p) => ({ ...p, open: false }))}>取消</Button>
            <Button size="sm" onClick={confirmProxyRenew}>确认续费</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Proxy Devices Modal */}
      <Dialog open={deviceDialog.open} onOpenChange={(o) => setDeviceDialog((p) => ({ ...p, open: o }))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>代理设备管理 #{deviceDialog.proxyId}</DialogTitle>
            <DialogDescription>可断开或封禁连接到该静态 IP 的客户端出口 IP（最多 5 分钟生效）</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 text-xs">
            <div className="space-y-2">
              <div className="font-medium">已连接设备 ({deviceDialog.connected.length})</div>
              {deviceDialog.connected.length === 0 ? (
                <div className="text-muted-foreground">当前无已连接设备</div>
              ) : (
                deviceDialog.connected.map((ip) => (
                  <div key={ip} className="flex items-center justify-between rounded-lg border px-3 py-2">
                    <span className="font-mono">{ip}</span>
                    <div className="flex gap-1.5">
                      <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => operateDevice("kick", ip)}>
                        <UserX className="size-3 mr-1" />
                        踢出
                      </Button>
                      <Button size="sm" variant="destructive" className="h-7 text-[11px]" onClick={() => operateDevice("ban", ip)}>
                        <Ban className="size-3 mr-1" />
                        封禁
                      </Button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {deviceDialog.banned.length > 0 && (
              <div className="space-y-2">
                <div className="font-medium text-destructive">已封禁设备 ({deviceDialog.banned.length})</div>
                {deviceDialog.banned.map((ip) => (
                  <div key={ip} className="flex items-center justify-between rounded-lg border border-destructive/30 px-3 py-2">
                    <span className="font-mono">{ip}</span>
                    <Button size="sm" variant="outline" className="h-7 text-[11px]" onClick={() => operateDevice("unban", ip)}>
                      解封
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setDeviceDialog((p) => ({ ...p, open: false }))}>关闭</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteCardId)}
        onOpenChange={(o) => !o && setDeleteCardId(null)}
        title={`确认永久删除 ZovoCard #${deleteCardId ?? ""}？`}
        description="删除不可恢复，卡内剩余可用余额将全额退回平台钱包。"
        confirmText="确认删卡"
        destructive
        loading={deletingCard}
        onConfirm={confirmDeleteZovoCard}
      />

      {/* Edit Local Pool Item Dialog */}
      <Dialog
        open={editPoolDialog.open}
        onOpenChange={(o) => setEditPoolDialog((prev) => ({ ...prev, open: o }))}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>调整本地卡池配置 #{editPoolDialog.item?.orbit_card_id}</DialogTitle>
            <DialogDescription>修改单卡最大充值次数、状态或备注（不会影响上游卡状态）</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs">最大充值次数 (max_usage)</Label>
              <Input
                type="number"
                min={1}
                value={editPoolDialog.maxUsage}
                onChange={(e) => setEditPoolDialog((prev) => ({ ...prev, maxUsage: e.target.value }))}
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">卡池状态</Label>
              <Select
                value={editPoolDialog.status}
                onValueChange={(v) => setEditPoolDialog((prev) => ({ ...prev, status: v }))}
              >
                <SelectTrigger className="w-full h-9 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="active">可用 (active)</SelectItem>
                  <SelectItem value="exhausted">已用尽 (exhausted)</SelectItem>
                  <SelectItem value="frozen">暂停 (frozen)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">备注</Label>
              <Input
                value={editPoolDialog.note}
                onChange={(e) => setEditPoolDialog((prev) => ({ ...prev, note: e.target.value }))}
                placeholder="如：一卡3充主力卡"
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setEditPoolDialog((prev) => ({ ...prev, open: false }))}>
              取消
            </Button>
            <Button size="sm" onClick={savePoolItemEdit} disabled={savingPoolItem}>
              {savingPoolItem ? "保存中..." : "保存调整"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(removePoolTarget)}
        onOpenChange={(o) => !o && setRemovePoolTarget(null)}
        title={`确认将 ZovoCard #${removePoolTarget?.orbit_card_id ?? ""} 移出本地卡池？`}
        description="仅从本站自动派卡池移除，不会删除 ZovoCard 上游卡片或影响卡内余额。"
        confirmText="移出卡池"
        destructive
        loading={removingPoolItem}
        onConfirm={confirmRemovePoolItem}
      />

      {/* Upstream ZovoCard Card Rules Dialog */}
      <Dialog
        open={cardRulesDialog.open}
        onOpenChange={(o) => setCardRulesDialog((prev) => ({ ...prev, open: o }))}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>ZovoCard 上游直充选卡规则</DialogTitle>
            <DialogDescription>
              控制上游直充时的自动选卡、单卡上限与失败自动切卡重试策略
            </DialogDescription>
          </DialogHeader>
          {cardRulesDialog.loading ? (
            <div className="py-8 text-center text-xs text-muted-foreground">正在读取上游选卡规则...</div>
          ) : (
            <div className="space-y-3.5 text-xs">
              <div className="space-y-1.5">
                <Label className="text-xs">目标产品线</Label>
                <Select
                  value={cardRulesDialog.form.product}
                  onValueChange={(prod) => {
                    const found = cardRulesDialog.rules.find((r) => r.product === prod);
                    setCardRulesDialog((prev) => ({
                      ...prev,
                      activeProduct: prod,
                      form: found ? { ...found } : { ...prev.form, product: prod },
                    }));
                  }}
                >
                  <SelectTrigger className="w-full h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {["gpt", "gemini", "claude", "grok", "nous", "opencode", "x", "devin"].map((p) => (
                      <SelectItem key={p} value={p}>
                        {PRODUCT_META[p]?.name || p} ({p})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">轻量档每卡上限 (light_max_uses)</Label>
                  <Input
                    type="number"
                    min={1}
                    value={cardRulesDialog.form.light_max_uses}
                    onChange={(e) =>
                      setCardRulesDialog((prev) => ({
                        ...prev,
                        form: { ...prev.form, light_max_uses: Math.max(1, Number(e.target.value) || 1) },
                      }))
                    }
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">Pro20 档每卡上限 (pro20_max_uses)</Label>
                  <Input
                    type="number"
                    min={1}
                    value={cardRulesDialog.form.pro20_max_uses}
                    onChange={(e) =>
                      setCardRulesDialog((prev) => ({
                        ...prev,
                        form: { ...prev.form, pro20_max_uses: Math.max(1, Number(e.target.value) || 1) },
                      }))
                    }
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs">选卡排序策略 (select_mode)</Label>
                  <Select
                    value={cardRulesDialog.form.select_mode || "least_used"}
                    onValueChange={(v) =>
                      setCardRulesDialog((prev) => ({ ...prev, form: { ...prev.form, select_mode: v } }))
                    }
                  >
                    <SelectTrigger className="w-full h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="least_used">最少使用优先 (least_used)</SelectItem>
                      <SelectItem value="most_balance">最高余额优先 (most_balance)</SelectItem>
                      <SelectItem value="newest">最新开卡优先 (newest)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs">失败最大自动切卡次数</Label>
                  <Input
                    type="number"
                    min={0}
                    max={5}
                    value={cardRulesDialog.form.max_auto_switches}
                    onChange={(e) =>
                      setCardRulesDialog((prev) => ({
                        ...prev,
                        form: { ...prev.form, max_auto_switches: Math.max(0, Number(e.target.value) || 0) },
                      }))
                    }
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="flex items-center justify-between rounded-lg border px-3 py-2">
                  <span>失败后自动切换其他可用卡</span>
                  <Switch
                    checked={cardRulesDialog.form.auto_switch_on_fail}
                    onCheckedChange={(v) =>
                      setCardRulesDialog((prev) => ({ ...prev, form: { ...prev.form, auto_switch_on_fail: v } }))
                    }
                  />
                </div>
                <div className="flex items-center justify-between rounded-lg border px-3 py-2">
                  <span>将失败尝试计入使用次数</span>
                  <Switch
                    checked={cardRulesDialog.form.count_failures}
                    onCheckedChange={(v) =>
                      setCardRulesDialog((prev) => ({ ...prev, form: { ...prev.form, count_failures: v } }))
                    }
                  />
                </div>
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setCardRulesDialog((prev) => ({ ...prev, open: false }))}>
              关闭
            </Button>
            <Button size="sm" onClick={saveCardRule} disabled={cardRulesDialog.saving || cardRulesDialog.loading}>
              {cardRulesDialog.saving ? "保存中..." : "保存规则"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
