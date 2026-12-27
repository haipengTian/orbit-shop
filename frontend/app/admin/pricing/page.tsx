"use client";

import { useEffect, useState, useCallback, useMemo } from "react";
import Link from "next/link";
import {
  TrendingDown,
  RefreshCw,
  Search,
  ExternalLink,
  Copy,
  Globe,
  CreditCard,
  Activity,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DataTableFrame } from "@/components/credit/data-table-frame";
import {
  AdminEmptyState,
  AdminPageHeader,
  CREDIT_TABS_LIST,
  CREDIT_TAB_TRIGGER,
  formatMoney,
} from "@/components/admin/ui-kit";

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

interface IntradayRow {
  rank: number;
  currency: string;
  name: string;
  symbol: string;
  current_units_per_usd: number;
  day_change_percent: number;
  max_drawdown_percent: number;
  last_at: string;
}

interface PricingFXBundle {
  configured: boolean;
  active_env: string;
  pricing?: {
    snapshot_date?: string;
    fetched_at?: string;
    stale?: boolean;
    prices?: GPTPriceRow[];
  };
  card_bins?: {
    bin_count?: number;
    rates?: CardBinRateRow[];
  };
  intraday?: {
    day?: string;
    last_at?: string;
    ranking?: IntradayRow[];
  };
}

export default function AdminPricingPage() {
  const [bundle, setBundle] = useState<PricingFXBundle | null>(null);
  const [loading, setLoading] = useState(true);
  const [planFilter, setPlanFilter] = useState("plus");
  const [search, setSearch] = useState("");
  const [binSearch, setBinSearch] = useState("");

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<PricingFXBundle>("/api/v1/shop/pricing-fx");
      setBundle(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载全球行情失败");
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
    (planKey: string) => {
      return prices
        .filter((r) => r.plan === planKey && (r.card_price?.usd_amount ?? r.usd_amount ?? 0) > 0)
        .sort(
          (a, b) =>
            (a.card_price?.usd_amount ?? a.usd_amount ?? 9999) -
            (b.card_price?.usd_amount ?? b.usd_amount ?? 9999)
        )[0];
    },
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

  const filteredBinRates = useMemo(() => {
    const q = binSearch.trim().toLowerCase();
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
  }, [binRates, binSearch]);

  const shareUrl =
    typeof window !== "undefined" ? `${window.location.origin}/pricing` : "/pricing";

  return (
    <div className="space-y-6 pb-10">
      <AdminPageHeader
        title="全球低价区与卡 BIN 实时汇率"
        description="按账户可用卡段真实外币扣款反推各国 GPT 免税实付美元价、卡 BIN 换汇加价率及当日货币跌幅排行（服务端缓存 10 分钟）"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => {
                navigator.clipboard.writeText(shareUrl);
                toast.success("已复制公开行情页链接");
              }}
            >
              <Copy className="size-3.5 mr-1.5" />
              复制公开链接
            </Button>
            <Button variant="outline" size="sm" className="h-8 text-xs" asChild>
              <Link href="/pricing" target="_blank" rel="noopener noreferrer">
                打开公开页
                <ExternalLink className="size-3 ml-1.5" />
              </Link>
            </Button>
            <Button size="sm" className="h-8 text-xs" onClick={loadData} disabled={loading}>
              <RefreshCw className={`size-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              刷新行情
            </Button>
          </div>
        }
      />

      {/* Champion Lowest Cost Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        {[
          { key: "plus", label: "ChatGPT Plus 全球最低" },
          { key: "pro_5x", label: "Pro 5x 全球最低" },
          { key: "pro_20x", label: "Pro 20x 全球最低" },
          { key: "pro_50x", label: "Pro 50x 全球最低" },
        ].map((item) => {
          const best = cheapestByPlan(item.key);
          const usd = best?.card_price?.usd_amount ?? best?.usd_amount;
          return (
            <div
              key={item.key}
              className="rounded-xl border border-border/70 bg-card p-4 space-y-1"
            >
              <div className="text-[11px] text-muted-foreground">{item.label}</div>
              <div className="font-mono text-2xl font-semibold text-emerald-600 dark:text-emerald-400 tabular-nums">
                {usd ? `$${formatMoney(usd)}` : "-"}
              </div>
              <div className="text-[11px] text-muted-foreground font-mono">
                {best
                  ? `${best.country_code} (${best.currency}) · BIN ${best.card_price?.bin || "USD"}`
                  : loading
                    ? "加载中..."
                    : "暂无样本"}
              </div>
            </div>
          );
        })}
      </div>

      <Tabs defaultValue="gpt" className="space-y-4">
        <TabsList className={CREDIT_TABS_LIST}>
          <TabsTrigger value="gpt" className={CREDIT_TAB_TRIGGER}>
            <Globe className="size-3.5 mr-1.5" />
            全球 GPT 免税价 ({filteredPrices.length})
          </TabsTrigger>
          <TabsTrigger value="bins" className={CREDIT_TAB_TRIGGER}>
            <CreditCard className="size-3.5 mr-1.5" />
            卡 BIN 实测汇率 ({filteredBinRates.length})
          </TabsTrigger>
          <TabsTrigger value="intraday" className={CREDIT_TAB_TRIGGER}>
            <Activity className="size-3.5 mr-1.5" />
            今日货币跌幅榜 ({intraday.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="gpt" className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2">
              <Select value={planFilter} onValueChange={setPlanFilter}>
                <SelectTrigger className="h-8! w-40 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="plus">ChatGPT Plus</SelectItem>
                  <SelectItem value="go">ChatGPT Go</SelectItem>
                  <SelectItem value="pro_5x">Pro 5x</SelectItem>
                  <SelectItem value="pro_20x">Pro 20x</SelectItem>
                  <SelectItem value="pro_50x">Pro 50x</SelectItem>
                  <SelectItem value="all">全部套餐</SelectItem>
                </SelectContent>
              </Select>
              <div className="relative w-56">
                <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="搜索国家 / 币种 / BIN..."
                  className="h-8 pl-8 text-xs"
                />
              </div>
            </div>
            {bundle?.pricing?.snapshot_date && (
              <span className="text-[11px] text-muted-foreground font-mono">
                快照日期：{bundle.pricing.snapshot_date}
              </span>
            )}
          </div>

          <DataTableFrame>
            <TableHeader className="bg-muted/30">
              <TableRow className="border-b border-dashed hover:bg-transparent">
                <TableHead className="px-4 text-xs w-14">排名</TableHead>
                <TableHead className="px-4 text-xs">国家 / 币种</TableHead>
                <TableHead className="px-4 text-xs">套餐</TableHead>
                <TableHead className="px-4 text-xs">当地免税价</TableHead>
                <TableHead className="px-4 text-xs">参考美元</TableHead>
                <TableHead className="px-4 text-xs">最优 BIN 实付 (USD)</TableHead>
                <TableHead className="px-4 text-xs">最优 BIN / 实测汇率</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredPrices.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7}>
                    <AdminEmptyState
                      icon={TrendingDown}
                      title="暂无匹配的全球价格数据"
                      description="请确认已在 ZovoCard 中台启用并配置有效 API Key。"
                    />
                  </TableCell>
                </TableRow>
              ) : (
                filteredPrices.map((row, idx) => (
                  <TableRow key={`${row.country_code}-${row.plan}-${idx}`} className="border-dashed hover:bg-muted/40">
                    <TableCell className="px-4 py-2 font-mono text-xs text-muted-foreground">
                      #{idx + 1}
                    </TableCell>
                    <TableCell className="px-4 py-2 font-mono text-xs font-medium">
                      {row.country_code} · {row.currency}
                    </TableCell>
                    <TableCell className="px-4 py-2 font-mono text-xs">
                      <Badge variant="outline" className="text-[11px] font-mono font-normal">
                        {row.plan}
                      </Badge>
                    </TableCell>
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
                    <TableCell className="px-4 py-2 font-mono text-xs text-muted-foreground tabular-nums">
                      {row.card_price
                        ? `${row.card_price.bin || "USD"} (1 USD = ${Number(row.card_price.units_per_usd).toFixed(4)})`
                        : "-"}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </DataTableFrame>
        </TabsContent>

        <TabsContent value="bins" className="space-y-4">
          <div className="relative w-64">
            <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
            <Input
              value={binSearch}
              onChange={(e) => setBinSearch(e.target.value)}
              placeholder="搜索 BIN / 币种 / 产品码..."
              className="h-8 pl-8 text-xs"
            />
          </div>

          <DataTableFrame>
            <TableHeader className="bg-muted/30">
              <TableRow className="border-b border-dashed hover:bg-transparent">
                <TableHead className="px-4 text-xs">BIN / 卡组织 / 渠道</TableHead>
                <TableHead className="px-4 text-xs">对应卡产品码</TableHead>
                <TableHead className="px-4 text-xs">消费币种</TableHead>
                <TableHead className="px-4 text-xs">实测汇率 (1 USD)</TableHead>
                <TableHead className="px-4 text-xs">参考汇率</TableHead>
                <TableHead className="px-4 text-xs">换汇加价率</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredBinRates.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6}>
                    <AdminEmptyState icon={CreditCard} title="暂无卡 BIN 汇率样本" />
                  </TableCell>
                </TableRow>
              ) : (
                filteredBinRates.map((b, i) => (
                  <TableRow key={`${b.bin}-${b.currency}-${i}`} className="border-dashed hover:bg-muted/40">
                    <TableCell className="px-4 py-2 font-mono text-xs font-medium">
                      {b.bin} · {b.network} ({b.issuer})
                    </TableCell>
                    <TableCell className="px-4 py-2 font-mono text-xs">
                      {b.product_codes?.join(", ") || "-"}
                    </TableCell>
                    <TableCell className="px-4 py-2 font-mono text-xs">{b.currency}</TableCell>
                    <TableCell className="px-4 py-2 font-mono text-xs tabular-nums">
                      {Number(b.units_per_usd).toFixed(4)}
                    </TableCell>
                    <TableCell className="px-4 py-2 font-mono text-xs text-muted-foreground tabular-nums">
                      {b.reference_units_per_usd ? Number(b.reference_units_per_usd).toFixed(4) : "-"}
                    </TableCell>
                    <TableCell className="px-4 py-2 font-mono text-xs tabular-nums">
                      {b.markup_percent !== undefined ? (
                        <span
                          className={
                            b.markup_percent <= 0.5
                              ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                              : b.markup_percent <= 2
                                ? "text-amber-600 dark:text-amber-400"
                                : "text-rose-600 dark:text-rose-400"
                          }
                        >
                          {b.markup_percent > 0 ? "+" : ""}
                          {b.markup_percent.toFixed(2)}%
                        </span>
                      ) : (
                        "-"
                      )}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </DataTableFrame>
        </TabsContent>

        <TabsContent value="intraday" className="space-y-4">
          <DataTableFrame>
            <TableHeader className="bg-muted/30">
              <TableRow className="border-b border-dashed hover:bg-transparent">
                <TableHead className="px-4 text-xs w-14">排行</TableHead>
                <TableHead className="px-4 text-xs">币种</TableHead>
                <TableHead className="px-4 text-xs">当前汇率 (1 USD)</TableHead>
                <TableHead className="px-4 text-xs">今日涨跌幅</TableHead>
                <TableHead className="px-4 text-xs">今日最大回撤</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {intraday.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5}>
                    <AdminEmptyState icon={Activity} title="暂无日内货币行情" />
                  </TableCell>
                </TableRow>
              ) : (
                intraday.map((r) => (
                  <TableRow key={r.currency} className="border-dashed hover:bg-muted/40">
                    <TableCell className="px-4 py-2 font-mono text-xs text-muted-foreground">
                      #{r.rank}
                    </TableCell>
                    <TableCell className="px-4 py-2 text-xs">
                      <span className="font-mono font-semibold">{r.currency}</span>
                      <span className="text-muted-foreground ml-2">
                        {r.name} ({r.symbol})
                      </span>
                    </TableCell>
                    <TableCell className="px-4 py-2 font-mono text-xs tabular-nums">
                      {Number(r.current_units_per_usd).toFixed(4)}
                    </TableCell>
                    <TableCell className="px-4 py-2 font-mono text-xs tabular-nums">
                      <span
                        className={
                          r.day_change_percent < 0
                            ? "text-emerald-600 dark:text-emerald-400 font-semibold"
                            : "text-rose-600 dark:text-rose-400"
                        }
                      >
                        {r.day_change_percent > 0 ? "+" : ""}
                        {r.day_change_percent.toFixed(2)}%
                      </span>
                    </TableCell>
                    <TableCell className="px-4 py-2 font-mono text-xs text-muted-foreground tabular-nums">
                      {r.max_drawdown_percent.toFixed(2)}%
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </DataTableFrame>
        </TabsContent>
      </Tabs>
    </div>
  );
}
