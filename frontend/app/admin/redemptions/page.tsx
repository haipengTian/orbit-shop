"use client";

import { useEffect, useState, useCallback } from "react";
import { RefreshCw, RotateCcw, Search, Zap, BadgePercent } from "lucide-react";
import { toast } from "sonner";
import { apiRequest, RedemptionOrder } from "@/lib/api";
import { PromoEligibilityModal } from "@/components/shop/promo-checker";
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
import { DataTableFrame, DataTableActionCell } from "@/components/credit/data-table-frame";
import {
  AdminEmptyState,
  AdminPageHeader,
  CREDIT_TABS_LIST,
  CREDIT_TAB_TRIGGER,
  StatusBadge,
} from "@/components/admin/ui-kit";

interface OrbitSubItem {
  task_no: string;
  client_order_no: string;
  service_code?: string;
  plan_type: string;
  payment_region?: string;
  service_fee: string;
  fee_status: string;
  status: string;
  upstream_status: string;
  stage?: string;
  subscription_succeeded: boolean | null;
  subscriptionCancelled: boolean | null;
  created_at: string;
}

interface ZovoDirectOrderItem {
  id: number;
  product?: string;
  plan?: string;
  status?: string;
  stage?: string;
  account_email?: string;
  card_id?: number;
  service_fee_minor?: number;
  service_fee_status?: string;
  final_amount_minor?: number;
  currency?: string;
  renewal_status?: string;
  client_request_id?: string;
  failure_reason?: string;
  created_at?: string;
}

export default function AdminRedemptionsPage() {
  const [localList, setLocalList] = useState<RedemptionOrder[]>([]);
  const [orbitList, setOrbitList] = useState<OrbitSubItem[]>([]);
  const [zovoList, setZovoList] = useState<ZovoDirectOrderItem[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(false);
  const [promoOpen, setPromoOpen] = useState(false);

  const loadLocal = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: "1", page_size: "50", status: statusFilter });
      if (search.trim()) qs.set("search", search.trim());
      const res = await apiRequest<{ list: RedemptionOrder[] }>(
        `/api/v1/admin/redemptions?${qs.toString()}`
      );
      setLocalList(res.list || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载兑换任务失败");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  const loadOrbitSubs = useCallback(async () => {
    try {
      const res = await apiRequest<{ items?: OrbitSubItem[] }>(
        "/api/v1/admin/orbit/subscriptions?page=1&page_size=50&service_code=all"
      );
      setOrbitList(res.items || []);
    } catch {
      // ignore if orbit not configured
    }
  }, []);

  const loadZovoDirectOrders = useCallback(async () => {
    try {
      const res = await apiRequest<{ list?: ZovoDirectOrderItem[]; orders?: ZovoDirectOrderItem[] }>(
        "/api/v1/admin/zovo/direct/orders?page=1&page_size=30"
      );
      setZovoList(res.list || res.orders || []);
    } catch {
      // ignore if zovo not configured
    }
  }, []);

  useEffect(() => {
    loadLocal();
    loadOrbitSubs();
    loadZovoDirectOrders();
  }, [loadLocal, loadOrbitSubs, loadZovoDirectOrders]);

  async function forceReconcile(orderNo: string) {
    try {
      const res = await apiRequest<{ order: RedemptionOrder }>(
        `/api/v1/admin/redemptions/${orderNo}/reconcile`,
        { method: "POST" }
      );
      toast.success(`已同步最新状态：${res.order.status}`);
      loadLocal();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "对账失败");
    }
  }

  return (
    <div className="space-y-6 pb-8">
      <AdminPageHeader
        title="订阅与 CDK 兑换任务"
        description="全链路追踪每笔 CDK 兑换的选卡、上游订阅状态、服务费结算与自动续费取消结果（严禁展示用户 Session 与验证链接）"
        actions={
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => setPromoOpen(true)}
            >
              <BadgePercent className="size-3.5 mr-1.5 text-emerald-600 dark:text-emerald-400" />
              内部检测半价资格
            </Button>
            <Button
              variant="outline"
              size="sm"
              className="h-8 text-xs"
              onClick={() => {
                loadLocal();
                loadOrbitSubs();
                loadZovoDirectOrders();
              }}
            >
              <RefreshCw className={`size-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              刷新
            </Button>
          </div>
        }
      />

      <Tabs defaultValue="local" className="space-y-5">
        <TabsList className={CREDIT_TABS_LIST}>
          <TabsTrigger value="local" className={CREDIT_TAB_TRIGGER}>
            本站 CDK 兑换任务 ({localList.length})
          </TabsTrigger>
          <TabsTrigger value="orbit" className={CREDIT_TAB_TRIGGER}>
            Orbitcard 订阅订单快照 ({orbitList.length})
          </TabsTrigger>
          <TabsTrigger value="zovo" className={CREDIT_TAB_TRIGGER}>
            ZovoCard 直充快照 ({zovoList.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="local" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-72">
              <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
              <Input
                placeholder="搜索单号 / CDK / 目标邮箱 / 卡 ID / Orbit单号..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="h-8 pl-8 text-xs"
              />
            </div>
            <Select value={statusFilter} onValueChange={setStatusFilter}>
              <SelectTrigger className="h-8! w-36 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部状态</SelectItem>
                <SelectItem value="processing">处理中</SelectItem>
                <SelectItem value="awaiting_captcha">待人机验证</SelectItem>
                <SelectItem value="reconciling">自动对账中</SelectItem>
                <SelectItem value="succeeded">订阅成功</SelectItem>
                <SelectItem value="failed">失败</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={loadLocal}>
              查询
            </Button>
          </div>

          <DataTableFrame>
            <TableHeader className="bg-muted/30">
              <TableRow className="border-b border-dashed hover:bg-transparent">
                <TableHead className="px-4 text-xs">客户单号 / Orbit单号</TableHead>
                <TableHead className="px-4 text-xs">CDK / 目标账号</TableHead>
                <TableHead className="px-4 text-xs">套餐 / 地区</TableHead>
                <TableHead className="px-4 text-xs">支付卡 ID</TableHead>
                <TableHead className="px-4 text-xs">状态 / 阶段</TableHead>
                <TableHead className="px-4 text-xs">服务费 / 续费</TableHead>
                <TableHead className="sticky right-0 bg-muted/30 px-4 text-center text-xs w-28">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {localList.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7}>
                    <AdminEmptyState
                      icon={Zap}
                      title="暂无 CDK 兑换任务"
                      description="用户在 /redeem 提交卡密与 Session 后，所有订阅状态机记录与后台对账进度都会实时展示在此处。"
                    />
                  </TableCell>
                </TableRow>
              ) : (
                localList.map((r) => (
                  <TableRow key={r.id} className="border-dashed group hover:bg-muted/40">
                    <TableCell className="px-4 py-2.5 font-mono text-xs">
                      <div className="font-medium">{r.client_order_no}</div>
                      <div className="text-[11px] text-muted-foreground">{r.orbit_task_no || "-"}</div>
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-xs">
                      <div className="font-mono">{r.cdk_code}</div>
                      <div className="text-[11px] text-muted-foreground">{r.target_email || "-"}</div>
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-xs">
                      <div className="flex items-center gap-1.5">
                        <Badge
                          variant={r.upstream_provider === "zovocard" ? "default" : "secondary"}
                          className="text-[10px] px-1.5 py-0 font-mono"
                        >
                          {r.upstream_provider === "zovocard" ? "Zovo" : "Orbit"}
                        </Badge>
                        <Badge variant="outline" className="text-[11px] font-mono font-normal">
                          {r.plan_type}
                        </Badge>
                      </div>
                      <div className="text-[11px] text-muted-foreground mt-0.5">
                        {r.service_code} · {r.payment_region || "默认"}
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs">
                      <div>{r.orbit_card_id > 0 ? `#${r.orbit_card_id}` : "-"}</div>
                      {r.card_recharged_amount && (
                        <div className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5">
                          自动补充 ${r.card_recharged_amount}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-xs">
                      <StatusBadge status={r.status} />
                      {r.error_message && (
                        <div className="text-[11px] text-destructive max-w-[200px] truncate mt-1" title={r.error_message}>
                          {r.error_message}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-xs">
                      <div className="font-mono">
                        {r.service_fee ? `$${r.service_fee}` : "-"} ({r.fee_status || "none"})
                      </div>
                      <div className="text-[11px] text-muted-foreground">
                        续费：{r.subscription_cancelled === null ? "待确认" : r.subscription_cancelled ? "已取消" : "未取消"}
                      </div>
                    </TableCell>
                    <DataTableActionCell>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px]"
                        onClick={() => forceReconcile(r.client_order_no)}
                      >
                        <RotateCcw className="size-3 mr-1" />
                        对账
                      </Button>
                    </DataTableActionCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </DataTableFrame>
        </TabsContent>

        <TabsContent value="orbit" className="space-y-4">
          <DataTableFrame>
            <TableHeader className="bg-muted/30">
              <TableRow className="border-b border-dashed hover:bg-transparent">
                <TableHead className="px-4 text-xs">Task No</TableHead>
                <TableHead className="px-4 text-xs">Client Order No</TableHead>
                <TableHead className="px-4 text-xs">服务 / 套餐</TableHead>
                <TableHead className="px-4 text-xs">上游状态</TableHead>
                <TableHead className="px-4 text-xs">服务费状态</TableHead>
                <TableHead className="px-4 text-xs">创建时间</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orbitList.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6}>
                    <AdminEmptyState
                      icon={Zap}
                      title="暂无 Orbitcard 订阅订单快照"
                      description="配置 ORBITCARD_API_KEY（需 subscriptions:read 权限）后可同步上游历史订单快照。"
                    />
                  </TableCell>
                </TableRow>
              ) : (
                orbitList.map((o) => (
                  <TableRow key={o.task_no} className="border-dashed hover:bg-muted/40">
                    <TableCell className="px-4 py-2.5 font-mono text-xs">{o.task_no}</TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs">{o.client_order_no}</TableCell>
                    <TableCell className="px-4 py-2.5 text-xs">
                      {o.service_code || "chatgpt"} / {o.plan_type} ({o.payment_region || "默认"})
                    </TableCell>
                    <TableCell className="px-4 py-2.5">
                      <StatusBadge status={o.upstream_status || o.status} />
                    </TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs">
                      ${o.service_fee} · {o.fee_status}
                    </TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs text-muted-foreground">{o.created_at}</TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </DataTableFrame>
        </TabsContent>

        <TabsContent value="zovo" className="space-y-4">
          <DataTableFrame>
            <TableHeader className="bg-muted/30">
              <TableRow className="border-b border-dashed hover:bg-transparent">
                <TableHead className="px-4 text-xs">Zovo 订单号 / 幂等单号</TableHead>
                <TableHead className="px-4 text-xs">产品 / 套餐</TableHead>
                <TableHead className="px-4 text-xs">目标账号 / 支付卡</TableHead>
                <TableHead className="px-4 text-xs">状态 / 阶段</TableHead>
                <TableHead className="px-4 text-xs">服务费 / 续费</TableHead>
                <TableHead className="px-4 text-xs">创建时间</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {zovoList.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6}>
                    <AdminEmptyState
                      icon={Zap}
                      title="暂无 ZovoCard 直充订单快照"
                      description="启用 ZovoCard 通道并产生直充订单后，上游实时快照会同步展示于此。"
                    />
                  </TableCell>
                </TableRow>
              ) : (
                zovoList.map((z) => (
                  <TableRow key={z.id} className="border-dashed hover:bg-muted/40">
                    <TableCell className="px-4 py-2.5 font-mono text-xs">
                      <div className="font-medium">#{z.id}</div>
                      <div className="text-[11px] text-muted-foreground">{z.client_request_id || "-"}</div>
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-xs font-mono">
                      {z.product || "gpt"} / {z.plan || "-"}
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-xs">
                      <div className="font-mono">{z.account_email || "-"}</div>
                      <div className="text-[11px] text-muted-foreground font-mono">
                        {z.card_id ? `卡 #${z.card_id}` : "-"}
                      </div>
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-xs">
                      <StatusBadge status={z.status} />
                      {z.failure_reason && (
                        <div className="text-[11px] text-destructive max-w-[200px] truncate mt-0.5" title={z.failure_reason}>
                          {z.failure_reason}
                        </div>
                      )}
                    </TableCell>
                    <TableCell className="px-4 py-2.5 text-xs font-mono">
                      <div>
                        ${((z.service_fee_minor || 0) / 100).toFixed(2)} ({z.service_fee_status || "-"})
                      </div>
                      <div className="text-[11px] text-muted-foreground">续费：{z.renewal_status || "-"}</div>
                    </TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs text-muted-foreground">
                      {z.created_at || "-"}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </DataTableFrame>
        </TabsContent>
      </Tabs>

      <PromoEligibilityModal
        open={promoOpen}
        onClose={() => setPromoOpen(false)}
        endpoint="/api/v1/admin/check-promo"
      />
    </div>
  );
}
