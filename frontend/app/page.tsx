"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  Layers,
  LayoutGrid,
  Search,
  Sparkles,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest, Product } from "@/lib/api";
import {
  StorefrontFooter,
  StorefrontHeader,
} from "@/components/shop/storefront-header";
import {
  ClaudeMark,
  CodeMark,
  CrestMark,
  GeminiMark,
  GrokMark,
  OpenAIMark,
  ProductCardArt,
  ProxyMark,
} from "@/components/shop/product-card-art";
import { SpotlightCard, TechBackdrop } from "@/components/shop/tech-primitives";
import { ShopShell } from "@/components/shop/shop-theme";
import { formatMoney } from "@/components/admin/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const STEPS = [
  {
    no: "01",
    title: "选定档位下单",
    desc: "无需注册账号，填写邮箱与查单密码，扫码即可完成付款。",
  },
  {
    no: "02",
    title: "付款秒发卡密",
    desc: "系统自动核账并即时发放专属卡密，随时可在订单页找回。",
  },
  {
    no: "03",
    title: "一键激活到账",
    desc: "前往激活控制台粘贴卡密与账号凭据，自动完成官方订阅。",
  },
];

interface BrandSpec {
  key: string;
  name: string;
  org: string;
  tagline: string;
  accent: "emerald" | "blue" | "violet" | "amber";
  order: number;
  Mark: React.ComponentType<{ className?: string }>;
  iconTileClass: string;
  bannerBg: string;
  pillActiveClass: string;
}

const BRAND_SPECS: Record<string, BrandSpec> = {
  chatgpt: {
    key: "chatgpt",
    name: "ChatGPT",
    org: "OpenAI",
    tagline: "Plus / Pro / Go 极速直充本人账号",
    accent: "emerald",
    order: 10,
    Mark: OpenAIMark,
    iconTileClass: "bg-emerald-500/15 text-emerald-300 border-emerald-400/25",
    bannerBg: "from-emerald-500/[0.11] via-emerald-500/[0.03] to-transparent",
    pillActiveClass: "border-emerald-400/60 bg-emerald-400/15 text-emerald-100",
  },
  gemini: {
    key: "gemini",
    name: "Gemini",
    org: "Google AI",
    tagline: "Google One AI Plus / Pro / Ultra 会员",
    accent: "blue",
    order: 20,
    Mark: GeminiMark,
    iconTileClass: "bg-sky-500/15 text-sky-300 border-sky-400/25",
    bannerBg: "from-sky-500/[0.12] via-sky-500/[0.03] to-transparent",
    pillActiveClass: "border-sky-400/60 bg-sky-400/15 text-sky-100",
  },
  claude: {
    key: "claude",
    name: "Claude",
    org: "Anthropic",
    tagline: "Pro / Max 5x / Max 20x 官方直充",
    accent: "amber",
    order: 30,
    Mark: ClaudeMark,
    iconTileClass: "bg-amber-500/15 text-amber-300 border-amber-400/25",
    bannerBg: "from-amber-500/[0.11] via-amber-500/[0.03] to-transparent",
    pillActiveClass: "border-amber-400/60 bg-amber-400/15 text-amber-100",
  },
  grok: {
    key: "grok",
    name: "Grok",
    org: "xAI",
    tagline: "Plus / Premium / Super / Ultra 直充",
    accent: "violet",
    order: 40,
    Mark: GrokMark,
    iconTileClass: "bg-violet-500/15 text-violet-300 border-violet-400/25",
    bannerBg: "from-violet-500/[0.12] via-violet-500/[0.03] to-transparent",
    pillActiveClass: "border-violet-400/60 bg-violet-400/15 text-violet-100",
  },
  nous: {
    key: "nous",
    name: "Hermes",
    org: "Nous Research",
    tagline: "Hermes Plus / Super / Ultra 会员直充",
    accent: "emerald",
    order: 50,
    Mark: CrestMark,
    iconTileClass: "bg-emerald-500/15 text-emerald-300 border-emerald-400/25",
    bannerBg: "from-emerald-500/[0.1] via-emerald-500/[0.02] to-transparent",
    pillActiveClass: "border-emerald-400/60 bg-emerald-400/15 text-emerald-100",
  },
  opencode: {
    key: "opencode",
    name: "opencode",
    org: "opencode.ai",
    tagline: "Go / Go Plus 开发者 AI 编程订阅",
    accent: "blue",
    order: 60,
    Mark: CodeMark,
    iconTileClass: "bg-sky-500/15 text-sky-300 border-sky-400/25",
    bannerBg: "from-sky-500/[0.11] via-sky-500/[0.02] to-transparent",
    pillActiveClass: "border-sky-400/60 bg-sky-400/15 text-sky-100",
  },
  devin: {
    key: "devin",
    name: "Devin",
    org: "Cognition",
    tagline: "AI 软件工程师会员直充",
    accent: "emerald",
    order: 70,
    Mark: CodeMark,
    iconTileClass: "bg-emerald-500/15 text-emerald-300 border-emerald-400/25",
    bannerBg: "from-emerald-500/[0.1] via-emerald-500/[0.02] to-transparent",
    pillActiveClass: "border-emerald-400/60 bg-emerald-400/15 text-emerald-100",
  },
  x: {
    key: "x",
    name: "X Premium",
    org: "X Corp",
    tagline: "蓝标认证与创作者高权益会员",
    accent: "violet",
    order: 80,
    Mark: CrestMark,
    iconTileClass: "bg-violet-500/15 text-violet-300 border-violet-400/25",
    bannerBg: "from-violet-500/[0.11] via-violet-500/[0.02] to-transparent",
    pillActiveClass: "border-violet-400/60 bg-violet-400/15 text-violet-100",
  },
  proxy: {
    key: "proxy",
    name: "静态家宽 IP",
    org: "原生住宅线路",
    tagline: "独享静态住宅代理，付款秒发中转线路",
    accent: "blue",
    order: 90,
    Mark: ProxyMark,
    iconTileClass: "bg-sky-500/15 text-sky-300 border-sky-400/25",
    bannerBg: "from-sky-500/[0.12] via-sky-500/[0.03] to-transparent",
    pillActiveClass: "border-sky-400/60 bg-sky-400/15 text-sky-100",
  },
};

function resolveBrandKey(p: Product): string {
  if (p.fulfillment_type === "proxy_ip" || (p.service_code || "").toLowerCase() === "proxy") {
    return "proxy";
  }
  const svc = (p.service_code || "chatgpt").toLowerCase().trim();
  if (svc === "gpt" || svc === "chatgpt" || svc === "") return "chatgpt";
  if (BRAND_SPECS[svc]) return svc;
  return "chatgpt";
}

function getTierLabel(p: Product): string {
  if (p.fulfillment_type === "proxy_ip") {
    return p.title.replace(/静态家宽\s*IP/i, "").trim() || p.plan_badge || p.plan_type;
  }
  const raw = (p.plan_badge || p.plan_type || p.title).trim();
  return raw
    .replace(/^Google\s+AI\s+/i, "")
    .replace(/^ChatGPT\s+/i, "")
    .replace(/^GPT\s+/i, "")
    .replace(/^Claude\s+/i, "")
    .replace(/^Grok\s+/i, "")
    .replace(/^Hermes\s+/i, "")
    .replace(/^opencode\s+/i, "")
    .trim() || raw;
}

interface BrandGroup {
  spec: BrandSpec;
  items: Product[];
}

export default function StorefrontPage() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [selectedBrand, setSelectedBrand] = useState("all");
  const [viewMode, setViewMode] = useState<"grouped" | "flat">("grouped");
  const [selectedTierByBrand, setSelectedTierByBrand] = useState<Record<string, number>>({});
  const [expandedBrands, setExpandedBrands] = useState<Record<string, boolean>>({});
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);

  const loadShop = useCallback(async () => {
    setLoading(true);
    try {
      const prodRes = await apiRequest<{ list: Product[] }>("/api/v1/shop/products");
      setProducts(prodRes.list || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载商品失败，请确认后端服务已启动");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadShop();
  }, [loadShop]);

  // All available brands in canonical order
  const brandTabs = useMemo(() => {
    const counts = new Map<string, number>();
    products.forEach((p) => {
      const k = resolveBrandKey(p);
      counts.set(k, (counts.get(k) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([key, count]) => ({
        spec: BRAND_SPECS[key] || BRAND_SPECS.chatgpt,
        count,
      }))
      .sort((a, b) => a.spec.order - b.spec.order);
  }, [products]);

  // Filter products by active brand tab + search keyword
  const filteredProducts = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return products.filter((p) => {
      const bKey = resolveBrandKey(p);
      if (selectedBrand !== "all" && bKey !== selectedBrand) return false;
      if (kw) {
        const spec = BRAND_SPECS[bKey];
        return (
          p.title.toLowerCase().includes(kw) ||
          p.subtitle.toLowerCase().includes(kw) ||
          p.plan_type.toLowerCase().includes(kw) ||
          (p.plan_badge || "").toLowerCase().includes(kw) ||
          (spec?.name.toLowerCase().includes(kw) ?? false) ||
          (spec?.org.toLowerCase().includes(kw) ?? false)
        );
      }
      return true;
    });
  }, [products, selectedBrand, search]);

  // Grouped brand cards for "品牌聚合" mode
  const brandGroups = useMemo<BrandGroup[]>(() => {
    const map = new Map<string, Product[]>();
    filteredProducts.forEach((p) => {
      const k = resolveBrandKey(p);
      const list = map.get(k) || [];
      list.push(p);
      map.set(k, list);
    });
    return Array.from(map.entries())
      .map(([key, items]) => ({
        spec: BRAND_SPECS[key] || BRAND_SPECS.chatgpt,
        items: [...items].sort(
          (a, b) =>
            (a.sort_order ?? 100) - (b.sort_order ?? 100) ||
            Number(a.price_cny) - Number(b.price_cny)
        ),
      }))
      .sort((a, b) => a.spec.order - b.spec.order);
  }, [filteredProducts]);

  // If user searches or picks a single brand in grouped mode, keep grouped card clean unless they switch to flat
  const effectiveViewMode = search.trim() ? "flat" : viewMode;

  return (
    <ShopShell>
      <TechBackdrop />
      <StorefrontHeader search={search} onSearchChange={setSearch} showSearch />

      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-7 sm:pt-9 pb-16">
        {/* Clean, Buyer-Friendly Hero Header */}
        <section className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between pb-6 border-b border-white/[0.08]">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/[0.07] px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
              <span className="relative flex size-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full size-1.5 bg-emerald-400" />
              </span>
              <span>24 小时自动发货 · 服务在线</span>
            </div>

            <h1 className="text-2xl sm:text-[32px] font-semibold tracking-tight leading-tight bg-gradient-to-b from-white via-white to-zinc-400 bg-clip-text text-transparent">
              瓜皮发卡 · AI 会员自助直充
            </h1>
            <p className="text-[13px] text-zinc-400 max-w-xl leading-relaxed">
              免注册下单秒发卡密，支持 ChatGPT、Gemini、Claude、Grok 等主流 AI 会员极速直充本人账号。
            </p>
          </div>

          {/* Clear Buyer Trust Strip */}
          <div className="grid grid-cols-3 divide-x divide-white/[0.08] rounded-2xl border border-white/[0.08] bg-white/[0.025] backdrop-blur-md shrink-0">
            <div className="px-4 py-2.5">
              <div className="text-[10px] text-zinc-500">发货速度</div>
              <div className="mt-0.5 text-xs font-semibold text-white">付款秒发</div>
            </div>
            <div className="px-4 py-2.5">
              <div className="text-[10px] text-zinc-500">充值方式</div>
              <div className="mt-0.5 text-xs font-semibold text-white">独立虚拟卡</div>
            </div>
            <div className="px-4 py-2.5">
              <div className="text-[10px] text-zinc-500">售后保障</div>
              <div className="mt-0.5 text-xs font-semibold text-emerald-300">失败退码</div>
            </div>
          </div>
        </section>

        {/* Brand Filter Pills + View Mode Toggle */}
        <section className="mt-5 mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="shop-pill-tray inline-flex flex-wrap items-center gap-1 rounded-2xl sm:rounded-full border border-white/[0.08] bg-white/[0.025] p-1 w-fit">
            <button
              type="button"
              onClick={() => setSelectedBrand("all")}
              className={cn(
                "relative h-7 px-3.5 rounded-full text-xs font-medium transition-colors cursor-pointer",
                selectedBrand === "all" ? "text-[#050608]" : "text-zinc-400 hover:text-zinc-100"
              )}
            >
              {selectedBrand === "all" && (
                <motion.span
                  layoutId="store-brand-pill"
                  transition={{ type: "spring", stiffness: 420, damping: 32 }}
                  className="absolute inset-0 rounded-full bg-white shadow-[0_0_20px_rgba(255,255,255,0.22)]"
                />
              )}
              <span className="relative z-10">全部品牌</span>
            </button>

            {brandTabs.map(({ spec }) => {
              const active = selectedBrand === spec.key;
              return (
                <button
                  key={spec.key}
                  type="button"
                  onClick={() => setSelectedBrand(spec.key)}
                  className={cn(
                    "relative h-7 px-3.5 rounded-full text-xs font-medium transition-colors cursor-pointer",
                    active ? "text-[#050608]" : "text-zinc-400 hover:text-zinc-100"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="store-brand-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-white shadow-[0_0_20px_rgba(255,255,255,0.22)]"
                    />
                  )}
                  <span className="relative z-10">{spec.name}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2.5">
            <div className="relative flex-1 sm:hidden">
              <Search className="pointer-events-none size-3.5 text-zinc-500 absolute left-3 top-2.5" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索套餐..."
                className="h-8 pl-8 text-xs rounded-full bg-white/[0.04] border-white/[0.08] text-zinc-100 placeholder:text-zinc-500 shadow-none"
              />
            </div>

            {/* View Toggle: Brand Grouped (default) vs Flat All Tiers */}
            <div className="shop-pill-tray inline-flex items-center rounded-full border border-white/[0.08] bg-white/[0.025] p-0.5 text-[11px] shrink-0">
              <button
                type="button"
                onClick={() => setViewMode("grouped")}
                className={cn(
                  "inline-flex items-center gap-1.5 h-7 px-3 rounded-full transition-colors cursor-pointer",
                  effectiveViewMode === "grouped"
                    ? "shop-view-active bg-white/14 text-white font-medium"
                    : "text-zinc-400 hover:text-zinc-200"
                )}
              >
                <Layers className="size-3" />
                <span>品牌聚合</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode("flat")}
                className={cn(
                  "inline-flex items-center gap-1.5 h-7 px-3 rounded-full transition-colors cursor-pointer",
                  effectiveViewMode === "flat"
                    ? "shop-view-active bg-white/14 text-white font-medium"
                    : "text-zinc-400 hover:text-zinc-200"
                )}
              >
                <LayoutGrid className="size-3" />
                <span>全部档位</span>
              </button>
            </div>
          </div>
        </section>

        {/* Main Content: Loading / Empty / Brand-Grouped Cards / Flat Grid */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[1, 2, 3, 4, 5, 6].map((i) => (
              <div
                key={i}
                className="rounded-[20px] bg-white/[0.03] border border-white/[0.08] p-5 space-y-4 animate-pulse"
              >
                <div className="flex items-center gap-3">
                  <div className="size-10 rounded-xl bg-white/[0.06]" />
                  <div className="space-y-1.5 flex-1">
                    <div className="h-4 w-28 rounded bg-white/[0.07]" />
                    <div className="h-3 w-44 rounded bg-white/[0.04]" />
                  </div>
                </div>
                <div className="flex flex-wrap gap-2 pt-1">
                  <div className="h-8 w-20 rounded-lg bg-white/[0.05]" />
                  <div className="h-8 w-20 rounded-lg bg-white/[0.05]" />
                  <div className="h-8 w-20 rounded-lg bg-white/[0.05]" />
                </div>
                <div className="pt-4 border-t border-white/[0.06] flex items-center justify-between">
                  <div className="h-6 w-24 rounded bg-white/[0.07]" />
                  <div className="h-9 w-24 rounded-full bg-white/[0.07]" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <SpotlightCard className="w-full" innerClassName="py-16 px-6 text-center">
            <div className="text-sm font-medium text-white">暂未找到匹配的套餐</div>
            <p className="text-xs text-zinc-400 mt-1">
              请尝试更换搜索关键词或切换品牌分类。
            </p>
          </SpotlightCard>
        ) : effectiveViewMode === "grouped" ? (
          /* VIEW A: Flagship Brand-Grouped Cards (27 SKUs condensed into 6-8 clean cards) */
          <div
            className={cn(
              "grid gap-5",
              brandGroups.length === 1
                ? "grid-cols-1 max-w-xl"
                : brandGroups.length === 2
                  ? "grid-cols-1 md:grid-cols-2 max-w-4xl"
                  : "grid-cols-1 md:grid-cols-2 lg:grid-cols-3"
            )}
          >
            {brandGroups.map((group, gIdx) => {
              const { spec, items } = group;
              const pickedId = selectedTierByBrand[spec.key];
              const active = items.find((p) => p.id === pickedId) || items[0];
              const stock = active.stock ?? 0;
              const outOfStock = stock <= 0 && active.stock_mode !== "auto_generate";
              const stockLabel =
                active.stock_mode === "auto_generate"
                  ? "库存充足"
                  : stock > 0
                  ? `余 ${stock} 枚`
                  : "暂时缺货";
              const priceNum = Number(active.price_cny);
              const origNum = Number(active.original_price_cny || 0);
              const saveAmount = origNum > priceNum ? Math.round(origNum - priceNum) : 0;

              return (
                <motion.div
                  key={spec.key}
                  className="h-full"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.28,
                    delay: Math.min(gIdx * 0.04, 0.2),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                >
                  <SpotlightCard
                    accent={spec.accent}
                    className="h-full"
                    innerClassName="p-0"
                  >
                    <div className="flex-1 flex flex-col">
                      {/* Crisp Brand Header Strip */}
                      <div
                        className={cn(
                          "px-5 pt-4 pb-3.5 border-b border-white/[0.07] bg-gradient-to-br",
                          spec.bannerBg
                        )}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <div
                              className={cn(
                                "size-10 rounded-xl border flex items-center justify-center shrink-0",
                                spec.iconTileClass
                              )}
                            >
                              <spec.Mark className="size-5" />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <h2 className="text-[17px] font-semibold tracking-tight text-white truncate">
                                  {spec.name}
                                </h2>
                                <span className="text-[10px] font-mono text-zinc-500 uppercase truncate">
                                  {spec.org}
                                </span>
                              </div>
                              <p className="text-xs text-zinc-400 mt-0.5 truncate">
                                {spec.tagline}
                              </p>
                            </div>
                          </div>

                          <span className="shrink-0 rounded-full border border-white/[0.09] bg-white/[0.04] px-2.5 py-0.5 text-[10px] font-mono text-zinc-300">
                            {items.length} 档可选
                          </span>
                        </div>
                      </div>

                      {/* Interactive Tier Chips inside the Brand Card */}
                      <div className="flex-1 flex flex-col justify-between px-5 pt-3.5 pb-3.5 gap-3">
                        <div className="space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[11px] text-zinc-500">选择订阅档位</span>
                            {items.length > 6 && (
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedBrands((prev) => ({
                                    ...prev,
                                    [spec.key]: !prev[spec.key],
                                  }))
                                }
                                className="text-[11px] text-zinc-400 hover:text-white transition-colors cursor-pointer"
                              >
                                {expandedBrands[spec.key] ? "收起部分" : `展开全部 (${items.length})`}
                              </button>
                            )}
                          </div>
                          <div className="flex flex-wrap gap-1.5">
                            {(() => {
                              const isExpanded = Boolean(expandedBrands[spec.key]);
                              const MAX_COLLAPSED = 6;
                              let visibleItems = isExpanded ? items : items.slice(0, MAX_COLLAPSED);
                              // Ensure currently active item stays visible if collapsed
                              if (!isExpanded && !visibleItems.some((it) => it.id === active.id)) {
                                visibleItems = [...items.slice(0, MAX_COLLAPSED - 1), active];
                              }
                              const hiddenCount = items.length - visibleItems.length;
                              return (
                                <>
                                  {visibleItems.map((item) => {
                                    const isSelected = item.id === active.id;
                                    const label = getTierLabel(item);
                                    return (
                                      <button
                                        key={item.id}
                                        type="button"
                                        onClick={() =>
                                          setSelectedTierByBrand((prev) => ({
                                            ...prev,
                                            [spec.key]: item.id,
                                          }))
                                        }
                                        className={cn(
                                          "shop-tier-chip inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs transition-all cursor-pointer",
                                          isSelected
                                            ? cn("shop-tier-chip-active font-semibold", spec.pillActiveClass)
                                            : "border-white/[0.09] bg-white/[0.03] text-zinc-300 hover:border-white/25 hover:text-white"
                                        )}
                                      >
                                        {isSelected && <Check className="size-3 shrink-0" />}
                                        <span className="whitespace-nowrap">{label}</span>
                                        {item.is_hot && (
                                          <span className="rounded bg-rose-500/20 px-1 py-0.2 text-[9px] font-semibold text-rose-400">
                                            热
                                          </span>
                                        )}
                                        <span
                                          className={cn(
                                            "font-mono text-[11px] tabular-nums",
                                            isSelected ? "opacity-90" : "text-zinc-500"
                                          )}
                                        >
                                          ¥{Math.round(Number(item.price_cny))}
                                        </span>
                                      </button>
                                    );
                                  })}
                                  {hiddenCount > 0 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedBrands((prev) => ({
                                          ...prev,
                                          [spec.key]: true,
                                        }))
                                      }
                                      className="shop-tier-chip inline-flex items-center rounded-lg border border-dashed border-white/[0.14] px-2.5 py-1.5 text-[11px] text-zinc-400 hover:text-white hover:border-white/30 transition-colors cursor-pointer"
                                    >
                                      +{hiddenCount} 更多档位
                                    </button>
                                  )}
                                </>
                              );
                            })()}
                          </div>
                        </div>

                        {/* Active Tier Compact Info pinned right above footer */}
                        <div className="pt-2 flex items-center justify-between gap-2 text-[11px] text-zinc-400">
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className={cn(
                                "size-1.5 rounded-full shrink-0",
                                outOfStock
                                  ? "bg-zinc-600"
                                  : "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.85)]"
                              )}
                            />
                            <span className="truncate text-zinc-300">{active.title}</span>
                          </div>
                          <span className="shrink-0 font-mono text-zinc-500">
                            {stockLabel}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Price + Buy Action Footer — ALWAYS pinned to card bottom */}
                    <div className="mt-auto px-5 py-3.5 border-t border-white/[0.07] flex items-center justify-between gap-3 bg-white/[0.015]">
                      <div className="min-w-0">
                        <div className="flex items-baseline gap-1.5">
                          <span className="text-[21px] font-semibold tracking-tight tabular-nums text-white">
                            ¥{formatMoney(active.price_cny)}
                          </span>
                          {active.original_price_cny && origNum > priceNum && (
                            <span className="text-xs text-zinc-500 line-through tabular-nums">
                              ¥{formatMoney(active.original_price_cny)}
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-mono mt-0.5 h-3.5 leading-3.5">
                          {saveAmount > 0 ? (
                            <span className="text-emerald-400">限时直降 ¥{saveAmount}</span>
                          ) : (
                            <span className="text-zinc-500">付款秒发 · 自动发货</span>
                          )}
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <Link
                          href={`/products/${encodeURIComponent(active.slug)}`}
                          className="shop-secondary-btn h-8.5 px-3 rounded-full border border-white/[0.1] bg-white/[0.03] hover:bg-white/[0.08] text-xs text-zinc-300 hover:text-white inline-flex items-center transition-colors"
                        >
                          详情
                        </Link>
                        <Button
                          type="button"
                          size="sm"
                          disabled={outOfStock}
                          onClick={() =>
                            router.push(`/products/${encodeURIComponent(active.slug)}?buy=1`)
                          }
                          className="h-8.5 px-4 rounded-full text-xs font-medium cursor-pointer bg-white text-[#050608] hover:bg-zinc-200 shadow-[0_0_20px_rgba(255,255,255,0.14)] active:scale-[0.97] transition-all"
                        >
                          {outOfStock ? "缺货" : "立即购买"}
                        </Button>
                      </div>
                    </div>
                  </SpotlightCard>
                </motion.div>
              );
            })}
          </div>
        ) : (
          /* VIEW B: Flat All-Tiers View (Clean & Compact) */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredProducts.map((p, idx) => {
              const stock = p.stock ?? 0;
              const outOfStock = stock <= 0 && p.stock_mode !== "auto_generate";
              const stockLabel =
                p.stock_mode === "auto_generate"
                  ? "库存充足"
                  : stock > 0
                  ? `余 ${stock} 枚`
                  : "暂时缺货";
              const priceNum = Number(p.price_cny);
              const origNum = Number(p.original_price_cny || 0);
              const saveAmount = origNum > priceNum ? Math.round(origNum - priceNum) : 0;

              return (
                <motion.div
                  key={p.id}
                  className="h-full"
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.24,
                    delay: Math.min(idx * 0.03, 0.18),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                >
                  <SpotlightCard
                    accent={p.accent_color || "emerald"}
                    onClick={() => router.push(`/products/${encodeURIComponent(p.slug)}`)}
                    className="h-full cursor-pointer hover:-translate-y-0.5 transition-transform duration-200"
                    innerClassName="p-3"
                  >
                    <ProductCardArt
                      serviceCode={p.service_code}
                      planBadge={p.plan_badge}
                      planType={p.plan_type}
                      accentColor={p.accent_color}
                      badgeText={p.badge_text}
                      size="md"
                    />

                    <div className="px-1.5 pt-3 pb-1 flex-1 flex flex-col justify-between gap-3">
                      <div className="space-y-2">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="text-[14px] font-semibold tracking-tight text-white leading-snug line-clamp-1">
                            {p.title}
                          </h2>
                          {p.is_hot && (
                            <span className="shrink-0 rounded-full bg-rose-500/15 border border-rose-400/30 px-1.5 py-0.5 text-[9px] font-semibold text-rose-400">
                              热销
                            </span>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-2 text-[11px] text-zinc-400 tabular-nums">
                          <div className="flex items-center gap-1.5">
                            <span
                              className={cn(
                                "size-1.5 rounded-full",
                                outOfStock
                                  ? "bg-zinc-600"
                                  : "bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.85)]"
                              )}
                            />
                            <span>{stockLabel}</span>
                            <span className="text-zinc-700">·</span>
                            <span className="text-zinc-500">
                              {p.fulfillment_type === "proxy_ip" ? "付款秒发" : "自动发货"}
                            </span>
                          </div>
                          {saveAmount > 0 && (
                            <span className="rounded border border-white/[0.1] bg-white/[0.05] px-1.5 py-0.5 text-[10px] font-mono text-zinc-300">
                              -¥{saveAmount}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="pt-2.5 border-t border-white/[0.07] flex items-center justify-between gap-2">
                        <div className="flex items-baseline gap-1.5 min-w-0">
                          <span className="text-[19px] font-semibold tracking-tight tabular-nums text-white">
                            ¥{formatMoney(p.price_cny)}
                          </span>
                          {p.original_price_cny && origNum > priceNum && (
                            <span className="text-[11px] text-zinc-500 line-through tabular-nums truncate">
                              ¥{formatMoney(p.original_price_cny)}
                            </span>
                          )}
                        </div>

                        <Button
                          type="button"
                          size="sm"
                          disabled={outOfStock}
                          onClick={(e) => {
                            e.stopPropagation();
                            router.push(`/products/${encodeURIComponent(p.slug)}?buy=1`);
                          }}
                          className="h-8 px-3.5 rounded-full text-xs font-medium shrink-0 cursor-pointer bg-white text-[#050608] hover:bg-zinc-200 active:scale-[0.97] transition-all"
                        >
                          {outOfStock ? "缺货" : "购买"}
                        </Button>
                      </div>
                    </div>
                  </SpotlightCard>
                </motion.div>
              );
            })}
          </div>
        )}

        {/* Concise 3-Step Activation Strip */}
        <section className="mt-8">
          <SpotlightCard accent="blue" innerClassName="p-5 sm:p-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-white/[0.07]">
              <div className="flex items-center gap-2">
                <Sparkles className="size-4 text-sky-300" />
                <h2 className="text-sm font-semibold tracking-tight text-white">
                  三步自助完成订阅充值
                </h2>
              </div>
              <Button
                asChild
                size="sm"
                variant="outline"
                className="h-8 rounded-full px-4 text-xs border-white/[0.14] bg-white/[0.04] text-zinc-100 hover:bg-white/[0.1] hover:text-white gap-1.5 shrink-0"
              >
                <Link href="/redeem">
                  <span>已有卡密？进入激活控制台</span>
                  <ArrowUpRight className="size-3.5" />
                </Link>
              </Button>
            </div>

            <div className="pt-4 grid grid-cols-1 md:grid-cols-3 gap-3.5">
              {STEPS.map((step, i) => (
                <div
                  key={step.no}
                  className="relative rounded-xl border border-white/[0.06] bg-white/[0.02] px-4 py-3.5 space-y-1.5"
                >
                  <div className="font-mono text-[11px] text-sky-300">{step.no}</div>
                  <div className="text-xs font-semibold text-zinc-100">{step.title}</div>
                  <p className="text-[11px] text-zinc-400 leading-relaxed">{step.desc}</p>
                  {i < STEPS.length - 1 && (
                    <ArrowRight className="hidden md:block size-3.5 text-zinc-600 absolute -right-2.5 top-1/2 -translate-y-1/2 z-10" />
                  )}
                </div>
              ))}
            </div>
          </SpotlightCard>
        </section>
      </main>

      <StorefrontFooter />
    </ShopShell>
  );
}
