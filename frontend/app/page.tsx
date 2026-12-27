"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { ArrowRight, ArrowUpRight, Search, Terminal } from "lucide-react";
import { toast } from "sonner";
import { apiRequest, Product } from "@/lib/api";
import {
  StorefrontFooter,
  StorefrontHeader,
} from "@/components/shop/storefront-header";
import { ProductCardArt } from "@/components/shop/product-card-art";
import { SpotlightCard, TechBackdrop } from "@/components/shop/tech-primitives";
import { formatMoney } from "@/components/admin/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

const STEPS = [
  {
    no: "01",
    tag: "CHECKOUT",
    title: "选定档位免注册下单",
    desc: "无需注册账号，填写邮箱与查单密码，扫码即可完成付款。",
  },
  {
    no: "02",
    tag: "AUTO-ISSUE",
    title: "自动核账即时出卡密",
    desc: "系统校验到账瞬间发放高熵 CDK，支持订单页随时找回。",
  },
  {
    no: "03",
    tag: "ACTIVATE",
    title: "控制台自助直充账号",
    desc: "在激活台粘贴卡密与 Session JSON，自动配卡完成订阅。",
  },
];

export default function StorefrontPage() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [category, setCategory] = useState("全部商品");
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

  const categories = useMemo(() => {
    const set = new Set<string>(["全部商品"]);
    products.forEach((p) => {
      if (p.category) set.add(p.category);
    });
    return Array.from(set);
  }, [products]);

  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      if (category !== "全部商品" && p.category !== category) return false;
      if (search.trim()) {
        const kw = search.trim().toLowerCase();
        return (
          p.title.toLowerCase().includes(kw) ||
          p.subtitle.toLowerCase().includes(kw) ||
          p.plan_type.toLowerCase().includes(kw) ||
          (p.plan_badge || "").toLowerCase().includes(kw)
        );
      }
      return true;
    });
  }, [products, category, search]);

  return (
    <div className="dark obsidian-scope relative min-h-screen flex flex-col bg-[#050608] text-zinc-100 selection:bg-sky-400/25">
      <TechBackdrop />
      <StorefrontHeader search={search} onSearchChange={setSearch} showSearch />

      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-10 pb-16">
        {/* Linear / Vercel Precision Compact Header */}
        <section className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between pb-6 border-b border-white/[0.08]">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-emerald-400/25 bg-emerald-400/[0.07] px-2.5 py-0.5 font-mono text-[10px] uppercase tracking-[0.14em] text-emerald-300">
              <span className="relative flex size-1.5">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex rounded-full size-1.5 bg-emerald-400" />
              </span>
              <span>AUTOMATED ISSUING ENGINE · ONLINE</span>
            </div>

            <h1 className="text-2xl sm:text-[32px] font-semibold tracking-tight leading-tight bg-gradient-to-b from-white via-white to-zinc-400 bg-clip-text text-transparent">
              瓜皮发卡 · AI 订阅直充终端
            </h1>
            <p className="text-[13px] text-zinc-400 max-w-xl leading-relaxed">
              自助购买高熵 CDK 卡密或静态住宅家宽 IP，免注册即时自动交付，独立虚拟银行卡极速直充本人账号。
            </p>
          </div>

          {/* Precision Telemetry Strip */}
          <div className="grid grid-cols-3 divide-x divide-white/[0.08] rounded-2xl border border-white/[0.08] bg-white/[0.025] backdrop-blur-md shrink-0">
            <div className="px-4 py-2.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">DELIVERY</div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-white">&lt; 3s 即时</div>
            </div>
            <div className="px-4 py-2.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">CHANNEL</div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-white">独立虚拟卡</div>
            </div>
            <div className="px-4 py-2.5">
              <div className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">FAILSAFE</div>
              <div className="mt-0.5 font-mono text-xs font-semibold text-emerald-300">失败解锁</div>
            </div>
          </div>
        </section>

        {/* Glass Segment Filter Strip */}
        <section className="mt-5 mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.025] p-1 w-fit">
            {categories.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={cn(
                    "relative h-7 px-3.5 rounded-full text-xs font-medium transition-colors cursor-pointer",
                    active ? "text-[#050608]" : "text-zinc-400 hover:text-zinc-100"
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="store-cat-pill"
                      transition={{ type: "spring", stiffness: 420, damping: 32 }}
                      className="absolute inset-0 rounded-full bg-white shadow-[0_0_20px_rgba(255,255,255,0.25)]"
                    />
                  )}
                  <span className="relative z-10">{cat}</span>
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3">
            <div className="relative flex-1 sm:hidden">
              <Search className="pointer-events-none size-3.5 text-zinc-500 absolute left-3 top-2.5" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索套餐..."
                className="h-8 pl-8 text-xs rounded-full bg-white/[0.04] border-white/[0.08] text-zinc-100 placeholder:text-zinc-500 shadow-none"
              />
            </div>
            <span className="font-mono text-[11px] uppercase tracking-wider text-zinc-500 tabular-nums shrink-0">
              {loading
                ? "SYNCING..."
                : `${String(filteredProducts.length).padStart(2, "0")} SKUS AVAILABLE`}
            </span>
          </div>
        </section>

        {/* 4-Column Interactive Spotlight Product Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="rounded-[20px] bg-white/[0.03] border border-white/[0.08] p-3 space-y-4 animate-pulse"
              >
                <div className="aspect-[1.65/1] rounded-[14px] bg-white/[0.05]" />
                <div className="px-1.5 space-y-2.5 pb-2">
                  <div className="h-4 w-3/4 rounded bg-white/[0.07]" />
                  <div className="h-3 w-full rounded bg-white/[0.04]" />
                  <div className="pt-3 flex items-center justify-between">
                    <div className="h-5 w-20 rounded bg-white/[0.07]" />
                    <div className="h-8 w-16 rounded-full bg-white/[0.07]" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <SpotlightCard className="w-full" innerClassName="py-16 px-6 text-center">
            <div className="text-sm font-medium text-white">暂未找到匹配的套餐</div>
            <p className="text-xs text-zinc-400 mt-1">
              请尝试更换搜索关键词或切换商品分类。
            </p>
          </SpotlightCard>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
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
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{
                    duration: 0.3,
                    delay: Math.min(idx * 0.05, 0.25),
                    ease: [0.22, 1, 0.36, 1],
                  }}
                >
                  <SpotlightCard
                    accent={p.accent_color || "emerald"}
                    onClick={() => router.push(`/products/${encodeURIComponent(p.slug)}`)}
                    className="h-full cursor-pointer hover:-translate-y-1 transition-transform duration-200"
                    innerClassName="p-3"
                  >
                    {/* 3D Tilt Holographic Card Visual */}
                    <ProductCardArt
                      serviceCode={p.service_code}
                      planBadge={p.plan_badge}
                      planType={p.plan_type}
                      accentColor={p.accent_color}
                      badgeText={p.badge_text}
                      size="md"
                    />

                    {/* Product Details */}
                    <div className="px-1.5 pt-3.5 pb-1 flex-1 flex flex-col justify-between gap-4">
                      <div className="space-y-1.5">
                        <h2 className="text-[15px] font-semibold tracking-tight text-white leading-snug">
                          {p.title}
                        </h2>
                        <p className="text-xs text-zinc-400 leading-relaxed line-clamp-2 min-h-[2.25rem]">
                          {p.subtitle || "正规虚拟卡渠道充值，付款自动发放专属 CDK 卡密"}
                        </p>

                        <div className="pt-1 flex items-center justify-between gap-2 text-[11px] text-zinc-400 tabular-nums font-mono">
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
                            <span className="rounded border border-white/[0.1] bg-white/[0.05] px-1.5 py-0.5 text-[10px] text-zinc-300">
                              -¥{saveAmount}
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Hairline Price + Luminous White Action Button */}
                      <div className="pt-3 border-t border-white/[0.07] flex items-center justify-between gap-2">
                        <div className="flex items-baseline gap-1.5 min-w-0">
                          <span className="text-[20px] font-semibold tracking-tight tabular-nums text-white">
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
                          className="h-8 px-3.5 rounded-full text-xs font-medium shrink-0 cursor-pointer bg-white text-[#050608] hover:bg-zinc-200 shadow-[0_0_20px_rgba(255,255,255,0.14)] active:scale-[0.97] transition-all"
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

        {/* Automated 3-Step Pipeline Card */}
        <section className="mt-8">
          <SpotlightCard accent="blue" innerClassName="p-5 sm:p-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between pb-4 border-b border-white/[0.07]">
              <div className="space-y-1">
                <div className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-sky-300/90">
                  <Terminal className="size-3" />
                  <span>AUTOMATED PIPELINE</span>
                </div>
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
                  <div className="flex items-center justify-between font-mono text-[10px]">
                    <span className="text-sky-300">{step.no}</span>
                    <span className="text-zinc-600 tracking-wider">{step.tag}</span>
                  </div>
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
    </div>
  );
}
