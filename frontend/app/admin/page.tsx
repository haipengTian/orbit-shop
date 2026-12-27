"use client";

import { useEffect, useState, useCallback } from "react";
import Link from "next/link";
import { motion } from "motion/react";
import {
  RefreshCw,
  CreditCard,
  KeyRound,
  ShoppingBag,
  Zap,
  ArrowUpRight,
  Info,
  AlertCircle,
  ArrowLeftRight,
  Settings,
} from "lucide-react";
import { Area, AreaChart, CartesianGrid, XAxis } from "recharts";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { CountingNumber } from "@/components/animate-ui/primitives/texts/counting-number";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusBadge, formatMoney } from "@/components/admin/ui-kit";

interface OrbitBalance {
  available_balance: string;
  frozen_balance: string;
  total_balance: string;
  pending_deposit_amount: string;
  estimated_card_balance: string;
  updated_at: string;
}

interface ZovoBalance {
  balance: number;
  spendable_balance: number;
  account_reserve_amount: number;
  currency: string;
}

interface DashboardData {
  orbit_configured: boolean;
  orbit_balance: OrbitBalance | null;
  orbit_error: string;
  zovo_configured?: boolean;
  zovo_env?: string;
  zovo_balance?: ZovoBalance | null;
  zovo_error?: string;
  metrics: {
    total_orders: number;
    delivered_orders: number;
    total_revenue_cny: string;
    total_cost_cny?: string;
    total_profit_cny?: string;
    available_cdks: number;
    used_cdks: number;
    active_pool_cards: number;
    total_redemptions: number;
    succeeded_redeems: number;
  };
  trend: { date: string; orders: number; redemptions: number; revenue: number }[];
}

const chartConfig = {
  revenue: {
    label: "收款额 (¥)",
    color: "hsl(239, 84%, 67%)",
  },
  redemptions: {
    label: "兑换次数",
    color: "#10b981",
  },
} satisfies ChartConfig;

function InfoTip({ text }: { text: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button
          type="button"
          aria-label="查看说明"
          className="text-muted-foreground hover:text-foreground transition-colors inline-flex items-center"
        >
          <Info className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent side="top" className="max-w-xs text-xs">
        {text}
      </TooltipContent>
    </Tooltip>
  );
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<DashboardData>("/api/v1/admin/dashboard");
      setData(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载总览数据失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const bal = data?.orbit_balance;
  const availableNum = parseFloat(bal?.available_balance || "0") || 0;
  const frozenNum = parseFloat(bal?.frozen_balance || "0") || 0;
  const totalNum = parseFloat(bal?.total_balance || "0") || 0;
  const estCardNum = parseFloat(bal?.estimated_card_balance || "0") || 0;
  const orbitLowBalance = Boolean(!loading && data?.orbit_configured && !data?.orbit_error && bal && availableNum < 20);
  const zovoLowBalance = Boolean(
    !loading &&
      data?.zovo_configured &&
      !data?.zovo_error &&
      data?.zovo_balance &&
      data.zovo_balance.spendable_balance < 20
  );

  return (
    <div className="space-y-10 pb-8">
      {/* Section 1: Credit-style DataPanel (2/3 Chart + 1/3 Divided Orbitcard Balances) */}
      <section className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-border/60">
          <div className="flex items-center gap-3">
            <h1 className="text-base font-semibold tracking-tight">今天 · 资金与趋势</h1>
            {data?.orbit_configured && !data?.orbit_error ? (
              <StatusBadge status="active" label="Orbitcard 已连接" />
            ) : data?.orbit_configured ? (
              <StatusBadge status="failed" label="Orbitcard 连接受限" />
            ) : (
              <StatusBadge status="waiting_confirmation" label="待配置 Orbitcard" />
            )}
            {data?.zovo_configured && !data?.zovo_error ? (
              <StatusBadge
                status="active"
                label={`ZovoCard · ${data.zovo_env === "production" ? "生产" : "沙盒"}`}
              />
            ) : (
              <Link href="/admin/zovocard" className="text-xs text-muted-foreground hover:text-foreground underline underline-offset-4">
                配置 ZovoCard
              </Link>
            )}
          </div>
          <div className="flex items-center gap-2">
            {bal?.updated_at && (
              <span className="text-xs text-muted-foreground hidden sm:inline">
                同步于 {bal.updated_at}
              </span>
            )}
            <Button variant="ghost" size="sm" className="h-8 text-xs" onClick={loadData} disabled={loading}>
              <RefreshCw className={`size-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              刷新
            </Button>
          </div>
        </div>

        {!loading && (!data?.orbit_configured || (data?.orbit_error && !bal)) && (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-dashed border-amber-500/40 bg-amber-500/[0.04] px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
            <div className="flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0 text-amber-500" />
              <span>
                {!data?.orbit_configured ? (
                  <>
                    尚未配置服务端环境变量 <code className="font-mono font-semibold">ORBITCARD_API_KEY</code> 与{" "}
                    <code className="font-mono font-semibold">ORBITCARD_API_SECRET</code>，当前展示 0.00 占位余额。
                  </>
                ) : (
                  <>Orbitcard 实时余额拉取异常：{data.orbit_error}</>
                )}
              </span>
            </div>
            <Link
              href="/admin/settings"
              className="shrink-0 font-medium underline underline-offset-4 hover:opacity-80"
            >
              前往设置
            </Link>
          </div>
        )}

        {(orbitLowBalance || zovoLowBalance) && (
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-amber-500/35 bg-amber-500/[0.06] px-4 py-2.5 text-xs text-amber-800 dark:text-amber-300">
            <div className="flex items-center gap-2">
              <AlertCircle className="size-4 shrink-0 text-amber-500" />
              <span>
                上游余额偏低预警：
                {orbitLowBalance && (
                  <>
                    {" "}
                    Orbitcard 可用余额仅 <strong className="font-mono">${formatMoney(availableNum)}</strong>
                  </>
                )}
                {orbitLowBalance && zovoLowBalance ? "；" : ""}
                {zovoLowBalance && (
                  <>
                    {" "}
                    ZovoCard 可消费余额仅{" "}
                    <strong className="font-mono">
                      ${formatMoney(data?.zovo_balance?.spendable_balance)}
                    </strong>
                  </>
                )}
                ，低于 $20 可能导致自动开卡或自动补差失败，请及时充值。
              </span>
            </div>
            <div className="flex items-center gap-3 shrink-0">
              {orbitLowBalance && (
                <Link href="/admin/cards" className="font-medium underline underline-offset-4 hover:opacity-80">
                  Orbitcard 卡池
                </Link>
              )}
              {zovoLowBalance && (
                <Link href="/admin/zovocard" className="font-medium underline underline-offset-4 hover:opacity-80">
                  ZovoCard 中台
                </Link>
              )}
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 md:gap-12">
          {/* Left 2/3: Smooth Credit-style AreaChart */}
          <div className="md:col-span-2 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-medium text-muted-foreground">近 7 日收款额与兑换趋势</h3>
              <div className="flex items-center gap-4 text-xs text-muted-foreground">
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-indigo-500" />
                  收款额 (¥)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="size-2 rounded-full bg-emerald-500" />
                  兑换次数
                </span>
              </div>
            </div>

            {loading ? (
              <Skeleton className="h-[240px] w-full rounded-lg" />
            ) : (
              <ChartContainer config={chartConfig} className="w-full h-[240px]">
                <AreaChart
                  data={data?.trend || []}
                  margin={{ left: 8, right: 8, top: 12, bottom: 8 }}
                >
                  <defs>
                    <linearGradient id="fillRevenue" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(239, 84%, 67%)" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="hsl(239, 84%, 67%)" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="fillRedeem" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#10b981" stopOpacity={0.18} />
                      <stop offset="95%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} strokeDasharray="3 3" className="stroke-border/50" />
                  <XAxis
                    dataKey="date"
                    tickLine={false}
                    axisLine={false}
                    tickMargin={10}
                    tick={{ fontSize: 11, fill: "var(--muted-foreground)" }}
                  />
                  <ChartTooltip cursor={false} content={<ChartTooltipContent indicator="dot" />} />
                  <Area
                    dataKey="revenue"
                    type="monotone"
                    fill="url(#fillRevenue)"
                    stroke="var(--color-revenue)"
                    strokeWidth={2}
                    dot={false}
                    activeDot={{ r: 4, strokeWidth: 2 }}
                  />
                  <Area
                    dataKey="redemptions"
                    type="monotone"
                    fill="url(#fillRedeem)"
                    stroke="var(--color-redemptions)"
                    strokeWidth={1.75}
                    strokeDasharray="4 4"
                    dot={false}
                    activeDot={{ r: 4, strokeWidth: 2 }}
                  />
                </AreaChart>
              </ChartContainer>
            )}
          </div>

          {/* Right 1/3: Divided Orbitcard Account Balances (Credit DataPanel style) */}
          <div className="md:col-span-1 flex flex-col divide-y divide-border/70">
            <div className="pb-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <span>Orbitcard 可用余额 (USDT)</span>
                <InfoTip text="当前可用于开卡、充值与支付订阅平台服务费的可用余额。" />
              </div>
              <div className="text-2xl font-semibold tabular-nums tracking-tight mt-2 text-emerald-600 dark:text-emerald-400">
                ${loading ? "0.00" : <CountingNumber number={availableNum} decimalPlaces={2} />}
              </div>
            </div>

            <div className="py-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <span>冻结余额 / 预占服务费</span>
                <InfoTip text="进行中的开卡或订阅订单预扣冻结的资金，终态后自动结算或释放。" />
              </div>
              <div className="text-2xl font-semibold tabular-nums tracking-tight mt-2">
                ${loading ? "0.00" : <CountingNumber number={frozenNum} decimalPlaces={2} />}
              </div>
            </div>

            <div className="py-4">
              <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                <span>预估卡内余额 (Estimated)</span>
                <InfoTip text="名下全部活跃虚拟卡的预估剩余资金汇总。" />
              </div>
              <div className="text-2xl font-semibold tabular-nums tracking-tight mt-2 text-indigo-600 dark:text-indigo-400">
                ${loading ? "0.00" : <CountingNumber number={estCardNum} decimalPlaces={2} />}
              </div>
            </div>

            <div className="pt-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>Orbitcard 账户总额</span>
                <span className="font-mono font-semibold text-foreground">
                  ${formatMoney(totalNum)}
                </span>
              </div>
              <div className="flex items-center justify-between text-xs text-muted-foreground">
                <span>ZovoCard 可消费余额</span>
                <Link href="/admin/zovocard" className="font-mono font-semibold text-sky-600 dark:text-sky-400 hover:underline">
                  {data?.zovo_configured && data.zovo_balance
                    ? `$${formatMoney(data.zovo_balance.spendable_balance)} (${data.zovo_env === "production" ? "生产" : "沙盒"})`
                    : "未启用 →"}
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Section 2: Compact Business KPI Row */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold tracking-tight pb-3 border-b border-border/60">
          经营与库存概览
        </h2>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            {
              title: "商城累计收款 / 预估盈利",
              value: `¥${formatMoney(data?.metrics.total_revenue_cny)}`,
              sub: `预估毛利 ¥${formatMoney(data?.metrics.total_profit_cny)} · 成本 ¥${formatMoney(data?.metrics.total_cost_cny)} · 已发 ${data?.metrics.delivered_orders ?? 0} 单`,
              icon: ShoppingBag,
              tint: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
              href: "/admin/orders",
            },
            {
              title: "可用 CDK 库存",
              value: String(data?.metrics.available_cdks ?? 0),
              sub: `已核销使用 ${data?.metrics.used_cdks ?? 0} 枚`,
              icon: KeyRound,
              tint: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400",
              href: "/admin/cdks",
            },
            {
              title: "卡池活跃卡片",
              value: String(data?.metrics.active_pool_cards ?? 0),
              sub: "支持卡池优先与实时一卡一充",
              icon: CreditCard,
              tint: "bg-sky-500/10 text-sky-600 dark:text-sky-400",
              href: "/admin/cards",
            },
            {
              title: "订阅核销成功",
              value: String(data?.metrics.succeeded_redeems ?? 0),
              sub: `累计提交兑换 ${data?.metrics.total_redemptions ?? 0} 笔`,
              icon: Zap,
              tint: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
              href: "/admin/redemptions",
            },
          ].map((item, idx) => (
            <motion.div
              key={item.title}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05, type: "spring", stiffness: 320, damping: 28 }}
              whileHover={{ y: -2 }}
            >
              <Link
                href={item.href}
                className="group block rounded-xl border border-border/70 bg-card/50 p-4 hover:border-border hover:bg-muted/30 transition-colors"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium text-muted-foreground">{item.title}</span>
                  <div className={`size-7 rounded-lg flex items-center justify-center transition-transform group-hover:scale-110 ${item.tint}`}>
                    <item.icon className="size-3.5" />
                  </div>
                </div>
                <div className="text-2xl font-semibold tabular-nums tracking-tight mt-3">
                  {item.value}
                </div>
                <div className="flex items-center justify-between text-[11px] text-muted-foreground mt-1.5">
                  <span>{item.sub}</span>
                  <ArrowUpRight className="size-3.5 opacity-0 -translate-x-1 group-hover:opacity-100 group-hover:translate-x-0 transition-all" />
                </div>
              </Link>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Section 3: Credit-style Quick Operations */}
      <section className="space-y-4">
        <h2 className="text-base font-semibold tracking-tight pb-3 border-b border-border/60">
          常用工作台
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="divide-y divide-border/60">
            {[
              {
                title: "卡列表、开卡与卡池管理",
                desc: "查看 Orbitcard 卡片、审计查看完整卡密、充退冻解删及一卡一充入池",
                href: "/admin/cards",
                icon: CreditCard,
              },
              {
                title: "上游消费交易明细与平台流水",
                desc: "实时筛选 OpenAI 等商户消费授权、清算、退款与充值账单",
                href: "/admin/transactions",
                icon: ArrowLeftRight,
              },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-3.5 py-3.5 px-2 -mx-2 rounded-lg hover:bg-muted/50 transition-colors"
              >
                <div className="size-9 rounded-lg bg-muted flex items-center justify-center text-muted-foreground shrink-0">
                  <item.icon className="size-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium">{item.title}</div>
                  <p className="text-xs text-muted-foreground mt-0.5 truncate">{item.desc}</p>
                </div>
                <ArrowUpRight className="size-4 text-muted-foreground shrink-0" />
              </Link>
            ))}
          </div>

          <div className="divide-y divide-border/60">
            {[
              {
                title: "批量生成 CDK 与库存发放",
                desc: "按商品生成高熵随机卡密、一键复制导出或作废回收",
                href: "/admin/cdks",
                icon: KeyRound,
              },
              {
                title: "配置支付宝 / 易支付与安全审计",
                desc: "AES-256-GCM 静态加密配置支付密钥，查阅管理员操作审计日志",
                href: "/admin/settings",
                icon: Settings,
              },
            ].map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-3.5 py-3.5 px-2 -mx-2 rounded-lg hover:bg-muted/50 transition-colors"
              >
                <div className="size-9 rounded-lg bg-muted flex items-center justify-center text-muted-foreground shrink-0">
                  <item.icon className="size-4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium">{item.title}</div>
                  <p className="text-xs text-muted-foreground mt-0.5 truncate">{item.desc}</p>
                </div>
                <ArrowUpRight className="size-4 text-muted-foreground shrink-0" />
              </Link>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
