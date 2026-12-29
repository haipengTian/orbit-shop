"use client";

import { useEffect, useState, useCallback } from "react";
import {
  Activity,
  BarChart3,
  Eye,
  Globe,
  Monitor,
  RefreshCw,
  Search,
  Smartphone,
  Tablet,
  Trash2,
  TrendingUp,
  Users,
} from "lucide-react";
import { Area, AreaChart, CartesianGrid, XAxis } from "recharts";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import {
  ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DataTableFrame } from "@/components/credit/data-table-frame";
import { AdminEmptyState, AdminPageHeader, ConfirmDialog } from "@/components/admin/ui-kit";

interface AnalyticsSummary {
  online_15m: number;
  today_pv: number;
  today_uv: number;
  yesterday_pv: number;
  yesterday_uv: number;
  period_pv: number;
  period_uv: number;
  total_pv: number;
  total_uv: number;
  period_orders: number;
  conversion_rate: string;
}

interface TrendPoint {
  date: string;
  pv: number;
  uv: number;
}

interface RankItem {
  key: string;
  pv: number;
  uv: number;
}

interface DistItem {
  name: string;
  count: number;
}

interface PageVisitRow {
  id: number;
  visitor_id: string;
  path: string;
  page_title: string;
  referrer: string;
  ref_domain: string;
  client_ip: string;
  device_type: string;
  os: string;
  browser: string;
  created_at: string;
}

interface AnalyticsPayload {
  days: number;
  summary: AnalyticsSummary;
  trend: TrendPoint[];
  top_pages: RankItem[];
  top_referrers: RankItem[];
  devices: DistItem[];
  browsers: DistItem[];
  recent: PageVisitRow[];
}

const trendChartConfig = {
  pv: {
    label: "浏览量 (PV)",
    color: "hsl(239, 84%, 67%)",
  },
  uv: {
    label: "独立访客 (UV)",
    color: "#10b981",
  },
} satisfies ChartConfig;

function friendlyPathLabel(path: string): string {
  if (path === "/") return "商城首页";
  if (path === "/redeem") return "CDK 激活控制台";
  if (path === "/orders") return "订单与卡密查询";
  if (path === "/agent") return "渠道代理报价中心";
  if (path.startsWith("/products/")) return `商品详情 (${path.replace("/products/", "")})`;
  return path;
}

function deviceLabel(dev: string): string {
  switch (dev) {
    case "desktop":
      return "桌面端";
    case "mobile":
      return "手机端";
    case "tablet":
      return "平板";
    case "bot":
      return "爬虫";
    default:
      return dev || "未知";
  }
}

export default function AdminAnalyticsPage() {
  const [days, setDays] = useState(7);
  const [includeBots, setIncludeBots] = useState(false);
  const [search, setSearch] = useState("");
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [pruneOpen, setPruneOpen] = useState(false);
  const [pruning, setPruning] = useState(false);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        days: String(days),
        include_bots: includeBots ? "1" : "0",
      });
      if (search.trim()) qs.set("search", search.trim());
      const res = await apiRequest<AnalyticsPayload>(`/api/v1/admin/analytics?${qs.toString()}`);
      setData(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载访客统计失败");
    } finally {
      setLoading(false);
    }
  }, [days, includeBots, search]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  async function handlePrune() {
    setPruning(true);
    try {
      const res = await apiRequest<{ deleted: number }>("/api/v1/admin/analytics/prune?keep_days=30", {
        method: "DELETE",
      });
      toast.success(`已清理 30 天前的历史访问明细（共 ${res.deleted} 条）`);
      setPruneOpen(false);
      loadAnalytics();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "清理失败");
    } finally {
      setPruning(false);
    }
  }

  const s = data?.summary;
  const maxPagePV = Math.max(1, ...(data?.top_pages || []).map((p) => p.pv));
  const maxRefPV = Math.max(1, ...(data?.top_referrers || []).map((r) => r.pv));
  const totalDevCount = Math.max(
    1,
    (data?.devices || []).reduce((acc, item) => acc + item.count, 0)
  );

  return (
    <div className="space-y-6 pb-10">
      <AdminPageHeader
        title="访客与浏览量统计"
        description="实时追踪客户端商城 PV/UV、发帖引流来源（如社区帖子）、热门商品点击与访客设备明细（自动过滤后台访问与常见爬虫）"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center rounded-lg border bg-muted/40 p-0.5 text-xs">
              {[7, 14, 30].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDays(d)}
                  className={`h-7 px-2.5 rounded-md transition-colors cursor-pointer ${
                    days === d
                      ? "bg-background text-foreground font-medium shadow-xs"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  近 {d} 天
                </button>
              ))}
            </div>
            <label className="inline-flex items-center gap-1.5 text-xs text-muted-foreground px-2 cursor-pointer">
              <Switch checked={includeBots} onCheckedChange={setIncludeBots} />
              <span>含爬虫</span>
            </label>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setPruneOpen(true)}>
              <Trash2 className="size-3.5 mr-1.5" />
              清理30天前
            </Button>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={loadAnalytics} disabled={loading}>
              <RefreshCw className={`size-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              刷新
            </Button>
          </div>
        }
      />

      {/* 5 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-3.5">
        <div className="rounded-xl border border-border/70 bg-card p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>15 分钟内活跃</span>
            <Activity className="size-3.5 text-emerald-500" />
          </div>
          <div className="flex items-baseline gap-1.5">
            <span className="text-2xl font-bold font-mono tabular-nums text-emerald-600 dark:text-emerald-400">
              {s?.online_15m ?? 0}
            </span>
            <span className="text-xs text-muted-foreground">位访客</span>
          </div>
          <div className="text-[11px] text-muted-foreground">实时去重活跃 UV</div>
        </div>

        <div className="rounded-xl border border-border/70 bg-card p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>今日浏览 / 访客</span>
            <Eye className="size-3.5 text-primary" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums">
            {s?.today_pv ?? 0}
            <span className="text-sm font-normal text-muted-foreground"> / {s?.today_uv ?? 0} UV</span>
          </div>
          <div className="text-[11px] text-muted-foreground font-mono">
            昨日 {s?.yesterday_pv ?? 0} PV · {s?.yesterday_uv ?? 0} UV
          </div>
        </div>

        <div className="rounded-xl border border-border/70 bg-card p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>近 {days} 天浏览</span>
            <BarChart3 className="size-3.5 text-sky-500" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums">
            {s?.period_pv ?? 0}
            <span className="text-sm font-normal text-muted-foreground"> / {s?.period_uv ?? 0} UV</span>
          </div>
          <div className="text-[11px] text-muted-foreground">
            人均浏览 {s && s.period_uv > 0 ? (s.period_pv / s.period_uv).toFixed(1) : "0.0"} 页
          </div>
        </div>

        <div className="rounded-xl border border-border/70 bg-card p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>近 {days} 天访客转化</span>
            <TrendingUp className="size-3.5 text-amber-500" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums">{s?.conversion_rate ?? "0.00"}%</div>
          <div className="text-[11px] text-muted-foreground font-mono">
            区间已付订单 {s?.period_orders ?? 0} 笔
          </div>
        </div>

        <div className="rounded-xl border border-border/70 bg-card p-4 space-y-1.5 col-span-2 lg:col-span-1">
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>历史累计流量</span>
            <Users className="size-3.5 text-violet-500" />
          </div>
          <div className="text-2xl font-bold font-mono tabular-nums">
            {s?.total_pv ?? 0}
            <span className="text-sm font-normal text-muted-foreground"> / {s?.total_uv ?? 0}</span>
          </div>
          <div className="text-[11px] text-muted-foreground">总 PV / 独立访客 UV</div>
        </div>
      </div>

      {/* Daily Trend Chart */}
      <div className="rounded-xl border border-border/70 bg-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-sm font-semibold">每日浏览量 (PV) 与独立访客 (UV) 趋势</h2>
            <p className="text-xs text-muted-foreground mt-0.5">按北京时间（UTC+8）自然日统计</p>
          </div>
          <div className="flex items-center gap-4 text-xs">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-[hsl(239,84%,67%)]" />
              PV 浏览量
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-emerald-500" />
              UV 独立访客
            </span>
          </div>
        </div>

        <ChartContainer config={trendChartConfig} className="h-[240px] w-full">
          <AreaChart data={data?.trend || []} margin={{ left: 10, right: 10, top: 8, bottom: 0 }}>
            <defs>
              <linearGradient id="fillPV" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--color-pv)" stopOpacity={0.3} />
                <stop offset="95%" stopColor="var(--color-pv)" stopOpacity={0.02} />
              </linearGradient>
              <linearGradient id="fillUV" x1="0" y1="0" x2="0" y2="1">
                <stop offset="5%" stopColor="var(--color-uv)" stopOpacity={0.35} />
                <stop offset="95%" stopColor="var(--color-uv)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid vertical={false} strokeDasharray="3 3" opacity={0.35} />
            <XAxis
              dataKey="date"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              fontSize={11}
            />
            <ChartTooltip content={<ChartTooltipContent />} />
            <Area
              dataKey="pv"
              type="monotone"
              fill="url(#fillPV)"
              stroke="var(--color-pv)"
              strokeWidth={2}
            />
            <Area
              dataKey="uv"
              type="monotone"
              fill="url(#fillUV)"
              stroke="var(--color-uv)"
              strokeWidth={2}
            />
          </AreaChart>
        </ChartContainer>
      </div>

      {/* Referrers & Top Pages */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="rounded-xl border border-border/70 bg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Globe className="size-4 text-primary" />
              <span>引流来源域名 Top 12</span>
            </div>
            <span className="text-[11px] text-muted-foreground">近 {days} 天</span>
          </div>
          {!data?.top_referrers?.length ? (
            <div className="text-xs text-muted-foreground py-8 text-center">暂无来源数据</div>
          ) : (
            <div className="space-y-2.5">
              {data.top_referrers.map((r) => (
                <div key={r.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="font-mono truncate">{r.key}</span>
                    <span className="font-mono text-muted-foreground shrink-0 tabular-nums">
                      <strong className="text-foreground">{r.pv}</strong> PV · {r.uv} UV
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary/80"
                      style={{ width: `${Math.max(4, (r.pv / maxRefPV) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border/70 bg-card p-5 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Eye className="size-4 text-emerald-500" />
              <span>热门访问页面 Top 12</span>
            </div>
            <span className="text-[11px] text-muted-foreground">近 {days} 天</span>
          </div>
          {!data?.top_pages?.length ? (
            <div className="text-xs text-muted-foreground py-8 text-center">暂无页面数据</div>
          ) : (
            <div className="space-y-2.5">
              {data.top_pages.map((p) => (
                <div key={p.key} className="space-y-1">
                  <div className="flex items-center justify-between text-xs gap-2">
                    <span className="truncate" title={p.key}>
                      {friendlyPathLabel(p.key)}
                    </span>
                    <span className="font-mono text-muted-foreground shrink-0 tabular-nums">
                      <strong className="text-foreground">{p.pv}</strong> PV · {p.uv} UV
                    </span>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-500/80"
                      style={{ width: `${Math.max(4, (p.pv / maxPagePV) * 100)}%` }}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Device & Browser Breakdown */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        <div className="rounded-xl border border-border/70 bg-card p-5 space-y-3">
          <div className="text-sm font-semibold">访客设备分布</div>
          <div className="flex flex-wrap gap-2">
            {(data?.devices || []).map((d) => {
              const Icon =
                d.name === "mobile" ? Smartphone : d.name === "tablet" ? Tablet : Monitor;
              const pct = ((d.count / totalDevCount) * 100).toFixed(1);
              return (
                <div
                  key={d.name}
                  className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs bg-muted/20"
                >
                  <Icon className="size-3.5 text-primary" />
                  <span className="font-medium">{deviceLabel(d.name)}</span>
                  <span className="font-mono text-muted-foreground tabular-nums">
                    {d.count} ({pct}%)
                  </span>
                </div>
              );
            })}
            {!data?.devices?.length && <span className="text-xs text-muted-foreground">暂无数据</span>}
          </div>
        </div>

        <div className="rounded-xl border border-border/70 bg-card p-5 space-y-3">
          <div className="text-sm font-semibold">浏览器分布</div>
          <div className="flex flex-wrap gap-2">
            {(data?.browsers || []).map((b) => (
              <Badge key={b.name} variant="secondary" className="text-xs font-normal gap-1.5 py-1 px-2.5">
                <span>{b.name}</span>
                <span className="font-mono text-muted-foreground">{b.count}</span>
              </Badge>
            ))}
            {!data?.browsers?.length && <span className="text-xs text-muted-foreground">暂无数据</span>}
          </div>
        </div>
      </div>

      {/* Recent Visits Detail Table */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold">最近访客明细（最新 100 条）</h2>
            <p className="text-xs text-muted-foreground">支持按 IP、访问路径、来源域名、浏览器或系统检索</p>
          </div>
          <div className="relative w-full sm:w-72">
            <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="搜索 IP / 路径 / 来源 / 浏览器..."
              className="h-8 pl-8 text-xs"
            />
          </div>
        </div>

        <DataTableFrame minWidthClassName="min-w-[920px]">
          <TableHeader className="bg-muted/30">
            <TableRow className="border-b border-dashed hover:bg-transparent">
              <TableHead className="px-4 text-xs">访问时间</TableHead>
              <TableHead className="px-4 text-xs">访客 IP</TableHead>
              <TableHead className="px-4 text-xs">访问页面</TableHead>
              <TableHead className="px-4 text-xs">流量来源</TableHead>
              <TableHead className="px-4 text-xs">设备 / 系统 / 浏览器</TableHead>
              <TableHead className="px-4 text-xs">访客标识</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {!data?.recent?.length ? (
              <TableRow>
                <TableCell colSpan={6}>
                  <AdminEmptyState
                    icon={BarChart3}
                    title="暂无访客记录"
                    description="有用户打开商城首页、商品页或激活台后，实时访问数据会自动汇总显示在这里。"
                  />
                </TableCell>
              </TableRow>
            ) : (
              data.recent.map((v) => (
                <TableRow key={v.id} className="border-dashed hover:bg-muted/40">
                  <TableCell className="px-4 py-2.5 font-mono text-xs text-muted-foreground whitespace-nowrap">
                    {new Date(v.created_at).toLocaleString()}
                  </TableCell>
                  <TableCell className="px-4 py-2.5 font-mono text-xs font-medium">{v.client_ip}</TableCell>
                  <TableCell className="px-4 py-2.5 text-xs">
                    <div className="font-medium">{friendlyPathLabel(v.path)}</div>
                    <div className="font-mono text-[10px] text-muted-foreground truncate max-w-[220px]">
                      {v.path}
                    </div>
                  </TableCell>
                  <TableCell className="px-4 py-2.5 text-xs">
                    <Badge variant={v.ref_domain === "直接访问" ? "outline" : "secondary"} className="font-mono text-[11px] font-normal">
                      {v.ref_domain || "直接访问"}
                    </Badge>
                  </TableCell>
                  <TableCell className="px-4 py-2.5 text-xs text-muted-foreground">
                    {deviceLabel(v.device_type)} · {v.os} · {v.browser}
                  </TableCell>
                  <TableCell className="px-4 py-2.5 font-mono text-[11px] text-muted-foreground">
                    {v.visitor_id.slice(0, 12)}
                  </TableCell>
                </TableRow>
              ))
            )}
          </TableBody>
        </DataTableFrame>
      </div>

      <ConfirmDialog
        open={pruneOpen}
        onOpenChange={setPruneOpen}
        title="清理 30 天前的访客明细日志？"
        description="将永久删除 30 天之前的历史访问明细以释放数据库空间，近 30 天的数据与统计不受影响。"
        confirmText="确认清理"
        destructive
        loading={pruning}
        onConfirm={handlePrune}
      />
    </div>
  );
}
