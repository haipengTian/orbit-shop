"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import {
  Activity,
  CreditCard,
  Globe,
  RefreshCw,
  Search,
  TrendingDown,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import {
  StorefrontFooter,
  StorefrontHeader,
} from "@/components/shop/storefront-header";
import {
  SpotlightCard,
  TechBackdrop,
  TECH_INPUT_CLASS,
} from "@/components/shop/tech-primitives";
import { formatMoney } from "@/components/admin/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

interface GPTPriceRow {
  country_code: string;
  currency: string;
  currency_symbol: string;
  plan: string;
  amount: number;
  usd_amount?: number;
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
}

interface IntradayRow {
  rank: number;
  currency: string;
  name: string;
  symbol: string;
  current_units_per_usd: number;
  day_change_percent: number;
  max_drawdown_percent: number;
}

interface PricingFXBundle {
  configured: boolean;
  pricing?: {
    snapshot_date?: string;
    prices?: GPTPriceRow[];
  };
  card_bins?: {
    rates?: CardBinRateRow[];
  };
  intraday?: {
    day?: string;
    ranking?: IntradayRow[];
  };
}

const PLAN_TABS = [
  { key: "plus", label: "Plus" },
  { key: "go", label: "Go" },
  { key: "pro_5x", label: "Pro 5x" },
  { key: "pro_20x", label: "Pro 20x" },
  { key: "pro_50x", label: "Pro 50x" },
  { key: "all", label: "全部" },
];

export default function PublicPricingFXPage() {
  const [bundle, setBundle] = useState<PricingFXBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState<"gpt" | "bins" | "intraday">("gpt");
  const [planFilter, setPlanFilter] = useState("plus");
  const [search, setSearch] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<PricingFXBundle>("/api/v1/shop/pricing-fx");
      setBundle(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载实时行情失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const prices = useMemo(() => bundle?.pricing?.prices || [], [bundle]);
  const binRates = useMemo(() => bundle?.card_bins?.rates || [], [bundle]);
  const intraday = useMemo(() => bundle?.intraday?.ranking || [], [bundle]);

  const cheapestByPlan = useCallback(
    (planKey: string) =>
      prices
        .filter((r) => r.plan === planKey && (r.card_price?.usd_amount ?? r.usd_amount ?? 0) > 0)
        .sort(
          (a, b) =>
            (a.card_price?.usd_amount ?? a.usd_amount ?? 9999) -
            (b.card_price?.usd_amount ?? b.usd_amount ?? 9999)
        )[0],
    [prices]
  );

  const filteredPrices = useMemo(() => {
    const q = search.trim().toLowerCase();
    return prices
      .filter((r) => {
        if (planFilter !== "all" && r.plan !== planFilter) return false;
        if (!q) return true;
        return (
          r.country_code.toLowerCase().includes(q) ||
          r.currency.toLowerCase().includes(q) ||
          (r.card_price?.bin || "").toLowerCase().includes(q)
        );
      })
      .sort(
        (a, b) =>
          (a.card_price?.usd_amount ?? a.usd_amount ?? 9999) -
          (b.card_price?.usd_amount ?? b.usd_amount ?? 9999)
      );
  }, [prices, planFilter, search]);

  const filteredBins = useMemo(() => {
    const q = search.trim().toLowerCase();
    return binRates
      .filter((b) => {
        if (!q) return true;
        return (
          b.bin.toLowerCase().includes(q) ||
          b.currency.toLowerCase().includes(q) ||
          (b.product_codes || []).some((pc) => pc.toLowerCase().includes(q))
        );
      })
      .sort((a, b) => (a.markup_percent ?? 999) - (b.markup_percent ?? 999));
  }, [binRates, search]);

  return (
    <div className="obsidian-scope min-h-screen flex flex-col bg-[#050608] text-zinc-100 relative overflow-x-clip">
      <TechBackdrop />
      <StorefrontHeader />

      <main className="relative z-10 flex-1 max-w-6xl w-full mx-auto px-4 sm:px-6 pt-10 pb-16 space-y-8">
        {/* Header */}
        <section className="flex flex-wrap items-end justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.03] px-3 py-1 font-mono text-[11px] uppercase tracking-wider text-zinc-300">
              <TrendingDown className="size-3 text-emerald-400" />
              <span>GLOBAL GPT TAX-FREE PRICING &amp; BIN FX</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-white">
              全球低价区与卡 BIN 实时汇率看板
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400">
              实时追踪全球各国 ChatGPT 免税标价、最优卡段实测扣款美元价及当日币种汇率波动
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={loadData}
            disabled={loading}
            className="h-9 rounded-full px-4 text-xs border-white/[0.14] bg-white/[0.04] text-zinc-100 hover:bg-white/[0.1] cursor-pointer"
          >
            <RefreshCw className={`size-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
            刷新快照
          </Button>
        </section>

        {/* Top 4 Lowest Price Champions */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
          {[
            { key: "plus", label: "Plus 全球最低", accent: "emerald" as const },
            { key: "pro_5x", label: "Pro 5x 全球最低", accent: "blue" as const },
            { key: "pro_20x", label: "Pro 20x 全球最低", accent: "violet" as const },
            { key: "pro_50x", label: "Pro 50x 全球最低", accent: "amber" as const },
          ].map((item) => {
            const best = cheapestByPlan(item.key);
            const usd = best?.card_price?.usd_amount ?? best?.usd_amount;
            return (
              <SpotlightCard key={item.key} accent={item.accent} innerClassName="p-4 sm:p-5 space-y-1.5">
                <div className="font-mono text-[11px] text-zinc-400">{item.label}</div>
                <div className="font-mono text-2xl sm:text-[28px] font-semibold tracking-tight text-white tabular-nums">
                  {usd ? `$${formatMoney(usd)}` : "-"}
                </div>
                <div className="font-mono text-[11px] text-zinc-400">
                  {best
                    ? `${best.country_code} (${best.currency}) · BIN ${best.card_price?.bin || "USD"}`
                    : loading
                      ? "加载中..."
                      : "暂无数据"}
                </div>
              </SpotlightCard>
            );
          })}
        </section>

        {/* View Switcher & Filters */}
        <SpotlightCard accent="neutral" innerClassName="p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.08] pb-4">
            <div className="inline-flex items-center rounded-full border border-white/[0.1] bg-white/[0.03] p-1">
              {[
                { key: "gpt" as const, label: "全球免税价", icon: Globe },
                { key: "bins" as const, label: "卡 BIN 汇率", icon: CreditCard },
                { key: "intraday" as const, label: "今日跌幅榜", icon: Activity },
              ].map((t) => (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setView(t.key)}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-xs font-medium transition-all cursor-pointer",
                    view === t.key
                      ? "bg-white text-[#050608]"
                      : "text-zinc-400 hover:text-white"
                  )}
                >
                  <t.icon className="size-3.5" />
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {view === "gpt" && (
                <div className="inline-flex items-center gap-1 rounded-full border border-white/[0.08] bg-white/[0.02] p-1">
                  {PLAN_TABS.map((pt) => (
                    <button
                      key={pt.key}
                      type="button"
                      onClick={() => setPlanFilter(pt.key)}
                      className={cn(
                        "rounded-full px-2.5 py-1 text-[11px] font-mono transition-colors cursor-pointer",
                        planFilter === pt.key
                          ? "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30"
                          : "text-zinc-400 hover:text-zinc-100"
                      )}
                    >
                      {pt.label}
                    </button>
                  ))}
                </div>
              )}

              {view !== "intraday" && (
                <div className="relative w-52">
                  <Search className="pointer-events-none size-3.5 text-zinc-500 absolute left-3 top-3" />
                  <Input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="搜索国家 / 币种 / BIN..."
                    className={cn(TECH_INPUT_CLASS, "pl-9 h-9 text-xs")}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Data Table */}
          <div className="overflow-x-auto">
            {view === "gpt" && (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-zinc-400 font-mono text-[11px]">
                    <th className="py-2.5 pr-4">#</th>
                    <th className="py-2.5 pr-4">国家 / 币种</th>
                    <th className="py-2.5 pr-4">套餐</th>
                    <th className="py-2.5 pr-4">当地免税价</th>
                    <th className="py-2.5 pr-4">参考美元</th>
                    <th className="py-2.5 pr-4">最优 BIN 实付 (USD)</th>
                    <th className="py-2.5">最优 BIN / 实测汇率</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] font-mono">
                  {filteredPrices.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-zinc-500 font-sans">
                        {loading ? "正在加载全球价格快照..." : "暂无数据"}
                      </td>
                    </tr>
                  ) : (
                    filteredPrices.map((row, idx) => (
                      <tr key={`${row.country_code}-${row.plan}-${idx}`} className="hover:bg-white/[0.025]">
                        <td className="py-2.5 pr-4 text-zinc-500">#{idx + 1}</td>
                        <td className="py-2.5 pr-4 text-zinc-100 font-medium">
                          {row.country_code} · {row.currency}
                        </td>
                        <td className="py-2.5 pr-4 text-zinc-400">{row.plan}</td>
                        <td className="py-2.5 pr-4 text-zinc-200 tabular-nums">
                          {row.currency_symbol}
                          {row.amount}
                        </td>
                        <td className="py-2.5 pr-4 text-zinc-400 tabular-nums">
                          {row.usd_amount ? `$${formatMoney(row.usd_amount)}` : "-"}
                        </td>
                        <td className="py-2.5 pr-4 text-emerald-400 font-semibold tabular-nums">
                          {row.card_price?.usd_amount ? `$${formatMoney(row.card_price.usd_amount)}` : "-"}
                        </td>
                        <td className="py-2.5 text-zinc-400 tabular-nums">
                          {row.card_price
                            ? `${row.card_price.bin || "USD"} (1 USD = ${Number(row.card_price.units_per_usd).toFixed(4)})`
                            : "-"}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            )}

            {view === "bins" && (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-zinc-400 font-mono text-[11px]">
                    <th className="py-2.5 pr-4">BIN / 组织</th>
                    <th className="py-2.5 pr-4">产品码</th>
                    <th className="py-2.5 pr-4">币种</th>
                    <th className="py-2.5 pr-4">实测汇率</th>
                    <th className="py-2.5">换汇加价率</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] font-mono">
                  {filteredBins.map((b, i) => (
                    <tr key={`${b.bin}-${b.currency}-${i}`} className="hover:bg-white/[0.025]">
                      <td className="py-2.5 pr-4 text-zinc-100">{b.bin} · {b.network} ({b.issuer})</td>
                      <td className="py-2.5 pr-4 text-zinc-400">{b.product_codes?.join(", ") || "-"}</td>
                      <td className="py-2.5 pr-4 text-zinc-200">{b.currency}</td>
                      <td className="py-2.5 pr-4 text-zinc-300 tabular-nums">{Number(b.units_per_usd).toFixed(4)}</td>
                      <td className="py-2.5 tabular-nums">
                        {b.markup_percent !== undefined ? (
                          <span className={b.markup_percent <= 0.5 ? "text-emerald-400 font-semibold" : "text-amber-300"}>
                            {b.markup_percent > 0 ? "+" : ""}
                            {b.markup_percent.toFixed(2)}%
                          </span>
                        ) : (
                          "-"
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}

            {view === "intraday" && (
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-white/[0.08] text-zinc-400 font-mono text-[11px]">
                    <th className="py-2.5 pr-4">#</th>
                    <th className="py-2.5 pr-4">币种</th>
                    <th className="py-2.5 pr-4">当前汇率 (1 USD)</th>
                    <th className="py-2.5 pr-4">今日涨跌幅</th>
                    <th className="py-2.5">最大回撤</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/[0.05] font-mono">
                  {intraday.map((r) => (
                    <tr key={r.currency} className="hover:bg-white/[0.025]">
                      <td className="py-2.5 pr-4 text-zinc-500">#{r.rank}</td>
                      <td className="py-2.5 pr-4 text-zinc-100">
                        {r.currency} <span className="text-zinc-500 font-sans ml-1">{r.name}</span>
                      </td>
                      <td className="py-2.5 pr-4 text-zinc-300 tabular-nums">{Number(r.current_units_per_usd).toFixed(4)}</td>
                      <td className={cn("py-2.5 pr-4 tabular-nums font-semibold", r.day_change_percent < 0 ? "text-emerald-400" : "text-rose-400")}>
                        {r.day_change_percent > 0 ? "+" : ""}
                        {r.day_change_percent.toFixed(2)}%
                      </td>
                      <td className="py-2.5 text-zinc-400 tabular-nums">{r.max_drawdown_percent.toFixed(2)}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </SpotlightCard>
      </main>

      <StorefrontFooter />
    </div>
  );
}
