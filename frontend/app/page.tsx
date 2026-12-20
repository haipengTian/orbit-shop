"use client";

import { useEffect, useState, useMemo, useCallback } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { ArrowUpRight, Receipt, Search } from "lucide-react";
import { toast } from "sonner";
import { apiRequest, Product } from "@/lib/api";
import {
  StorefrontFooter,
  StorefrontGuaranteeStrip,
  StorefrontHeader,
} from "@/components/shop/storefront-header";
import { ProductCardArt } from "@/components/shop/product-card-art";
import { formatMoney } from "@/components/admin/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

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
    <div className="min-h-screen flex flex-col bg-[#f5f5f7] dark:bg-[#09090b] text-foreground">
      <StorefrontHeader search={search} onSearchChange={setSearch} showSearch />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-11 pb-16">
        {/* Minimal Editorial Store Header */}
        <section className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between pb-7 border-b border-black/[0.06] dark:border-white/[0.08]">
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-foreground">
              瓜皮发卡商店
            </h1>
            <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
              自助购买 AI 订阅卡密，免注册即时发卡，前往激活控制台提交 Session 即可自动充值。
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              asChild
              className="h-9 rounded-full px-4 text-xs font-medium bg-[#111113] text-white hover:bg-[#27272a] dark:bg-white dark:text-[#111113] dark:hover:bg-zinc-200 shadow-none gap-1.5"
            >
              <Link href="/redeem">
                <span>CDK 激活控制台</span>
                <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="h-9 rounded-full px-4 text-xs font-medium bg-white dark:bg-white/[0.04] border-black/[0.1] dark:border-white/[0.12] hover:bg-black/[0.03] dark:hover:bg-white/[0.08] shadow-none gap-1.5"
            >
              <Link href="/orders">
                <Receipt className="size-3.5" />
                <span>订单查询</span>
              </Link>
            </Button>
          </div>
        </section>

        {/* Quiet Filter Row */}
        <section className="mt-6 mb-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1.5">
            {categories.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategory(cat)}
                  className={cn(
                    "relative h-8 px-3.5 rounded-full text-xs font-medium transition-colors cursor-pointer",
                    active
                      ? "bg-[#111113] text-white dark:bg-white dark:text-[#111113]"
                      : "text-muted-foreground hover:text-foreground hover:bg-black/[0.05] dark:hover:bg-white/[0.07]"
                  )}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-3">
            <div className="relative flex-1 sm:hidden">
              <Search className="pointer-events-none size-3.5 text-muted-foreground absolute left-3 top-2.5" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="搜索商品..."
                className="h-8 pl-8 text-xs rounded-full bg-white dark:bg-white/[0.06] border-black/[0.08] dark:border-white/[0.1] shadow-none"
              />
            </div>
            <span className="text-xs text-muted-foreground tabular-nums shrink-0">
              {loading ? "加载中..." : `共 ${filteredProducts.length} 款商品`}
            </span>
          </div>
        </section>

        {/* Product Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
            {[1, 2, 3, 4].map((i) => (
              <div
                key={i}
                className="rounded-[20px] bg-white dark:bg-[#131316] border border-black/[0.06] dark:border-white/[0.08] p-3 space-y-4 animate-pulse"
              >
                <div className="aspect-[1.65/1] rounded-[16px] bg-black/[0.06] dark:bg-white/[0.06]" />
                <div className="px-1.5 space-y-2.5 pb-2">
                  <div className="h-4 w-3/4 rounded bg-black/[0.06] dark:bg-white/[0.06]" />
                  <div className="h-3 w-full rounded bg-black/[0.04] dark:bg-white/[0.04]" />
                  <div className="pt-3 flex items-center justify-between">
                    <div className="h-5 w-20 rounded bg-black/[0.06] dark:bg-white/[0.06]" />
                    <div className="h-8 w-16 rounded-full bg-black/[0.06] dark:bg-white/[0.06]" />
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          <div className="rounded-[20px] bg-white dark:bg-[#131316] border border-black/[0.06] dark:border-white/[0.08] py-16 px-6 text-center space-y-2">
            <div className="text-sm font-medium text-foreground">暂未找到匹配的商品</div>
            <p className="text-xs text-muted-foreground">
              请尝试更换搜索关键词或切换商品分类。
            </p>
          </div>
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

              return (
                <motion.article
                  key={p.id}
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.28, delay: Math.min(idx * 0.04, 0.24), ease: [0.22, 1, 0.36, 1] }}
                  onClick={() => router.push(`/products/${encodeURIComponent(p.slug)}`)}
                  className={cn(
                    "group flex flex-col rounded-[20px] bg-white dark:bg-[#131316] border border-black/[0.06] dark:border-white/[0.08] p-3 cursor-pointer",
                    "shadow-[0_1px_2px_rgba(0,0,0,0.03)] transition-all duration-200",
                    "hover:-translate-y-0.5 hover:border-black/[0.13] dark:hover:border-white/[0.16] hover:shadow-[0_14px_34px_-18px_rgba(0,0,0,0.16)]"
                  )}
                >
                  {/* Physical Card Visual */}
                  <ProductCardArt
                    serviceCode={p.service_code}
                    planBadge={p.plan_badge}
                    planType={p.plan_type}
                    paymentRegion={p.payment_region}
                    accentColor={p.accent_color}
                    badgeText={p.badge_text}
                    size="md"
                  />

                  {/* Product Details */}
                  <div className="px-1.5 pt-3.5 pb-1 flex-1 flex flex-col justify-between gap-4">
                    <div className="space-y-1.5">
                      <h2 className="text-[15px] font-semibold tracking-tight text-foreground leading-snug">
                        {p.title}
                      </h2>
                      <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2 min-h-[2.25rem]">
                        {p.subtitle || "正规虚拟卡渠道充值，付款自动发放专属 CDK 卡密"}
                      </p>
                      <div className="pt-1 flex items-center gap-2 text-[11px] text-muted-foreground tabular-nums">
                        <span className="inline-flex items-center gap-1.5">
                          <span
                            className={cn(
                              "size-1.5 rounded-full",
                              outOfStock ? "bg-zinc-400" : "bg-emerald-500"
                            )}
                          />
                          {stockLabel}
                        </span>
                        <span className="text-black/15 dark:text-white/15">·</span>
                        <span>已售 {p.sold_count}</span>
                      </div>
                    </div>

                    {/* Hairline Price + Action Footer */}
                    <div className="pt-3 border-t border-black/[0.05] dark:border-white/[0.07] flex items-center justify-between gap-2">
                      <div className="flex items-baseline gap-1.5 min-w-0">
                        <span className="text-[19px] font-semibold tracking-tight tabular-nums text-foreground">
                          ¥{formatMoney(p.price_cny)}
                        </span>
                        {p.original_price_cny && (
                          <span className="text-[11px] text-muted-foreground line-through tabular-nums truncate">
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
                        className="h-8 px-3.5 rounded-full text-xs font-medium shadow-none shrink-0 cursor-pointer bg-[#111113] text-white hover:bg-[#27272a] dark:bg-white dark:text-[#111113] dark:hover:bg-zinc-200"
                      >
                        {outOfStock ? "缺货" : "购买"}
                      </Button>
                    </div>
                  </div>
                </motion.article>
              );
            })}
          </div>
        )}

        <StorefrontGuaranteeStrip />
      </main>

      <StorefrontFooter />
    </div>
  );
}
