"use client";

import { useEffect, useState, useCallback } from "react";
import { Plus, Pencil, Trash2, Sparkles, RefreshCw, Package, Calculator } from "lucide-react";
import { toast } from "sonner";
import { apiRequest, Product } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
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
  cardModeLabel,
  formatMoney,
} from "@/components/admin/ui-kit";

interface OrbitPlan {
  type: string;
  name: string;
  service_code?: string;
  service_fee: string;
}

interface OrbitGPTPlanPrice {
  id: string;
  name: string;
  price: string;
  currency: string;
}

interface OrbitCardProductOption {
  product_code: string;
  bin: string;
  network: string;
  min_initial_amount: string;
  min_retained_balance: string;
  open_card_fee?: string;
  gpt_plan_prices?: OrbitGPTPlanPrice[];
}

interface RegionalGPTPrice {
  country_code: string;
  currency: string;
  plan: string;
  amount: number;
  usd_amount?: number;
  card_price?: { bin: string; usd_amount: number };
}

interface ZovoDirectRegistryItem {
  key: string;
  checkout_currency?: string;
  checkout_amount_minor?: number;
  service_fee_usd_minor?: number;
}

interface ZovoPaymentRegionItem {
  country?: string;
  code?: string;
  currency?: string;
  gemini_plans?: Record<
    string,
    { currency: string; amount_micros: number; usd_approx_minor: number }
  >;
}

interface ZovoCatalogProductData {
  registry?: ZovoDirectRegistryItem[];
  payment_regions?: ZovoPaymentRegionItem[];
}

interface ZovoCardProductOption {
  product_code: string;
  open_fee: number;
  recharge_fee: number;
  min_amount?: number;
  google_chatgpt_blocked?: boolean;
}

function normalizeOrbitToPricingKey(planType?: string): string {
  const s = (planType || "").toLowerCase().trim();
  if (s === "gpt-plus" || s === "plus" || s === "plus_auto") return "plus";
  if (s === "gpt-pro-5x" || s === "pro_5x" || s === "gpt-pro-100" || s === "5x") return "pro_5x";
  if (s === "gpt-pro-20x" || s === "pro_20x" || s === "20x") return "pro_20x";
  if (s === "gpt-pro-50x" || s === "pro_50x" || s === "gpt-pro-500" || s === "50x") return "pro_50x";
  if (s === "gpt-go" || s === "go") return "go";
  const creditMatch = s.match(/^(?:gpt-credits?-|credit)(\d+)$/);
  if (creditMatch) return `credit${creditMatch[1]}`;
  return s;
}

function defaultRequiredBalanceForPlan(planType?: string): { req: string; init: string } | null {
  const key = normalizeOrbitToPricingKey(planType);
  switch (key) {
    case "go":
      return { req: "5.50", init: "10.00" };
    case "plus":
      return { req: "16.50", init: "20.00" };
    case "pro_5x":
      return { req: "90.00", init: "92.00" };
    case "pro_20x":
      return { req: "150.00", init: "155.00" };
    case "pro_50x":
      return { req: "440.00", init: "445.00" };
    case "credit250":
      return { req: "10.00", init: "12.00" };
    case "credit500":
      return { req: "18.50", init: "20.00" };
    case "credit1000":
      return { req: "37.00", init: "40.00" };
    case "credit2500":
      return { req: "92.00", init: "95.00" };
    case "credit5000":
      return { req: "185.00", init: "190.00" };
    case "credit25000":
      return { req: "920.00", init: "930.00" };
    default:
      return null;
  }
}

interface RouteCandidatePreview {
  provider: string;
  configured: boolean;
  can_fulfill: boolean;
  reason: string;
  wallet_usd: number;
  pool_ready_cards: number;
  plan_key: string;
  region: string;
  currency: string;
  card_product_code?: string;
  plan_price_usd: number;
  open_fee_usd: number;
  recharge_fee_pct?: number;
  service_fee_usd: number;
  total_cost_usd: number;
}

interface AutoRoutePreview {
  selected_provider: string;
  reason: string;
  orbit: RouteCandidatePreview;
  zovo: RouteCandidatePreview;
}

const emptyProduct: Partial<Product> = {
  title: "",
  subtitle: "",
  slug: "",
  category: "AI 订阅",
  badge_text: "会员充值",
  accent_color: "emerald",
  plan_badge: "Plus",
  upstream_provider: "orbitcard",
  fulfillment_type: "subscription",
  service_code: "chatgpt",
  plan_type: "gpt-plus",
  payment_region: "PH",
  payment_currency: "PHP",
  seat_configuration: "",
  proxy_plan_key: "",
  proxy_isp_type: 0,
  proxy_days: 30,
  no_auto_card_switch: false,
  price_cny: "115.00",
  agent_price_cny: "",
  cost_cny: "",
  original_price_cny: "145.00",
  card_mode: "pool_or_create",
  orbit_product_code: "",
  initial_card_amount: "20.00",
  required_card_balance: "16.00",
  single_use_card: false,
  card_max_usage: 3,
  auto_recharge_card: true,
  min_recharge_amount: "10.00",
  reuse_account_card: true,
  max_service_fee: "1.00",
  stock_mode: "pool",
  cdk_prefix: "ORB",
  detail_markdown: "",
  notice_markdown: "",
  support_markdown: "",
  show_in_redeem: true,
  is_hot: false,
  enabled: true,
  sort_order: 100,
};

export default function AdminProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [orbitPlans, setOrbitPlans] = useState<OrbitPlan[]>([]);
  const [orbitCardProducts, setOrbitCardProducts] = useState<OrbitCardProductOption[]>([]);
  const [zovoCardProducts, setZovoCardProducts] = useState<ZovoCardProductOption[]>([]);
  const [regionalPrices, setRegionalPrices] = useState<RegionalGPTPrice[]>([]);
  const [zovoCatalogMap, setZovoCatalogMap] = useState<Record<string, ZovoCatalogProductData>>({});
  const [fxRates, setFxRates] = useState<Record<string, number>>({});
  const [orbitOpenFeeUSD, setOrbitOpenFeeUSD] = useState("2.00");
  const [orbitRechargeFeePct, setOrbitRechargeFeePct] = useState("0");
  const [usdCnyRate, setUsdCnyRate] = useState("7.20");
  const [fxSourceNote, setFxSourceNote] = useState("");
  const [calculatingAll, setCalculatingAll] = useState(false);
  const [regions, setRegions] = useState<{ code: string; default: boolean }[]>([]);
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [routePreview, setRoutePreview] = useState<AutoRoutePreview | null>(null);
  const [testingRoute, setTestingRoute] = useState(false);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadProducts = useCallback(async () => {
    try {
      const res = await apiRequest<{ list: Product[] }>("/api/v1/admin/products");
      setProducts(res.list || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载商品失败");
    }
  }, []);

  const loadCostContext = useCallback(async (overwriteRate = false) => {
    const [planRes, cardProdRes, fxRes, catRes, zovoCardRes] = await Promise.allSettled([
      apiRequest<{ plans?: OrbitPlan[] }>("/api/v1/admin/orbit/subscription-plans?service_code=all"),
      apiRequest<{ list?: OrbitCardProductOption[] }>("/api/v1/admin/orbit/products"),
      apiRequest<{ pricing?: { prices?: RegionalGPTPrice[] } }>("/api/v1/admin/zovo/pricing-fx"),
      apiRequest<{
        usd_cny?: { rate?: number; source?: string };
        fx_rates?: Record<string, number>;
        products?: { product: string; available: boolean; data?: ZovoCatalogProductData }[];
      }>("/api/v1/admin/zovo/direct/catalog"),
      apiRequest<ZovoCardProductOption[]>("/api/v1/admin/zovo/products"),
    ]);

    let loadedPlans: OrbitPlan[] = [];
    let loadedCardProds: OrbitCardProductOption[] = [];
    let loadedZovoCardProds: ZovoCardProductOption[] = [];
    let loadedPrices: RegionalGPTPrice[] = [];
    const loadedCatalogMap: Record<string, ZovoCatalogProductData> = {};
    let loadedFxRates: Record<string, number> = {};
    let liveRate = 0;

    if (planRes.status === "fulfilled") {
      loadedPlans = planRes.value.plans || [];
      setOrbitPlans(loadedPlans);
    }
    if (cardProdRes.status === "fulfilled") {
      loadedCardProds = cardProdRes.value.list || [];
      setOrbitCardProducts(loadedCardProds);
      const withFee = loadedCardProds.find((c) => Number(c.open_card_fee || 0) > 0);
      if (withFee?.open_card_fee) {
        setOrbitOpenFeeUSD(Number(withFee.open_card_fee).toFixed(2));
      }
    }
    if (zovoCardRes.status === "fulfilled" && Array.isArray(zovoCardRes.value)) {
      loadedZovoCardProds = zovoCardRes.value;
      setZovoCardProducts(loadedZovoCardProds);
    }
    if (fxRes.status === "fulfilled" && fxRes.value.pricing?.prices?.length) {
      loadedPrices = fxRes.value.pricing.prices;
      setRegionalPrices(loadedPrices);
    }
    if (catRes.status === "fulfilled") {
      if (catRes.value.usd_cny?.rate && catRes.value.usd_cny.rate > 1) {
        liveRate = catRes.value.usd_cny.rate;
        if (overwriteRate) {
          setUsdCnyRate(liveRate.toFixed(3));
        }
        setFxSourceNote(catRes.value.usd_cny.source || "实时汇率");
      }
      if (catRes.value.fx_rates) {
        loadedFxRates = catRes.value.fx_rates;
        setFxRates(loadedFxRates);
      }
      for (const entry of catRes.value.products || []) {
        if (entry.available && entry.data) {
          loadedCatalogMap[entry.product.toLowerCase()] = entry.data;
        }
      }
      setZovoCatalogMap(loadedCatalogMap);
    }

    return {
      loadedPlans,
      loadedCardProds,
      loadedZovoCardProds,
      loadedPrices,
      loadedCatalogMap,
      loadedFxRates,
      liveRate,
    };
  }, []);

  useEffect(() => {
    loadProducts();
    loadCostContext(true);
  }, [loadProducts, loadCostContext]);

  function estimateProductCostCNY(
    p: Partial<Product>,
    plansData: OrbitPlan[],
    cardProdsData: OrbitCardProductOption[],
    pricesData: RegionalGPTPrice[],
    rateCNY: number,
    catalogMap: Record<string, ZovoCatalogProductData> = zovoCatalogMap,
    fxMap: Record<string, number> = fxRates,
    zovoCardsData: ZovoCardProductOption[] = zovoCardProducts
  ): { costCNY: string; breakdown: string } | null {
    const rawService = (p.service_code || "chatgpt").toLowerCase().trim();
    const serviceKey = rawService === "chatgpt" || rawService === "" ? "gpt" : rawService;
    const isGPT = serviceKey === "gpt";
    const isZovoOnly = p.upstream_provider === "zovocard";
    const rawPlanKey = (p.plan_type || "").toLowerCase().trim();
    const planKey = isGPT ? normalizeOrbitToPricingKey(p.plan_type) : rawPlanKey;
    const region = (p.payment_region || "").toUpperCase().trim();
    const wantPinned = region !== "" && region !== "AUTO" && p.upstream_provider !== "auto";
    const maxUses = Math.max(1, Number(p.card_max_usage || 3));

    // 1. Pick accurate card open fee & recharge fee for this product's actual upstream channel
    let openFeeUSD = Math.max(0, Number(orbitOpenFeeUSD) || 0);
    let rechargeRate = Math.max(0, Number(orbitRechargeFeePct) || 0) / 100;

    const matchedOrbitCard =
      cardProdsData.find((c) => p.orbit_product_code && c.product_code === p.orbit_product_code) ||
      cardProdsData[0];

    if (isZovoOnly) {
      const pinnedZovo = (p.zovo_product_code || p.orbit_product_code || "").trim();
      let matchedZovoCard = pinnedZovo
        ? zovoCardsData.find((c) => c.product_code.toLowerCase() === pinnedZovo.toLowerCase())
        : undefined;
      if (!matchedZovoCard && zovoCardsData.length > 0) {
        const allowed = zovoCardsData.filter((c) => !c.google_chatgpt_blocked);
        const pool = allowed.length > 0 ? allowed : zovoCardsData;
        matchedZovoCard = [...pool].sort((a, b) => (a.open_fee || 0) - (b.open_fee || 0))[0];
      }
      if (matchedZovoCard) {
        openFeeUSD = Math.max(0, Number(matchedZovoCard.open_fee ?? 1.5));
        rechargeRate = Math.max(0, Number(matchedZovoCard.recharge_fee ?? 0));
      } else {
        openFeeUSD = 1.5;
        rechargeRate = 0;
      }
    } else if (matchedOrbitCard?.open_card_fee && Number(matchedOrbitCard.open_card_fee) > 0) {
      openFeeUSD = Number(matchedOrbitCard.open_card_fee);
    }

    // 2. Determine base plan USD price from live upstream feeds
    let planUSD = 0;
    let usedRegionLabel = "";
    let matchedRegistryFee: number | null = null;

    const catData = catalogMap[serviceKey];
    const regItem = catData?.registry?.find(
      (r) => r.key.toLowerCase() === planKey || r.key.toLowerCase() === rawPlanKey
    );
    if (regItem && typeof regItem.service_fee_usd_minor === "number") {
      matchedRegistryFee = regItem.service_fee_usd_minor / 100;
    }

    // 2a. Gemini live multi-region pricing (TR / EG / JP / US from ZovoCard payment_regions[].gemini_plans)
    if (serviceKey === "gemini" && catData?.payment_regions?.length) {
      const gemCandidates: { cc: string; cur: string; usd: number; localText: string }[] = [];
      for (const reg of catData.payment_regions) {
        const gp = reg.gemini_plans?.[rawPlanKey] || reg.gemini_plans?.[p.plan_type || ""];
        if (!gp) continue;
        const cc = (reg.country || reg.code || "").toUpperCase();
        const cur = (gp.currency || reg.currency || "USD").toUpperCase();
        const localAmt = gp.amount_micros > 0 ? gp.amount_micros / 1_000_000 : 0;
        let usd = 0;
        if (cur === "USD" && localAmt > 0) {
          usd = localAmt;
        } else if (gp.usd_approx_minor > 0) {
          usd = gp.usd_approx_minor / 100;
        } else if (localAmt > 0 && fxMap[cur] > 0) {
          usd = localAmt / fxMap[cur];
        }
        if (cc && usd > 0) {
          const localText =
            cur === "JPY" ? `JPY ${Math.round(localAmt)}` : `${cur} ${localAmt > 0 ? localAmt.toFixed(2) : usd.toFixed(2)}`;
          gemCandidates.push({ cc, cur, usd, localText });
        }
      }
      gemCandidates.sort((a, b) => a.usd - b.usd);
      if (gemCandidates.length > 0) {
        const cheapest = gemCandidates[0];
        const pinnedRow = wantPinned ? gemCandidates.find((r) => r.cc === region) : undefined;
        const chosen = wantPinned && pinnedRow ? pinnedRow : cheapest;
        planUSD = chosen.usd;
        usedRegionLabel =
          wantPinned && pinnedRow && cheapest.cc !== pinnedRow.cc
            ? `${pinnedRow.cc} ${pinnedRow.localText}（当前最低区 ${cheapest.cc} $${cheapest.usd.toFixed(2)}，建议改 AUTO）`
            : `最低区 ${chosen.cc} · ${chosen.localText}`;
      }
    }

    // 2b. ChatGPT live global pricing table (/pricing/gpt for go / plus / pro_5x / pro_20x / pro_50x)
    if (planUSD <= 0 && isGPT && pricesData.length > 0) {
      const candidates = pricesData
        .filter((r) => r.plan === planKey && (r.card_price?.usd_amount ?? r.usd_amount ?? 0) > 0)
        .sort(
          (a, b) =>
            (a.card_price?.usd_amount ?? a.usd_amount ?? 9999) -
            (b.card_price?.usd_amount ?? b.usd_amount ?? 9999)
        );
      if (candidates.length > 0) {
        const cheapest = candidates[0];
        const pinnedRow = wantPinned
          ? candidates.find((r) => r.country_code.toUpperCase() === region)
          : undefined;
        const chosen = wantPinned && pinnedRow ? pinnedRow : cheapest;
        planUSD = chosen.card_price?.usd_amount ?? chosen.usd_amount ?? 0;
        usedRegionLabel =
          wantPinned && pinnedRow && cheapest.country_code !== pinnedRow.country_code
            ? `${pinnedRow.country_code}（当前最低区为 ${cheapest.country_code} $${(cheapest.card_price?.usd_amount ?? cheapest.usd_amount ?? 0).toFixed(2)}，建议改为 AUTO）`
            : `最低区 ${chosen.country_code}`;
      }
    }

    // 2c. Live ZovoCard direct registry pricing + live FX (covers Codex credits + Claude / Grok / Hermes / opencode / X / Devin)
    if (planUSD <= 0 && regItem && Number(regItem.checkout_amount_minor || 0) > 0) {
      const cur = (regItem.checkout_currency || "USD").toUpperCase();
      const zeroDec = ["JPY", "CLP", "KRW", "VND", "IDR"].includes(cur);
      const major = Number(regItem.checkout_amount_minor) / (zeroDec ? 1 : 100);
      if (cur === "USD") {
        planUSD = major;
        usedRegionLabel = "实时直充价 USD";
      } else {
        const perUSD = fxMap[cur] || 0;
        if (perUSD > 0) {
          planUSD = (major / perUSD) * 1.015;
          usedRegionLabel = `实时换算 ${cur} ${major.toFixed(0)} (含1.5%卡汇差)`;
        }
      }
    }

    // 2d. Fallback to Orbitcard card product's gpt_plan_prices if regional feed didn't contain this plan
    if (planUSD <= 0 && isGPT && matchedOrbitCard?.gpt_plan_prices?.length) {
      const gp = matchedOrbitCard.gpt_plan_prices.find((g) => {
        const gid = normalizeOrbitToPricingKey(g.id);
        const gname = (g.name || "").toLowerCase();
        return (
          gid === planKey ||
          (planKey === "plus" && gname.includes("plus")) ||
          (planKey === "pro_5x" && (gname.includes("5x") || gname.includes("100"))) ||
          (planKey === "pro_20x" && gname.includes("20x")) ||
          (planKey === "pro_50x" && (gname.includes("50x") || gname.includes("500")))
        );
      });
      if (gp && Number(gp.price) > 0) {
        planUSD = Number(gp.price);
        usedRegionLabel = "卡段参考价";
      }
    }

    // 2e. Final fallback to required_card_balance if configured
    if (planUSD <= 0 && Number(p.required_card_balance || 0) > 0) {
      planUSD = Number(p.required_card_balance);
      usedRegionLabel = "配置余额";
    }
    if (planUSD <= 0) return null;

    // 3. Service fee: prefer ZovoCard registry fee for ZovoCard SKUs, Orbitcard plan fee for Orbitcard SKUs (fallback 0.15)
    let serviceFeeUSD = 0.15;
    if (isZovoOnly && matchedRegistryFee !== null) {
      serviceFeeUSD = matchedRegistryFee;
    } else {
      const matchedPlan = plansData.find(
        (pl) => pl.type === p.plan_type || (isGPT && normalizeOrbitToPricingKey(pl.type) === planKey)
      );
      if (matchedPlan) {
        serviceFeeUSD = Number(matchedPlan.service_fee || 0);
      } else if (matchedRegistryFee !== null) {
        serviceFeeUSD = matchedRegistryFee;
      }
    }

    // 4. Exact formula: planUSD + (openFee / maxUses) + planUSD * rechargeRate + serviceFee
    const amortizedOpen = openFeeUSD / maxUses;
    const rechargeFee = planUSD * rechargeRate;
    const totalUSD = planUSD + amortizedOpen + rechargeFee + serviceFeeUSD;
    const totalCNY = totalUSD * rateCNY;

    return {
      costCNY: totalCNY.toFixed(2),
      breakdown: `${usedRegionLabel ? `[${usedRegionLabel}] ` : ""}套餐 $${planUSD.toFixed(2)} + 开卡摊销 $${amortizedOpen.toFixed(2)} (${openFeeUSD.toFixed(2)}÷${maxUses})${rechargeFee > 0 ? ` + 充费 $${rechargeFee.toFixed(2)}` : ""} + 服务费 $${serviceFeeUSD.toFixed(2)} = $${totalUSD.toFixed(2)} × ${rateCNY.toFixed(3)} = ¥${totalCNY.toFixed(2)}`,
    };
  }

  async function previewAutoRoute(target: Partial<Product>) {
    setTestingRoute(true);
    try {
      const qs = new URLSearchParams();
      if (target.id) {
        qs.set("product_id", String(target.id));
      } else {
        qs.set("service_code", target.service_code || "chatgpt");
        qs.set("plan_type", target.plan_type || "gpt-plus");
        qs.set("payment_region", target.payment_region || "PH");
        qs.set("card_mode", target.card_mode || "pool_or_create");
        qs.set("card_max_usage", String(target.card_max_usage || 3));
        if (target.orbit_product_code) qs.set("orbit_product_code", target.orbit_product_code);
        if (target.zovo_product_code) qs.set("zovo_product_code", target.zovo_product_code);
        if (target.initial_card_amount) qs.set("initial_card_amount", target.initial_card_amount);
        if (target.required_card_balance) qs.set("required_card_balance", target.required_card_balance);
      }
      const res = await apiRequest<AutoRoutePreview>(`/api/v1/admin/routing/preview?${qs.toString()}`);
      setRoutePreview(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "模拟路由比价失败");
    } finally {
      setTestingRoute(false);
    }
  }

  async function batchRecalculateOrbitCosts() {
    setCalculatingAll(true);
    try {
      const ctx = await loadCostContext(false);
      const effectiveRate = Math.max(1, Number(usdCnyRate) || ctx.liveRate || 7.2);
      const targets = products.filter((p) => p.fulfillment_type !== "proxy_ip");
      if (targets.length === 0) {
        toast.info("当前没有订阅商品需要核算");
        return;
      }
      let updated = 0;
      for (const p of targets) {
        const est = estimateProductCostCNY(
          p,
          ctx.loadedPlans,
          ctx.loadedCardProds,
          ctx.loadedPrices,
          effectiveRate,
          ctx.loadedCatalogMap,
          ctx.loadedFxRates,
          ctx.loadedZovoCardProds
        );
        if (!est) continue;
        await apiRequest(`/api/v1/admin/products/${p.id}`, {
          method: "PUT",
          body: JSON.stringify({ ...p, cost_cny: est.costCNY }),
        });
        updated++;
      }
      toast.success(`已为 ${updated} 个订阅商品按最新双上游实时最低区核算并写入成本价`);
      loadProducts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "自动核算商品成本失败");
    } finally {
      setCalculatingAll(false);
    }
  }

  async function syncOrbitPlans() {
    try {
      const [planRes, cardProdRes] = await Promise.allSettled([
        apiRequest<{ plans?: OrbitPlan[] }>(
          "/api/v1/admin/orbit/subscription-plans?service_code=all"
        ),
        apiRequest<{ list?: OrbitCardProductOption[] }>("/api/v1/admin/orbit/products"),
      ]);
      if (planRes.status === "fulfilled") {
        setOrbitPlans(planRes.value.plans || []);
      }
      if (cardProdRes.status === "fulfilled") {
        setOrbitCardProducts(cardProdRes.value.list || []);
      }
      const planCount = planRes.status === "fulfilled" ? planRes.value.plans?.length || 0 : 0;
      const cardCount = cardProdRes.status === "fulfilled" ? cardProdRes.value.list?.length || 0 : 0;
      toast.success(`已同步 ${planCount} 个上游套餐与 ${cardCount} 个开卡产品码`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "拉取 Orbitcard 配置失败");
    }
  }

  async function loadRegions(planType: string) {
    if (!planType) return;
    try {
      const res = await apiRequest<{ payment_regions?: { code: string; default: boolean }[] }>(
        `/api/v1/admin/orbit/subscription-regions?plan_type=${encodeURIComponent(planType)}`
      );
      setRegions(res.payment_regions || []);
      toast.success(`已查询到 ${res.payment_regions?.length || 0} 个可用地区`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "查询支付地区失败");
    }
  }

  async function saveProduct() {
    if (!editing) return;
    setSaving(true);
    try {
      const isUpdate = Boolean(editing.id);
      await apiRequest(isUpdate ? `/api/v1/admin/products/${editing.id}` : "/api/v1/admin/products", {
        method: isUpdate ? "PUT" : "POST",
        body: JSON.stringify(editing),
      });
      toast.success(isUpdate ? "商品已更新" : "商品已创建");
      setEditing(null);
      loadProducts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  async function toggleProductEnabled(p: Product, nextEnabled: boolean) {
    setTogglingId(p.id);
    try {
      await apiRequest(`/api/v1/admin/products/${p.id}/enabled`, {
        method: "PATCH",
        body: JSON.stringify({ enabled: nextEnabled }),
      });
      setProducts((prev) =>
        prev.map((item) => (item.id === p.id ? { ...item, enabled: nextEnabled } : item))
      );
      toast.success(nextEnabled ? `已上架「${p.title}」` : `已下架「${p.title}」`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "切换状态失败");
    } finally {
      setTogglingId(null);
    }
  }

  async function confirmDeleteProduct() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/v1/admin/products/${deleteTarget.id}`, { method: "DELETE" });
      toast.success(`已删除商品「${deleteTarget.title}」`);
      setDeleteTarget(null);
      loadProducts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删除失败");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-6 pb-8">
      <AdminPageHeader
        title="商品与双上游套餐配置"
        description="统一管理商城 SKU 售价、Orbitcard / ZovoCard 通道、一卡多充策略与静态家宽 IP 商品"
        actions={
          <>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={syncOrbitPlans}>
              <Sparkles className="size-3.5 mr-1.5" />
              同步上游套餐
            </Button>
            <Button size="sm" className="h-8 text-xs" onClick={() => setEditing({ ...emptyProduct })}>
              <Plus className="size-3.5 mr-1.5" />
              新建商品
            </Button>
          </>
        }
      />

      {/* Orbitcard Cost Auto-Calculation Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border/70 bg-muted/25 px-3.5 py-2.5 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-medium text-foreground">Orbitcard 成本核算参数：</span>
          <span className="text-muted-foreground">开卡费 $</span>
          <Input
            type="number"
            step="0.1"
            value={orbitOpenFeeUSD}
            onChange={(e) => setOrbitOpenFeeUSD(e.target.value)}
            className="h-7 w-16 px-1.5 font-mono text-xs bg-background"
          />
          <span className="text-muted-foreground">充卡费</span>
          <Input
            type="number"
            step="0.1"
            value={orbitRechargeFeePct}
            onChange={(e) => setOrbitRechargeFeePct(e.target.value)}
            className="h-7 w-14 px-1.5 font-mono text-xs bg-background"
          />
          <span className="text-muted-foreground">% · 1U=¥</span>
          <Input
            type="number"
            step="0.01"
            value={usdCnyRate}
            onChange={(e) => setUsdCnyRate(e.target.value)}
            className="h-7 w-16 px-1.5 font-mono text-xs bg-background"
          />
          {fxSourceNote && (
            <span className="text-[11px] text-emerald-600 dark:text-emerald-400">
              ({fxSourceNote})
            </span>
          )}
        </div>
        <Button
          variant="outline"
          size="sm"
          className="h-7 text-xs"
          onClick={batchRecalculateOrbitCosts}
          disabled={calculatingAll}
        >
          <Calculator className={`size-3.5 mr-1.5 ${calculatingAll ? "animate-spin" : ""}`} />
          {calculatingAll ? "核算中..." : "一键核算全部成本"}
        </Button>
      </div>

      <DataTableFrame minWidthClassName="min-w-[1040px]">
        <TableHeader className="bg-muted/30">
          <TableRow className="border-b border-dashed hover:bg-transparent">
            <TableHead className="px-4 text-xs">商品标题 / 兑换档位</TableHead>
            <TableHead className="px-4 text-xs">成本价 / 上架售价 / 单笔盈利</TableHead>
            <TableHead className="px-4 text-xs">上游套餐 / 地区</TableHead>
            <TableHead className="px-4 text-xs">选卡策略</TableHead>
            <TableHead className="px-4 text-xs">库存 / 已售</TableHead>
            <TableHead className="px-4 text-xs">状态</TableHead>
            <TableHead className="sticky right-0 z-20 bg-muted px-4 text-center text-xs w-24 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.08)]">
              操作
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {products.length === 0 ? (
            <TableRow>
              <TableCell colSpan={7}>
                <AdminEmptyState icon={Package} title="暂无商品" description="点击右上角「新建商品」开始上架。" />
              </TableCell>
            </TableRow>
          ) : (
            products.map((p) => (
              <TableRow key={p.id} className="border-dashed group hover:bg-muted/40">
                <TableCell className="px-4 py-3">
                  <div className="flex items-center gap-1.5">
                    <span className="text-sm font-medium text-foreground">{p.title}</span>
                    {p.is_hot && (
                      <Badge className="text-[10px] px-1.5 py-0 bg-rose-500/15 text-rose-600 dark:text-rose-400 border border-rose-500/30 hover:bg-rose-500/15">
                        热销
                      </Badge>
                    )}
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1.5">
                    <span>{p.category}</span>
                    <span>·</span>
                    <span>
                      兑换档位 <code className="font-mono text-foreground">{p.plan_badge || p.plan_type}</code>
                    </span>
                  </div>
                </TableCell>
                <TableCell className="px-4 py-3 font-mono text-xs tabular-nums">
                  {(() => {
                    const sale = Number(p.price_cny || 0);
                    const hasCost = p.cost_cny !== undefined && p.cost_cny !== null && String(p.cost_cny).trim() !== "";
                    const cost = hasCost ? Number(p.cost_cny) : NaN;
                    const profit = hasCost && !Number.isNaN(cost) ? sale - cost : null;
                    const margin = profit !== null && sale > 0 ? (profit / sale) * 100 : null;
                    return (
                      <div className="space-y-0.5">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-foreground">售价 ¥{formatMoney(sale)}</span>
                          <span className="text-[11px] text-muted-foreground">
                            {hasCost ? `成本 ¥${formatMoney(cost)}` : "未设成本"}
                          </span>
                        </div>
                        {profit !== null && (
                          <div
                            className={`text-[11px] font-medium ${
                              profit >= 0
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-rose-600 dark:text-rose-400"
                            }`}
                          >
                            盈利 {profit >= 0 ? "+" : ""}¥{profit.toFixed(2)}
                            {margin !== null ? ` (${margin.toFixed(1)}%)` : ""}
                            {p.agent_price_cny && Number(p.agent_price_cny) > 0 && (
                              <span className="ml-2 text-sky-600 dark:text-sky-400 font-normal">
                                · 代理 ¥{formatMoney(p.agent_price_cny)}
                              </span>
                            )}
                          </div>
                        )}
                        {profit === null && p.agent_price_cny && Number(p.agent_price_cny) > 0 && (
                          <div className="text-[11px] text-sky-600 dark:text-sky-400">
                            代理专享 ¥{formatMoney(p.agent_price_cny)}
                          </div>
                        )}
                      </div>
                    );
                  })()}
                </TableCell>
                <TableCell className="px-4 py-3 text-xs">
                  <div className="flex items-center gap-1.5">
                    <Badge
                      variant={
                        p.upstream_provider === "auto"
                          ? "default"
                          : p.upstream_provider === "zovocard"
                            ? "secondary"
                            : "outline"
                      }
                      className={`text-[10px] px-1.5 py-0 font-mono ${
                        p.upstream_provider === "auto"
                          ? "bg-emerald-600 hover:bg-emerald-600 text-white"
                          : ""
                      }`}
                    >
                      {p.upstream_provider === "auto"
                        ? "智能双通道"
                        : p.upstream_provider === "zovocard"
                          ? "Zovo"
                          : "Orbit"}
                    </Badge>
                    <span className="font-mono">
                      {p.fulfillment_type === "proxy_ip"
                        ? `家宽 / ${p.proxy_plan_key || p.plan_type}`
                        : `${p.service_code} / ${p.plan_type}`}
                    </span>
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">
                    {p.fulfillment_type === "proxy_ip"
                      ? `周期 ${p.proxy_days || 30} 天 · 自动交付 IP`
                      : p.upstream_provider === "auto"
                        ? `Orbit + Zovo 实时比价与容灾择优`
                        : `地区：${p.payment_region || "默认"}${p.payment_currency ? ` (${p.payment_currency})` : ""}`}
                  </div>
                </TableCell>
                <TableCell className="px-4 py-3 text-xs">
                  <div className="flex flex-wrap items-center gap-1">
                    <Badge variant="outline" className="text-[11px] font-normal">
                      {cardModeLabel(p.card_mode)}
                    </Badge>
                    <Badge variant="secondary" className="text-[11px] font-mono font-normal">
                      一卡 {p.card_max_usage || 3} 充
                    </Badge>
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-1 font-mono">
                    {p.orbit_product_code ? `${p.orbit_product_code} ($${p.initial_card_amount || "-"})` : "未设自动开卡码"}
                    {p.auto_recharge_card ? ` · 自动补充≥$${p.min_recharge_amount || "0"}` : ""}
                  </div>
                </TableCell>
                <TableCell className="px-4 py-3 font-mono text-xs tabular-nums">
                  <span>{p.stock_mode === "auto_generate" ? "自动生成" : p.available_stock ?? 0}</span>
                  <span className="text-muted-foreground"> / 已售 {p.sold_count}</span>
                </TableCell>
                <TableCell className="px-4 py-3">
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={Boolean(p.enabled)}
                      disabled={togglingId === p.id}
                      onCheckedChange={(v) => toggleProductEnabled(p, v)}
                      aria-label={`切换 ${p.title} 上下架状态`}
                    />
                    <span className={`text-xs ${p.enabled ? "text-emerald-600 dark:text-emerald-400 font-medium" : "text-muted-foreground"}`}>
                      {p.enabled ? "已上架" : "已下架"}
                    </span>
                  </div>
                </TableCell>
                <DataTableActionCell>
                  <div className="inline-flex items-center gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      title="编辑商品"
                      aria-label={`编辑 ${p.title}`}
                      onClick={() => setEditing({ ...p })}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7 text-destructive"
                      title="删除商品"
                      aria-label={`删除 ${p.title}`}
                      onClick={() => setDeleteTarget(p)}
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

      <Dialog
        open={Boolean(editing)}
        onOpenChange={(o) => {
          if (!o) {
            setEditing(null);
            setRoutePreview(null);
          }
        }}
      >
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "编辑商品" : "新建商品"}</DialogTitle>
            <DialogDescription>服务端下单时严格以此处价格为准，前端无法篡改</DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">商品标题</Label>
                <Input
                  value={editing.title || ""}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  placeholder="如：GPT Plus 菲区充值 可囤货"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">副标题</Label>
                <Input
                  value={editing.subtitle || ""}
                  onChange={(e) => setEditing({ ...editing, subtitle: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">URL Slug</Label>
                <Input
                  value={editing.slug || ""}
                  onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                  placeholder="gpt-plus-ph"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs flex items-center justify-between">
                  <span>成本价 (CNY，用于核算盈利)</span>
                  <button
                    type="button"
                    className="text-[11px] text-primary underline cursor-pointer"
                    onClick={() => {
                      const est = estimateProductCostCNY(
                        editing,
                        orbitPlans,
                        orbitCardProducts,
                        regionalPrices,
                        Math.max(1, Number(usdCnyRate) || 7.2)
                      );
                      if (!est) {
                        toast.error("未找到该套餐实时参考价，请手动填写或先同步上游套餐");
                        return;
                      }
                      setEditing({ ...editing, cost_cny: est.costCNY });
                      toast.success(est.breakdown);
                    }}
                  >
                    自动估算成本
                  </button>
                </Label>
                <Input
                  value={editing.cost_cny || ""}
                  onChange={(e) => setEditing({ ...editing, cost_cny: e.target.value })}
                  placeholder="如 112.00（点右上角自动估算）"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs flex items-center justify-between">
                  <span>商城上架售价 (CNY)</span>
                  {(() => {
                    const sale = Number(editing.price_cny || 0);
                    const hasCost = editing.cost_cny !== undefined && String(editing.cost_cny).trim() !== "";
                    const cost = hasCost ? Number(editing.cost_cny) : NaN;
                    if (!hasCost || Number.isNaN(cost) || Number.isNaN(sale)) return null;
                    const profit = sale - cost;
                    const margin = sale > 0 ? (profit / sale) * 100 : 0;
                    return (
                      <span
                        className={`font-mono text-[11px] font-semibold ${
                          profit >= 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        盈利 {profit >= 0 ? "+" : ""}¥{profit.toFixed(2)} ({margin.toFixed(1)}%)
                      </span>
                    );
                  })()}
                </Label>
                <Input
                  value={editing.price_cny || ""}
                  onChange={(e) => setEditing({ ...editing, price_cny: e.target.value })}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs flex items-center justify-between">
                  <span>单品精确代理价 (CNY，选填；留空则按各代理默认折扣自动算)</span>
                  {(() => {
                    const ap = Number(editing.agent_price_cny || 0);
                    const cost = Number(editing.cost_cny || 0);
                    if (!editing.agent_price_cny || ap <= 0 || !editing.cost_cny || cost <= 0) return null;
                    const diff = ap - cost;
                    return (
                      <span
                        className={`font-mono text-[11px] font-medium ${
                          diff >= 0 ? "text-sky-600 dark:text-sky-400" : "text-rose-600 dark:text-rose-400"
                        }`}
                      >
                        出给代理毛利 {diff >= 0 ? "+" : ""}¥{diff.toFixed(2)}
                      </span>
                    );
                  })()}
                </Label>
                <Input
                  value={editing.agent_price_cny || ""}
                  onChange={(e) => setEditing({ ...editing, agent_price_cny: e.target.value })}
                  placeholder="留空自动按代理等级折扣计算，如 115.00"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">兑换台按钮短标签</Label>
                <Input
                  value={editing.plan_badge || ""}
                  onChange={(e) => setEditing({ ...editing, plan_badge: e.target.value })}
                  placeholder="Plus / 10x / 20x / 50x"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">上游通道 (upstream_provider)</Label>
                <Select
                  value={editing.upstream_provider || "orbitcard"}
                  onValueChange={(v) => {
                    setRoutePreview(null);
                    setEditing({
                      ...editing,
                      upstream_provider: v,
                      service_code:
                        v === "zovocard" && editing.service_code === "chatgpt"
                          ? "gpt"
                          : v === "auto"
                            ? "chatgpt"
                            : editing.service_code,
                      plan_type:
                        v === "zovocard" && editing.plan_type === "gpt-plus"
                          ? "plus"
                          : editing.plan_type,
                    });
                  }}
                >
                  <SelectTrigger className="w-full h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="auto">智能双通道择优（Orbit + Zovo 自动比价与容灾）</SelectItem>
                    <SelectItem value="orbitcard">仅 Orbitcard 通道</SelectItem>
                    <SelectItem value="zovocard">仅 ZovoCard 通道（多产品 / 家宽）</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">履约类型 (fulfillment_type)</Label>
                <Select
                  value={editing.fulfillment_type || "subscription"}
                  onValueChange={(v) =>
                    setEditing({
                      ...editing,
                      fulfillment_type: v,
                      upstream_provider: v === "proxy_ip" ? "zovocard" : editing.upstream_provider,
                      show_in_redeem: v === "proxy_ip" ? false : editing.show_in_redeem,
                      category: v === "proxy_ip" ? "住宅代理 IP" : editing.category,
                    })
                  }
                >
                  <SelectTrigger className="w-full h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="subscription">AI 订阅直充（发 CDK 到兑换台）</SelectItem>
                    <SelectItem value="proxy_ip">静态住宅家宽 IP（付款自动采购交付）</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              {editing.fulfillment_type === "proxy_ip" ? (
                <>
                  <div className="space-y-1.5">
                    <Label className="text-xs">ZovoCard 家宽套餐 Key (proxy_plan_key)</Label>
                    <Input
                      value={editing.proxy_plan_key || ""}
                      onChange={(e) =>
                        setEditing({ ...editing, proxy_plan_key: e.target.value, plan_type: e.target.value })
                      }
                      placeholder="如 usnew3607560（可在 ZovoCard 中台一键上架）"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">有效天数 / 类型</Label>
                    <div className="flex gap-2">
                      <Input
                        type="number"
                        value={editing.proxy_days ?? 30}
                        onChange={(e) => setEditing({ ...editing, proxy_days: Number(e.target.value) || 30 })}
                        placeholder="30"
                      />
                      <Select
                        value={String(editing.proxy_isp_type ?? 0)}
                        onValueChange={(v) => setEditing({ ...editing, proxy_isp_type: Number(v) })}
                      >
                        <SelectTrigger className="w-32 h-9 text-xs">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="0">独享住宅</SelectItem>
                          <SelectItem value="1">共享住宅</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="space-y-1.5">
                    <Label className="text-xs">上游服务 (service_code)</Label>
                    <Select
                      value={editing.service_code || (editing.upstream_provider === "zovocard" ? "gpt" : "chatgpt")}
                      onValueChange={(v) => setEditing({ ...editing, service_code: v })}
                    >
                      <SelectTrigger className="w-full h-9 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {editing.upstream_provider === "zovocard" ? (
                          <>
                            <SelectItem value="gpt">ChatGPT (gpt)</SelectItem>
                            <SelectItem value="claude">Claude (claude)</SelectItem>
                            <SelectItem value="grok">Grok (grok)</SelectItem>
                            <SelectItem value="gemini">Google One AI / Gemini (gemini)</SelectItem>
                            <SelectItem value="x">X Premium (x)</SelectItem>
                            <SelectItem value="devin">Devin (devin)</SelectItem>
                            <SelectItem value="nous">Hermes / Nous (nous)</SelectItem>
                            <SelectItem value="opencode">opencode.ai (opencode)</SelectItem>
                          </>
                        ) : (
                          <>
                            <SelectItem value="chatgpt">ChatGPT (chatgpt)</SelectItem>
                            <SelectItem value="grok">Grok (grok)</SelectItem>
                          </>
                        )}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs flex items-center justify-between">
                      <span>上游套餐标识 (plan_type / plan)</span>
                      {editing.upstream_provider !== "zovocard" && (
                        <button
                          type="button"
                          className="text-[11px] text-primary underline cursor-pointer"
                          onClick={() => loadRegions(editing.plan_type || "")}
                        >
                          查可用地区
                        </button>
                      )}
                    </Label>
                    {editing.upstream_provider !== "zovocard" && orbitPlans.length > 0 ? (
                      <Select
                        value={editing.plan_type || ""}
                        onValueChange={(v) => {
                          const preset = defaultRequiredBalanceForPlan(v);
                          const isDefaultOrNew =
                            !editing.id ||
                            !editing.required_card_balance ||
                            editing.required_card_balance === "16.00";
                          setEditing({
                            ...editing,
                            plan_type: v,
                            ...(preset && isDefaultOrNew
                              ? {
                                  required_card_balance: preset.req,
                                  initial_card_amount: preset.init,
                                }
                              : {}),
                          });
                        }}
                      >
                        <SelectTrigger className="w-full h-9 text-xs">
                          <SelectValue placeholder="选择套餐" />
                        </SelectTrigger>
                        <SelectContent>
                          {orbitPlans.map((pl) => (
                            <SelectItem key={pl.type} value={pl.type}>
                              {pl.type} ({pl.name} · ${pl.service_fee})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    ) : (
                      <Input
                        value={editing.plan_type || ""}
                        onChange={(e) => setEditing({ ...editing, plan_type: e.target.value })}
                        placeholder={
                          editing.upstream_provider === "zovocard"
                            ? "如 plus / plus_auto / pro_5x / pro_20x / pro_50x / ai_pro_monthly"
                            : "gpt-plus"
                        }
                      />
                    )}
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs flex items-center justify-between">
                      <span>支付地区 / 币种</span>
                      <button
                        type="button"
                        onClick={() => setEditing({ ...editing, payment_region: "AUTO", payment_currency: "" })}
                        className="text-[11px] text-emerald-600 dark:text-emerald-400 underline cursor-pointer"
                      >
                        设为 AUTO（实时最低区）
                      </button>
                    </Label>
                    <div className="grid grid-cols-2 gap-2">
                      <Input
                        value={editing.payment_region || ""}
                        onChange={(e) => setEditing({ ...editing, payment_region: e.target.value })}
                        placeholder="AUTO / PH / EG / CL"
                      />
                      <Input
                        value={editing.payment_currency || ""}
                        onChange={(e) => setEditing({ ...editing, payment_currency: e.target.value })}
                        placeholder="AUTO 留空自动匹配"
                      />
                    </div>
                  </div>
                </>
              )}
              <div className="space-y-1.5">
                <Label className="text-xs">选卡模式 (card_mode)</Label>
                <Select
                  value={editing.card_mode || "pool_or_create"}
                  onValueChange={(v) => setEditing({ ...editing, card_mode: v })}
                >
                  <SelectTrigger className="w-full h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pool_or_create">卡池优先 · 不足自动开卡</SelectItem>
                    <SelectItem value="pool_only">仅从卡池分配</SelectItem>
                    <SelectItem value="create_only">每次实时一卡一充</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs flex items-center justify-between">
                  <span>自动开卡产品码 (orbit_product_code)</span>
                  <button
                    type="button"
                    className="text-[11px] text-primary underline cursor-pointer"
                    onClick={syncOrbitPlans}
                  >
                    拉取卡产品
                  </button>
                </Label>
                {orbitCardProducts.length > 0 ? (
                  <Select
                    value={editing.orbit_product_code || "__empty"}
                    onValueChange={(v) => {
                      const code = v === "__empty" ? "" : v;
                      const picked = orbitCardProducts.find((c) => c.product_code === code);
                      setEditing({
                        ...editing,
                        orbit_product_code: code,
                        initial_card_amount:
                          picked?.min_initial_amount && !editing.initial_card_amount
                            ? picked.min_initial_amount
                            : editing.initial_card_amount,
                      });
                    }}
                  >
                    <SelectTrigger className="w-full h-9 text-xs">
                      <SelectValue placeholder="选择开卡产品码" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__empty">不限 / 留空</SelectItem>
                      {orbitCardProducts.map((cp) => (
                        <SelectItem key={cp.product_code} value={cp.product_code}>
                          {cp.product_code} · BIN {cp.bin} · {cp.network} (首充≥${Number(cp.min_initial_amount || 0).toFixed(0)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    value={editing.orbit_product_code || ""}
                    onChange={(e) => setEditing({ ...editing, orbit_product_code: e.target.value })}
                    placeholder="如 OC446619"
                  />
                )}
              </div>
              {editing.upstream_provider === "auto" && (
                <div className="sm:col-span-2 rounded-xl border border-emerald-500/35 bg-emerald-500/[0.04] p-3.5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                        智能双通道择优（仅适用于 GPT 套餐）
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        用户兑换时自动检查 Orbitcard 与 ZovoCard 余额与卡池：仅一家满足则走该通道；两家都满足则实时比价选总成本更低的通道，且开卡前失败自动切换备选通道。
                      </div>
                    </div>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px]"
                      disabled={testingRoute}
                      onClick={() => previewAutoRoute(editing)}
                    >
                      <RefreshCw className={`size-3 mr-1 ${testingRoute ? "animate-spin" : ""}`} />
                      {testingRoute ? "比价测算中..." : "实时模拟比价路由"}
                    </Button>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">ZovoCard 自动开卡产品码（可选，留空自动选最低开卡费 GPT 卡段）</Label>
                    <Input
                      value={editing.zovo_product_code || ""}
                      onChange={(e) => setEditing({ ...editing, zovo_product_code: e.target.value })}
                      placeholder="如 XL537872（留空自动选择最便宜可刷 GPT 卡段）"
                    />
                  </div>

                  {routePreview && (
                    <div className="rounded-lg border bg-background p-3 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold">
                          当前胜出通道：
                          <span className="text-emerald-600 dark:text-emerald-400 ml-1">
                            {routePreview.selected_provider === "zovocard"
                              ? "ZovoCard"
                              : routePreview.selected_provider === "orbitcard"
                                ? "Orbitcard"
                                : "均不可用"}
                          </span>
                        </span>
                      </div>
                      <div className="text-[11px] text-muted-foreground">{routePreview.reason}</div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 font-mono text-[11px]">
                        {[
                          { label: "Orbitcard", data: routePreview.orbit },
                          { label: "ZovoCard", data: routePreview.zovo },
                        ].map(({ label, data }) => (
                          <div
                            key={label}
                            className={`rounded-md border p-2 ${
                              routePreview.selected_provider === data.provider
                                ? "border-emerald-500/60 bg-emerald-500/[0.05]"
                                : "border-border/70 bg-muted/20"
                            }`}
                          >
                            <div className="flex items-center justify-between font-semibold">
                              <span>{label}</span>
                              <span className={data.can_fulfill ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"}>
                                {data.can_fulfill ? `可充 · $${data.total_cost_usd.toFixed(2)}` : "不可用"}
                              </span>
                            </div>
                            <div className="text-[10px] text-muted-foreground mt-1">
                              余额 ${data.wallet_usd.toFixed(2)} · 地区 {data.region || "-"} · 卡段 {data.card_product_code || "自动"}
                            </div>
                            {data.plan_price_usd > 0 && (
                              <div className="text-[10px] text-muted-foreground mt-0.5">
                                套餐 ${data.plan_price_usd.toFixed(2)} + 开卡摊销 $
                                {(data.open_fee_usd / Math.max(1, Number(editing.card_max_usage || 3))).toFixed(2)}
                                {data.recharge_fee_pct && data.recharge_fee_pct > 0
                                  ? ` + 充费 ${data.recharge_fee_pct.toFixed(1)}%`
                                  : ""}
                                {" + "}服务费 ${data.service_fee_usd.toFixed(2)}
                              </div>
                            )}
                            <div className="text-[10px] text-muted-foreground mt-0.5">{data.reason}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="space-y-1.5">
                <Label className="text-xs">自动开卡首充金额 (USD)</Label>
                <Input
                  value={editing.initial_card_amount || ""}
                  onChange={(e) => setEditing({ ...editing, initial_card_amount: e.target.value })}
                  placeholder="20.00"
                />
              </div>

              {/* Card Reuse & Auto Top-Up Section */}
              <div className="sm:col-span-2 rounded-xl border border-border/70 bg-muted/25 p-3.5 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-medium text-foreground">一卡多充与自动补差充值策略</div>
                    <div className="text-[11px] text-muted-foreground">
                      默认一卡三充；复用旧卡余额不足时自动从 Orbitcard 钱包按最低充值门槛补足
                    </div>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs">每卡最大充值次数</Label>
                    <Input
                      type="number"
                      min={1}
                      max={999}
                      value={editing.card_max_usage ?? 3}
                      onChange={(e) => {
                        const n = Math.max(1, Number(e.target.value) || 1);
                        setEditing({ ...editing, card_max_usage: n, single_use_card: n === 1 });
                      }}
                    />
                    <div className="flex flex-wrap gap-1">
                      {[1, 3, 5, 10].map((preset) => (
                        <button
                          key={preset}
                          type="button"
                          onClick={() =>
                            setEditing({ ...editing, card_max_usage: preset, single_use_card: preset === 1 })
                          }
                          className={`px-2 py-0.5 rounded text-[10px] font-mono border transition-colors cursor-pointer ${
                            (editing.card_max_usage ?? 3) === preset
                              ? "border-primary bg-primary/10 text-primary font-semibold"
                              : "border-border bg-background text-muted-foreground hover:text-foreground"
                          }`}
                        >
                          {preset === 3 ? "3次(默认)" : `${preset}次`}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">单次订阅所需卡内余额 (USD)</Label>
                    <Input
                      value={editing.required_card_balance || ""}
                      onChange={(e) => setEditing({ ...editing, required_card_balance: e.target.value })}
                      placeholder="如 16.00（留空取首充额）"
                    />
                    <p className="text-[10px] text-muted-foreground">
                      复用卡余额低于此值+留存额时触发补差
                    </p>
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs">自动充卡最低单笔额 (USD)</Label>
                    <Input
                      value={editing.min_recharge_amount || ""}
                      onChange={(e) => setEditing({ ...editing, min_recharge_amount: e.target.value })}
                      placeholder="10.00"
                    />
                    <p className="text-[10px] text-muted-foreground">
                      实充 = max(差额, 最低额)
                    </p>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  <div className="flex items-center justify-between rounded-lg border bg-background px-3 py-2">
                    <div>
                      <Label className="text-xs">余额不足自动从钱包补差</Label>
                      <div className="text-[10px] text-muted-foreground">复用卡余额不够时自动调用 rechargeCard</div>
                    </div>
                    <Switch
                      checked={editing.auto_recharge_card ?? true}
                      onCheckedChange={(v) => setEditing({ ...editing, auto_recharge_card: v })}
                    />
                  </div>
                  <div className="flex items-center justify-between rounded-lg border bg-background px-3 py-2">
                    <div>
                      <Label className="text-xs">同邮箱续费优先复用原卡</Label>
                      <div className="text-[10px] text-muted-foreground">按目标邮箱匹配历史成功绑定卡</div>
                    </div>
                    <Switch
                      checked={editing.reuse_account_card ?? true}
                      onCheckedChange={(v) => setEditing({ ...editing, reuse_account_card: v })}
                    />
                  </div>
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">最高可接受服务费 (USDT)</Label>
                <Input
                  value={editing.max_service_fee || ""}
                  onChange={(e) => setEditing({ ...editing, max_service_fee: e.target.value })}
                  placeholder="1.00"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">CDK 库存模式</Label>
                <Select
                  value={editing.stock_mode || "pool"}
                  onValueChange={(v) => setEditing({ ...editing, stock_mode: v })}
                >
                  <SelectTrigger className="w-full h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pool">预生成 CDK 库存池</SelectItem>
                    <SelectItem value="auto_generate">支付成功自动生成 CDK</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center justify-between border rounded-lg px-3 py-2">
                <Label className="text-xs">上架商城</Label>
                <Switch checked={Boolean(editing.enabled)} onCheckedChange={(v) => setEditing({ ...editing, enabled: v })} />
              </div>
              <div className="flex items-center justify-between border rounded-lg px-3 py-2">
                <Label className="text-xs">显示在兑换台</Label>
                <Switch
                  checked={Boolean(editing.show_in_redeem)}
                  onCheckedChange={(v) => setEditing({ ...editing, show_in_redeem: v })}
                />
              </div>
              <div className="flex items-center justify-between border rounded-lg px-3 py-2 sm:col-span-2">
                <div>
                  <Label className="text-xs">热销推荐角标 (Hot)</Label>
                  <div className="text-[10px] text-muted-foreground">开启后在前台商品档位与卡片上显示醒目的「热 / 热销」标识</div>
                </div>
                <Switch
                  checked={Boolean(editing.is_hot)}
                  onCheckedChange={(v) => setEditing({ ...editing, is_hot: v })}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">商品详情说明 (Markdown)</Label>
                <Textarea
                  rows={3}
                  value={editing.detail_markdown || ""}
                  onChange={(e) => setEditing({ ...editing, detail_markdown: e.target.value })}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setEditing(null)}>取消</Button>
            <Button size="sm" onClick={saveProduct} disabled={saving}>
              <RefreshCw className={`size-3.5 mr-1.5 ${saving ? "animate-spin" : "hidden"}`} />
              保存商品
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="确认删除该商品？"
        description={
          deleteTarget
            ? `即将删除「${deleteTarget.title}」，该商品会立即从商城和兑换台下架移除，已有历史订单记录会自动保留。`
            : undefined
        }
        confirmText="确认删除"
        destructive
        loading={deleting}
        onConfirm={confirmDeleteProduct}
      />
    </div>
  );
}
