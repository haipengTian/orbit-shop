"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowDown,
  ArrowUpRight,
  Check,
  Flame,
  Layers,
  LayoutGrid,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest, Product } from "@/lib/api";
import {
  StorefrontFooter,
  StorefrontGuaranteeStrip,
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
import { ShopShell, useShopTheme } from "@/components/shop/shop-theme";
import {
  APPLE_EASE,
  AnimatedStepShowcase,
  HeroCardShowcase,
  HeroShowcaseItem,
  RollingPrice,
  SPRING_SNAPPY,
  SheenButton,
} from "@/components/shop/motion-primitives";
import { formatMoney } from "@/components/admin/ui-kit";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const STEPS = [
  {
    no: "01",
    title: "选定档位下单",
    desc: "免注册填写接收邮箱与查单密码，支持支付宝 / 微信扫码付款。",
  },
  {
    no: "02",
    title: "付款秒发卡密",
    desc: "支付成功后自动弹出高熵卡密并同步发送至邮箱，随时可查单找回。",
  },
  {
    no: "03",
    title: "一键激活到账",
    desc: "在激活控制台粘贴卡密与账号凭据，全自动完成官方会员直充。",
  },
];

interface BrandSpec {
  key: string;
  name: string;
  org: string;
  tagline: string;
  accent: "emerald" | "blue" | "violet" | "amber";
  finish: HeroShowcaseItem["finish"];
  order: number;
  Mark: React.ComponentType<{ className?: string }>;
  iconLight: string;
  iconDark: string;
  pillLight: string;
  pillDark: string;
}

const BRAND_SPECS: Record<string, BrandSpec> = {
  chatgpt: {
    key: "chatgpt",
    name: "ChatGPT",
    org: "OPENAI",
    tagline: "Plus / Pro / Go 官方直充本人账号",
    accent: "emerald",
    finish: "emerald",
    order: 10,
    Mark: OpenAIMark,
    iconLight: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
    iconDark: "bg-emerald-500/15 text-emerald-300 border-emerald-400/25",
    pillLight: "border-emerald-600/35 bg-emerald-50 text-emerald-900 shadow-2xs",
    pillDark: "border-emerald-400/55 bg-emerald-400/15 text-emerald-100",
  },
  gemini: {
    key: "gemini",
    name: "Gemini",
    org: "GOOGLE AI",
    tagline: "Google One AI Plus / Pro / Ultra 会员",
    accent: "blue",
    finish: "sapphire",
    order: 20,
    Mark: GeminiMark,
    iconLight: "bg-sky-50 text-sky-700 border-sky-200/80",
    iconDark: "bg-sky-500/15 text-sky-300 border-sky-400/25",
    pillLight: "border-sky-600/35 bg-sky-50 text-sky-900 shadow-2xs",
    pillDark: "border-sky-400/55 bg-sky-400/15 text-sky-100",
  },
  claude: {
    key: "claude",
    name: "Claude",
    org: "ANTHROPIC",
    tagline: "Pro / Max 5x / Max 20x 官方会员直充",
    accent: "amber",
    finish: "champagne",
    order: 30,
    Mark: ClaudeMark,
    iconLight: "bg-amber-50 text-amber-700 border-amber-200/80",
    iconDark: "bg-amber-500/15 text-amber-300 border-amber-400/25",
    pillLight: "border-amber-600/35 bg-amber-50 text-amber-950 shadow-2xs",
    pillDark: "border-amber-400/55 bg-amber-400/15 text-amber-100",
  },
  grok: {
    key: "grok",
    name: "Grok",
    org: "X.AI",
    tagline: "Plus / Premium / Super / Ultra 极速直充",
    accent: "violet",
    finish: "amethyst",
    order: 40,
    Mark: GrokMark,
    iconLight: "bg-violet-50 text-violet-700 border-violet-200/80",
    iconDark: "bg-violet-500/15 text-violet-300 border-violet-400/25",
    pillLight: "border-violet-600/35 bg-violet-50 text-violet-950 shadow-2xs",
    pillDark: "border-violet-400/55 bg-violet-400/15 text-violet-100",
  },
  nous: {
    key: "nous",
    name: "Hermes",
    org: "NOUS RESEARCH",
    tagline: "Hermes Plus / Super / Ultra 会员直充",
    accent: "emerald",
    finish: "emerald",
    order: 50,
    Mark: CrestMark,
    iconLight: "bg-teal-50 text-teal-700 border-teal-200/80",
    iconDark: "bg-emerald-500/15 text-emerald-300 border-emerald-400/25",
    pillLight: "border-teal-600/35 bg-teal-50 text-teal-950 shadow-2xs",
    pillDark: "border-emerald-400/55 bg-emerald-400/15 text-emerald-100",
  },
  opencode: {
    key: "opencode",
    name: "opencode",
    org: "OPENCODE.AI",
    tagline: "Go / Go Plus 开发者 AI 编程订阅",
    accent: "blue",
    finish: "titanium",
    order: 60,
    Mark: CodeMark,
    iconLight: "bg-slate-100 text-slate-800 border-slate-200/90",
    iconDark: "bg-sky-500/15 text-sky-300 border-sky-400/25",
    pillLight: "border-slate-800/30 bg-slate-100 text-slate-950 shadow-2xs",
    pillDark: "border-sky-400/55 bg-sky-400/15 text-sky-100",
  },
  devin: {
    key: "devin",
    name: "Devin",
    org: "COGNITION",
    tagline: "AI 软件工程师会员直充",
    accent: "emerald",
    finish: "titanium",
    order: 70,
    Mark: CodeMark,
    iconLight: "bg-emerald-50 text-emerald-700 border-emerald-200/80",
    iconDark: "bg-emerald-500/15 text-emerald-300 border-emerald-400/25",
    pillLight: "border-emerald-600/35 bg-emerald-50 text-emerald-950 shadow-2xs",
    pillDark: "border-emerald-400/55 bg-emerald-400/15 text-emerald-100",
  },
  x: {
    key: "x",
    name: "X Premium",
    org: "X CORP",
    tagline: "蓝标认证与创作者高权益会员",
    accent: "violet",
    finish: "titanium",
    order: 80,
    Mark: CrestMark,
    iconLight: "bg-slate-100 text-slate-900 border-slate-200/90",
    iconDark: "bg-violet-500/15 text-violet-300 border-violet-400/25",
    pillLight: "border-slate-800/30 bg-slate-100 text-slate-950 shadow-2xs",
    pillDark: "border-violet-400/55 bg-violet-400/15 text-violet-100",
  },
  proxy: {
    key: "proxy",
    name: "静态家宽 IP",
    org: "STATIC ISP",
    tagline: "独享原生住宅线路，付款秒发即用",
    accent: "blue",
    finish: "sapphire",
    order: 90,
    Mark: ProxyMark,
    iconLight: "bg-sky-50 text-sky-700 border-sky-200/80",
    iconDark: "bg-sky-500/15 text-sky-300 border-sky-400/25",
    pillLight: "border-sky-600/35 bg-sky-50 text-sky-900 shadow-2xs",
    pillDark: "border-sky-400/55 bg-sky-400/15 text-sky-100",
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
  return (
    raw
      .replace(/^Google\s+AI\s+/i, "")
      .replace(/^ChatGPT\s+/i, "")
      .replace(/^GPT\s+/i, "")
      .replace(/^Claude\s+/i, "")
      .replace(/^Grok\s+/i, "")
      .replace(/^Hermes\s+/i, "")
      .replace(/^opencode\s+/i, "")
      .trim() || raw
  );
}

interface BrandGroup {
  spec: BrandSpec;
  items: Product[];
}

function StorefrontContent() {
  const router = useRouter();
  const { isLight } = useShopTheme();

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

  const allBrandGroups = useMemo<BrandGroup[]>(() => {
    const map = new Map<string, Product[]>();
    products.forEach((p) => {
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
  }, [products]);

  const heroShowcaseItems = useMemo<HeroShowcaseItem[]>(() => {
    return allBrandGroups.map(({ spec, items }) => {
      const sortedByPrice = [...items].sort((a, b) => Number(a.price_cny) - Number(b.price_cny));
      const cheapest = sortedByPrice[0];
      const featured = items.find((i) => i.is_hot) || items[0];
      return {
        key: spec.key,
        name: spec.name,
        org: spec.org,
        tagline: spec.tagline,
        minPrice: Number(cheapest?.price_cny || 0),
        tierCount: items.length,
        sampleTier: getTierLabel(featured),
        slug: featured?.slug,
        finish: spec.finish,
      };
    });
  }, [allBrandGroups]);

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

  const effectiveViewMode = search.trim() ? "flat" : viewMode;

  const scrollToCatalog = () => {
    const el = document.getElementById("catalog");
    el?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <>
      <TechBackdrop />
      <StorefrontHeader search={search} onSearchChange={setSearch} showSearch />

      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-14 pb-20">
        {/* ============================================================
            FLAGSHIP HERO: Swiss Editorial Left + 3D Titanium Pass Right
           ============================================================ */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center pb-12 sm:pb-16">
          {/* Left Editorial Column */}
          <div className="lg:col-span-7 space-y-6">
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.4, ease: APPLE_EASE }}
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-medium",
                isLight
                  ? "border-slate-900/[0.08] bg-white text-slate-600 shadow-2xs"
                  : "border-white/[0.1] bg-white/[0.04] text-zinc-300"
              )}
            >
              <span className="size-1.5 rounded-full bg-emerald-500" />
              <span>24 小时全自动发卡 · 独立虚拟卡直充</span>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.48, delay: 0.06, ease: APPLE_EASE }}
              className="space-y-3"
            >
              <h1
                className={cn(
                  "text-[34px] sm:text-[46px] lg:text-[54px] font-semibold tracking-[-0.038em] leading-[1.08]",
                  isLight ? "text-[#111113]" : "text-white"
                )}
              >
                主流 AI 会员，
                <br />
                <span className={cn(isLight ? "text-slate-400" : "text-zinc-400")}>
                  一步直充本人账号。
                </span>
              </h1>
              <p
                className={cn(
                  "text-[14px] sm:text-[15px] max-w-lg leading-relaxed",
                  isLight ? "text-slate-600" : "text-zinc-400"
                )}
              >
                免注册下单秒发高熵卡密，支持 ChatGPT、Gemini、Claude、Grok、Hermes 等多平台官方会员与静态住宅线路，失败自动退码。
              </p>
            </motion.div>

            {/* Primary & Secondary CTAs */}
            <motion.div
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.46, delay: 0.13, ease: APPLE_EASE }}
              className="flex flex-wrap items-center gap-3 pt-1"
            >
              <SheenButton
                onClick={scrollToCatalog}
                className={cn(
                  "h-11 px-6 text-[13px]",
                  isLight
                    ? "shop-on-dark bg-[#111113] text-white hover:bg-[#232328] shadow-[0_14px_30px_-12px_rgba(15,23,42,0.45)]"
                    : "bg-white text-[#09090b] hover:bg-zinc-100 shadow-[0_14px_32px_-12px_rgba(255,255,255,0.28)]"
                )}
              >
                <span>挑选订阅档位</span>
                <ArrowDown className="size-3.5 transition-transform group-hover/sheen:translate-y-0.5" />
              </SheenButton>

              <Link
                href="/redeem"
                className={cn(
                  "inline-flex items-center gap-1.5 h-11 px-5 rounded-full border text-[13px] font-medium transition-all active:scale-[0.98]",
                  isLight
                    ? "border-slate-900/[0.1] bg-white text-slate-800 hover:border-slate-900/20 hover:bg-slate-50 shadow-2xs"
                    : "border-white/[0.12] bg-white/[0.04] text-zinc-200 hover:bg-white/[0.09] hover:text-white"
                )}
              >
                <span>已有卡密？进入激活台</span>
                <ArrowUpRight className="size-3.5" />
              </Link>
            </motion.div>

            {/* Swiss Hairline Metrics */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.45, delay: 0.2, ease: APPLE_EASE }}
              className={cn(
                "pt-4 flex flex-wrap items-center gap-x-7 gap-y-3 border-t max-w-lg",
                isLight ? "border-slate-900/[0.07]" : "border-white/[0.08]"
              )}
            >
              <div>
                <div
                  className={cn(
                    "text-[15px] font-semibold tabular-nums tracking-tight",
                    isLight ? "text-slate-950" : "text-white"
                  )}
                >
                  &lt; 3 秒
                </div>
                <div className={cn("text-[11px]", isLight ? "text-slate-500" : "text-zinc-500")}>
                  支付完成即时发卡
                </div>
              </div>
              <div
                className={cn(
                  "h-7 w-px hidden sm:block",
                  isLight ? "bg-slate-900/[0.08]" : "bg-white/[0.08]"
                )}
              />
              <div>
                <div
                  className={cn(
                    "text-[15px] font-semibold tabular-nums tracking-tight",
                    isLight ? "text-slate-950" : "text-white"
                  )}
                >
                  独立虚拟卡
                </div>
                <div className={cn("text-[11px]", isLight ? "text-slate-500" : "text-zinc-500")}>
                  直充本人账号非共享
                </div>
              </div>
              <div
                className={cn(
                  "h-7 w-px hidden sm:block",
                  isLight ? "bg-slate-900/[0.08]" : "bg-white/[0.08]"
                )}
              />
              <div>
                <div className="text-[15px] font-semibold tabular-nums tracking-tight text-emerald-600 dark:text-emerald-400">
                  失败自动退码
                </div>
                <div className={cn("text-[11px]", isLight ? "text-slate-500" : "text-zinc-500")}>
                  异常即时释放无损失
                </div>
              </div>
            </motion.div>
          </div>

          {/* Right Interactive 3D Metallic Pass Deck */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{ duration: 0.56, delay: 0.12, ease: APPLE_EASE }}
            className="lg:col-span-5"
          >
            <HeroCardShowcase
              items={heroShowcaseItems}
              onQuickBuy={(slug) => router.push(`/products/${encodeURIComponent(slug)}?buy=1`)}
            />
          </motion.div>
        </section>

        {/* ============================================================
            CATALOG FILTER BAR (Apple Segmented Pills + View Switch)
           ============================================================ */}
        <section id="catalog" className="scroll-mt-20 pt-2">
          <div className="flex flex-col gap-4 pb-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <h2
                  className={cn(
                    "text-xl sm:text-2xl font-semibold tracking-[-0.025em]",
                    isLight ? "text-slate-950" : "text-white"
                  )}
                >
                  全部订阅与服务
                </h2>
                <p
                  className={cn(
                    "text-xs mt-1",
                    isLight ? "text-slate-500" : "text-zinc-400"
                  )}
                >
                  选择品牌与档位即可实时查看价格，支持切换平铺视图对比全部套餐
                </p>
              </div>

              {/* View Mode Segmented Control with Spring Thumb */}
              <div className="flex items-center gap-2.5">
                <div className="relative flex-1 sm:hidden">
                  <Search
                    className={cn(
                      "pointer-events-none size-3.5 absolute left-3 top-2.5",
                      isLight ? "text-slate-400" : "text-zinc-500"
                    )}
                  />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="搜索套餐..."
                    className={cn(
                      "h-8 pl-8 text-xs rounded-full shadow-none",
                      isLight
                        ? "bg-white border-slate-900/10 text-slate-900"
                        : "bg-white/[0.04] border-white/[0.09] text-zinc-100"
                    )}
                  />
                </div>

                <div
                  className={cn(
                    "inline-flex items-center rounded-full border p-1 text-xs shrink-0",
                    isLight
                      ? "bg-white border-slate-900/[0.08] shadow-2xs"
                      : "bg-white/[0.03] border-white/[0.08]"
                  )}
                >
                  {(
                    [
                      { id: "grouped", label: "品牌聚合", icon: Layers },
                      { id: "flat", label: "全部档位", icon: LayoutGrid },
                    ] as const
                  ).map((opt) => {
                    const active = effectiveViewMode === opt.id;
                    const Icon = opt.icon;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setViewMode(opt.id)}
                        className={cn(
                          "relative inline-flex items-center gap-1.5 h-7 px-3 rounded-full transition-colors cursor-pointer",
                          active
                            ? isLight
                              ? "shop-on-dark text-white font-medium"
                              : "text-[#09090b] font-medium"
                            : isLight
                              ? "text-slate-500 hover:text-slate-900"
                              : "text-zinc-400 hover:text-zinc-100"
                        )}
                      >
                        {active && (
                          <motion.span
                            layoutId="view-mode-thumb"
                            transition={SPRING_SNAPPY}
                            className={cn(
                              "absolute inset-0 rounded-full",
                              isLight ? "bg-[#111113]" : "bg-white"
                            )}
                          />
                        )}
                        <Icon className="relative z-10 size-3" />
                        <span className="relative z-10">{opt.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            {/* Brand Filter Rail */}
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setSelectedBrand("all")}
                className={cn(
                  "relative h-8 px-4 rounded-full text-xs font-medium transition-colors cursor-pointer border",
                  selectedBrand === "all"
                    ? isLight
                      ? "shop-on-dark border-transparent text-white"
                      : "border-transparent text-[#09090b]"
                    : isLight
                      ? "border-slate-900/[0.08] bg-white text-slate-600 hover:text-slate-950 hover:border-slate-900/18"
                      : "border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-zinc-100 hover:border-white/20"
                )}
              >
                {selectedBrand === "all" && (
                  <motion.span
                    layoutId="store-brand-pill"
                    transition={SPRING_SNAPPY}
                    className={cn(
                      "absolute inset-0 rounded-full",
                      isLight
                        ? "bg-[#111113] shadow-[0_6px_18px_-6px_rgba(15,23,42,0.4)]"
                        : "bg-white shadow-[0_6px_20px_-6px_rgba(255,255,255,0.28)]"
                    )}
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
                      "relative h-8 px-4 rounded-full text-xs font-medium transition-colors cursor-pointer border inline-flex items-center gap-1.5",
                      active
                        ? isLight
                          ? "shop-on-dark border-transparent text-white"
                          : "border-transparent text-[#09090b]"
                        : isLight
                          ? "border-slate-900/[0.08] bg-white text-slate-600 hover:text-slate-950 hover:border-slate-900/18"
                          : "border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-zinc-100 hover:border-white/20"
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="store-brand-pill"
                        transition={SPRING_SNAPPY}
                        className={cn(
                          "absolute inset-0 rounded-full",
                          isLight
                            ? "bg-[#111113] shadow-[0_6px_18px_-6px_rgba(15,23,42,0.4)]"
                            : "bg-white shadow-[0_6px_20px_-6px_rgba(255,255,255,0.28)]"
                        )}
                      />
                    )}
                    <spec.Mark className="relative z-10 size-3.5" />
                    <span className="relative z-10">{spec.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* ============================================================
              MAIN PRODUCT CATALOG (Smooth AnimatePresence View Transition)
             ============================================================ */}
          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {[1, 2, 3, 4, 5, 6].map((i) => (
                <div
                  key={i}
                  className={cn(
                    "rounded-[24px] border p-6 space-y-5 animate-pulse",
                    isLight
                      ? "bg-white border-slate-900/[0.07]"
                      : "bg-white/[0.03] border-white/[0.08]"
                  )}
                >
                  <div className="flex items-center gap-3.5">
                    <div
                      className={cn(
                        "size-11 rounded-2xl",
                        isLight ? "bg-slate-100" : "bg-white/[0.06]"
                      )}
                    />
                    <div className="space-y-2 flex-1">
                      <div
                        className={cn(
                          "h-4 w-28 rounded-md",
                          isLight ? "bg-slate-100" : "bg-white/[0.07]"
                        )}
                      />
                      <div
                        className={cn(
                          "h-3 w-44 rounded-md",
                          isLight ? "bg-slate-100/80" : "bg-white/[0.04]"
                        )}
                      />
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <div
                      className={cn(
                        "h-8 w-20 rounded-xl",
                        isLight ? "bg-slate-100" : "bg-white/[0.05]"
                      )}
                    />
                    <div
                      className={cn(
                        "h-8 w-24 rounded-xl",
                        isLight ? "bg-slate-100" : "bg-white/[0.05]"
                      )}
                    />
                    <div
                      className={cn(
                        "h-8 w-20 rounded-xl",
                        isLight ? "bg-slate-100" : "bg-white/[0.05]"
                      )}
                    />
                  </div>
                  <div className="pt-4 border-t border-black/[0.05] dark:border-white/[0.06] flex items-center justify-between">
                    <div
                      className={cn(
                        "h-7 w-24 rounded-md",
                        isLight ? "bg-slate-100" : "bg-white/[0.07]"
                      )}
                    />
                    <div
                      className={cn(
                        "h-9 w-24 rounded-full",
                        isLight ? "bg-slate-100" : "bg-white/[0.07]"
                      )}
                    />
                  </div>
                </div>
              ))}
            </div>
          ) : filteredProducts.length === 0 ? (
            <SpotlightCard className="w-full" innerClassName="py-16 px-6 text-center">
              <div
                className={cn(
                  "text-sm font-semibold",
                  isLight ? "text-slate-900" : "text-white"
                )}
              >
                暂未找到匹配的套餐
              </div>
              <p className={cn("text-xs mt-1", isLight ? "text-slate-500" : "text-zinc-400")}>
                请尝试更换搜索关键词或切换品牌分类。
              </p>
            </SpotlightCard>
          ) : (
            <AnimatePresence mode="wait">
              {effectiveViewMode === "grouped" ? (
                <motion.div
                  key={`grouped-${selectedBrand}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease: APPLE_EASE }}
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
                        initial={{ opacity: 0, y: 14 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.34,
                          delay: Math.min(gIdx * 0.045, 0.22),
                          ease: APPLE_EASE,
                        }}
                      >
                        <SpotlightCard
                          accent={spec.accent}
                          className="h-full hover:-translate-y-1 transition-transform duration-300"
                          innerClassName="p-0"
                        >
                          <div className="flex-1 flex flex-col">
                            {/* Sculpted Apple Configurator Header */}
                            <div
                              className={cn(
                                "px-5 pt-5 pb-4 border-b",
                                isLight ? "border-slate-900/[0.06]" : "border-white/[0.07]"
                              )}
                            >
                              <div className="flex items-start justify-between gap-3">
                                <div className="flex items-center gap-3.5 min-w-0">
                                  <div
                                    className={cn(
                                      "size-11 rounded-2xl border flex items-center justify-center shrink-0 transition-transform duration-300 group-hover:scale-105",
                                      isLight ? spec.iconLight : spec.iconDark
                                    )}
                                  >
                                    <spec.Mark className="size-5" />
                                  </div>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-2">
                                      <h3
                                        className={cn(
                                          "text-[17px] font-semibold tracking-[-0.02em] truncate",
                                          isLight ? "text-slate-950" : "text-white"
                                        )}
                                      >
                                        {spec.name}
                                      </h3>
                                      <span
                                        className={cn(
                                          "text-[10px] font-mono tracking-wider uppercase truncate",
                                          isLight ? "text-slate-400" : "text-zinc-500"
                                        )}
                                      >
                                        {spec.org}
                                      </span>
                                    </div>
                                    <p
                                      className={cn(
                                        "text-xs mt-0.5 truncate",
                                        isLight ? "text-slate-500" : "text-zinc-400"
                                      )}
                                    >
                                      {spec.tagline}
                                    </p>
                                  </div>
                                </div>

                                <span
                                  className={cn(
                                    "shrink-0 rounded-full border px-2.5 py-0.5 text-[10px] font-mono",
                                    isLight
                                      ? "border-slate-900/[0.08] bg-slate-50 text-slate-600"
                                      : "border-white/[0.09] bg-white/[0.04] text-zinc-300"
                                  )}
                                >
                                  {items.length} 档
                                </span>
                              </div>
                            </div>

                            {/* Interactive Tier Configurator */}
                            <div className="flex-1 flex flex-col justify-between px-5 pt-4 pb-4 gap-3.5">
                              <div className="space-y-2.5">
                                <div className="flex items-center justify-between">
                                  <span
                                    className={cn(
                                      "text-[11px] font-medium",
                                      isLight ? "text-slate-500" : "text-zinc-500"
                                    )}
                                  >
                                    选择订阅档位
                                  </span>
                                  {items.length > 6 && (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setExpandedBrands((prev) => ({
                                          ...prev,
                                          [spec.key]: !prev[spec.key],
                                        }))
                                      }
                                      className={cn(
                                        "text-[11px] font-medium transition-colors cursor-pointer",
                                        isLight
                                          ? "text-slate-500 hover:text-slate-950"
                                          : "text-zinc-400 hover:text-white"
                                      )}
                                    >
                                      {expandedBrands[spec.key] ? "收起" : `展开全部 (${items.length})`}
                                    </button>
                                  )}
                                </div>

                                <div className="flex flex-wrap gap-1.5">
                                  {(() => {
                                    const isExpanded = Boolean(expandedBrands[spec.key]);
                                    const MAX_COLLAPSED = 6;
                                    let visibleItems = isExpanded
                                      ? items
                                      : items.slice(0, MAX_COLLAPSED);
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
                                            <motion.button
                                              key={item.id}
                                              type="button"
                                              whileTap={{ scale: 0.96 }}
                                              onClick={() =>
                                                setSelectedTierByBrand((prev) => ({
                                                  ...prev,
                                                  [spec.key]: item.id,
                                                }))
                                              }
                                              className={cn(
                                                "inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs transition-all cursor-pointer",
                                                isSelected
                                                  ? cn(
                                                      "font-semibold",
                                                      isLight ? spec.pillLight : spec.pillDark
                                                    )
                                                  : isLight
                                                    ? "border-slate-900/[0.08] bg-[#fafafb] text-slate-700 hover:border-slate-900/20 hover:bg-slate-100/80"
                                                    : "border-white/[0.09] bg-white/[0.03] text-zinc-300 hover:border-white/25 hover:text-white"
                                              )}
                                            >
                                              {isSelected && <Check className="size-3 shrink-0" />}
                                              <span className="whitespace-nowrap">{label}</span>
                                              {item.is_hot && (
                                                <span className="inline-flex items-center gap-0.5 rounded-md bg-rose-500/15 px-1 py-0.5 text-[9px] font-semibold text-rose-600 dark:text-rose-400">
                                                  <Flame className="size-2.5" />热
                                                </span>
                                              )}
                                              <span
                                                className={cn(
                                                  "font-mono text-[11px] tabular-nums",
                                                  isSelected
                                                    ? "opacity-90"
                                                    : isLight
                                                      ? "text-slate-400"
                                                      : "text-zinc-500"
                                                )}
                                              >
                                                ¥{Math.round(Number(item.price_cny))}
                                              </span>
                                            </motion.button>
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
                                            className={cn(
                                              "inline-flex items-center rounded-xl border border-dashed px-2.5 py-1.5 text-[11px] transition-colors cursor-pointer",
                                              isLight
                                                ? "border-slate-300 text-slate-500 hover:border-slate-500 hover:text-slate-900"
                                                : "border-white/[0.14] text-zinc-400 hover:border-white/30 hover:text-white"
                                            )}
                                          >
                                            +{hiddenCount} 更多档位
                                          </button>
                                        )}
                                      </>
                                    );
                                  })()}
                                </div>
                              </div>

                              {/* Selected Tier Compact Status */}
                              <div className="pt-1 flex items-center justify-between gap-2 text-[11px]">
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span
                                    className={cn(
                                      "size-1.5 rounded-full shrink-0",
                                      outOfStock ? "bg-zinc-400" : "bg-emerald-500"
                                    )}
                                  />
                                  <span
                                    className={cn(
                                      "truncate font-medium",
                                      isLight ? "text-slate-700" : "text-zinc-300"
                                    )}
                                  >
                                    {active.title}
                                  </span>
                                </div>
                                <span
                                  className={cn(
                                    "shrink-0 font-mono",
                                    isLight ? "text-slate-400" : "text-zinc-500"
                                  )}
                                >
                                  {stockLabel}
                                </span>
                              </div>
                            </div>
                          </div>

                          {/* Uniform Bottom Action Footer with Rolling Price */}
                          <div
                            className={cn(
                              "mt-auto px-5 py-4 border-t flex items-center justify-between gap-3",
                              isLight
                                ? "border-slate-900/[0.06] bg-[#fafafb]/70"
                                : "border-white/[0.07] bg-white/[0.015]"
                            )}
                          >
                            <div className="min-w-0">
                              <div className="flex items-baseline gap-1.5">
                                <RollingPrice
                                  value={active.price_cny}
                                  className={cn(
                                    "text-[22px] font-semibold",
                                    isLight ? "text-slate-950" : "text-white"
                                  )}
                                />
                                {active.original_price_cny && origNum > priceNum && (
                                  <span
                                    className={cn(
                                      "text-xs line-through tabular-nums",
                                      isLight ? "text-slate-400" : "text-zinc-500"
                                    )}
                                  >
                                    ¥{formatMoney(active.original_price_cny)}
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] mt-0.5 h-4 leading-4">
                                {saveAmount > 0 ? (
                                  <span className="font-medium text-emerald-600 dark:text-emerald-400">
                                    立省 ¥{saveAmount}
                                  </span>
                                ) : (
                                  <span className={cn(isLight ? "text-slate-400" : "text-zinc-500")}>
                                    付款秒发 · 自动发货
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              <Link
                                href={`/products/${encodeURIComponent(active.slug)}`}
                                className={cn(
                                  "h-9 px-3.5 rounded-full border text-xs font-medium inline-flex items-center transition-colors",
                                  isLight
                                    ? "border-slate-900/[0.1] bg-white text-slate-700 hover:bg-slate-100 hover:text-slate-950"
                                    : "border-white/[0.1] bg-white/[0.04] text-zinc-300 hover:bg-white/[0.1] hover:text-white"
                                )}
                              >
                                详情
                              </Link>
                              <SheenButton
                                disabled={outOfStock}
                                onClick={() =>
                                  router.push(`/products/${encodeURIComponent(active.slug)}?buy=1`)
                                }
                                className={cn(
                                  "h-9 px-4 text-xs",
                                  isLight
                                    ? "shop-on-dark bg-[#111113] text-white hover:bg-[#27272a] shadow-[0_8px_20px_-8px_rgba(15,23,42,0.45)]"
                                    : "bg-white text-[#09090b] hover:bg-zinc-200 shadow-[0_8px_20px_-8px_rgba(255,255,255,0.22)]"
                                )}
                              >
                                {outOfStock ? "缺货" : "立即购买"}
                              </SheenButton>
                            </div>
                          </div>
                        </SpotlightCard>
                      </motion.div>
                    );
                  })}
                </motion.div>
              ) : (
                <motion.div
                  key={`flat-${selectedBrand}-${search}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.24, ease: APPLE_EASE }}
                  className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
                >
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
                        initial={{ opacity: 0, y: 12 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                          duration: 0.28,
                          delay: Math.min(idx * 0.025, 0.2),
                          ease: APPLE_EASE,
                        }}
                      >
                        <SpotlightCard
                          accent={p.accent_color || "emerald"}
                          onClick={() => router.push(`/products/${encodeURIComponent(p.slug)}`)}
                          className="h-full cursor-pointer hover:-translate-y-1 transition-transform duration-300"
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

                          <div className="px-1.5 pt-3.5 pb-1 flex-1 flex flex-col justify-between gap-3">
                            <div className="space-y-2">
                              <div className="flex items-center justify-between gap-2">
                                <h3
                                  className={cn(
                                    "text-[14px] font-semibold tracking-tight leading-snug line-clamp-1",
                                    isLight ? "text-slate-950" : "text-white"
                                  )}
                                >
                                  {p.title}
                                </h3>
                                {p.is_hot && (
                                  <span className="shrink-0 rounded-full bg-rose-500/12 border border-rose-500/25 px-1.5 py-0.5 text-[9px] font-semibold text-rose-600 dark:text-rose-400">
                                    热销
                                  </span>
                                )}
                              </div>

                              <div
                                className={cn(
                                  "flex items-center justify-between gap-2 text-[11px] tabular-nums",
                                  isLight ? "text-slate-500" : "text-zinc-400"
                                )}
                              >
                                <div className="flex items-center gap-1.5">
                                  <span
                                    className={cn(
                                      "size-1.5 rounded-full",
                                      outOfStock ? "bg-zinc-400" : "bg-emerald-500"
                                    )}
                                  />
                                  <span>{stockLabel}</span>
                                  <span className="opacity-35">·</span>
                                  <span>
                                    {p.fulfillment_type === "proxy_ip" ? "付款秒发" : "自动发货"}
                                  </span>
                                </div>
                                {saveAmount > 0 && (
                                  <span className="rounded-md bg-emerald-500/10 px-1.5 py-0.5 text-[10px] font-mono font-medium text-emerald-600 dark:text-emerald-400">
                                    -¥{saveAmount}
                                  </span>
                                )}
                              </div>
                            </div>

                            <div
                              className={cn(
                                "pt-3 border-t flex items-center justify-between gap-2",
                                isLight ? "border-slate-900/[0.06]" : "border-white/[0.07]"
                              )}
                            >
                              <div className="flex items-baseline gap-1.5 min-w-0">
                                <span
                                  className={cn(
                                    "text-[19px] font-semibold tracking-tight tabular-nums",
                                    isLight ? "text-slate-950" : "text-white"
                                  )}
                                >
                                  ¥{formatMoney(p.price_cny)}
                                </span>
                                {p.original_price_cny && origNum > priceNum && (
                                  <span
                                    className={cn(
                                      "text-[11px] line-through tabular-nums truncate",
                                      isLight ? "text-slate-400" : "text-zinc-500"
                                    )}
                                  >
                                    ¥{formatMoney(p.original_price_cny)}
                                  </span>
                                )}
                              </div>

                              <SheenButton
                                disabled={outOfStock}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  router.push(`/products/${encodeURIComponent(p.slug)}?buy=1`);
                                }}
                                className={cn(
                                  "h-8 px-3.5 text-xs shrink-0",
                                  isLight
                                    ? "shop-on-dark bg-[#111113] text-white hover:bg-[#27272a]"
                                    : "bg-white text-[#09090b] hover:bg-zinc-200"
                                )}
                              >
                                {outOfStock ? "缺货" : "购买"}
                              </SheenButton>
                            </div>
                          </div>
                        </SpotlightCard>
                      </motion.div>
                    );
                  })}
                </motion.div>
              )}
            </AnimatePresence>
          )}
        </section>

        {/* ============================================================
            EDITORIAL 3-STEP FLOW WITH ANIMATED BEAM + GUARANTEE STRIP
           ============================================================ */}
        <AnimatedStepShowcase
          steps={STEPS}
          action={
            <Link
              href="/redeem"
              className={cn(
                "inline-flex items-center gap-1.5 h-9 px-4 rounded-full border text-xs font-medium transition-all shrink-0",
                isLight
                  ? "border-slate-900/[0.1] bg-[#fafafb] text-slate-900 hover:bg-slate-100"
                  : "border-white/[0.12] bg-white/[0.04] text-zinc-100 hover:bg-white/[0.1]"
              )}
            >
              <span>已有卡密？进入激活控制台</span>
              <ArrowUpRight className="size-3.5" />
            </Link>
          }
        />

        <StorefrontGuaranteeStrip />
      </main>

      <StorefrontFooter />
    </>
  );
}

export default function StorefrontPage() {
  return (
    <ShopShell>
      <StorefrontContent />
    </ShopShell>
  );
}
