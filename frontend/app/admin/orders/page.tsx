"use client";

import { useEffect, useState, useCallback } from "react";
import { RefreshCw, CheckCircle2, Search, ShoppingBag } from "lucide-react";
import { toast } from "sonner";
import { apiRequest, ShopOrder } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DataTableFrame, DataTableActionCell } from "@/components/credit/data-table-frame";
import { AdminEmptyState, AdminPageHeader, ConfirmDialog, StatusBadge, formatMoney } from "@/components/admin/ui-kit";

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<ShopOrder[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(false);
  const [deliverTarget, setDeliverTarget] = useState<string | null>(null);
  const [delivering, setDelivering] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: "1", page_size: "50", status: statusFilter });
      if (search.trim()) qs.set("search", search.trim());
      const res = await apiRequest<{ list: ShopOrder[] }>(`/api/v1/admin/orders?${qs.toString()}`);
      setOrders(res.list || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载订单失败");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  async function confirmManualDeliver() {
    if (!deliverTarget) return;
    setDelivering(true);
    try {
      await apiRequest(`/api/v1/admin/orders/${deliverTarget}/deliver`, { method: "POST" });
      toast.success("已人工确认收款并自动发放");
      setDeliverTarget(null);
      loadOrders();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败");
    } finally {
      setDelivering(false);
    }
  }

  return (
    <div className="space-y-6 pb-8">
      <AdminPageHeader
        title="商城收款订单"
        description="查看客户端所有购买订单、支付渠道流水与自动发货状态；支持人工确认收款并补发 CDK"
      />

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
          <Input
            placeholder="搜索订单号 / 买家邮箱 / 支付流水号..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 pl-8 text-xs"
          />
        </div>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-8! w-36 text-xs">
            <SelectValue placeholder="全部状态" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部状态</SelectItem>
            <SelectItem value="pending_payment">待支付</SelectItem>
            <SelectItem value="delivered">已发货</SelectItem>
            <SelectItem value="expired">已过期</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" className="h-8 text-xs" onClick={loadOrders} disabled={loading}>
          <RefreshCw className={`size-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
          刷新
        </Button>
      </div>

      <DataTableFrame>
        <TableHeader className="bg-muted/30">
          <TableRow className="border-b border-dashed hover:bg-transparent">
            <TableHead className="px-4 text-xs">订单号</TableHead>
            <TableHead className="px-4 text-xs">商品 / 数量</TableHead>
            <TableHead className="px-4 text-xs">金额 (CNY)</TableHead>
            <TableHead className="px-4 text-xs">买家邮箱</TableHead>
            <TableHead className="px-4 text-xs">支付渠道 / 流水号</TableHead>
            <TableHead className="px-4 text-xs">状态</TableHead>
            <TableHead className="sticky right-0 bg-muted/30 px-4 text-center text-xs w-32">操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {orders.length === 0 ? (
            <TableRow>
              <TableCell colSpan={7}>
                <AdminEmptyState
                  icon={ShoppingBag}
                  title="暂无商城收款订单"
                  description="用户在客户端发卡商城下单后，所有收款状态与发卡进度都会实时显示在这里。"
                />
              </TableCell>
            </TableRow>
          ) : (
            orders.map((o) => (
              <TableRow key={o.id} className="border-dashed group hover:bg-muted/40">
                <TableCell className="px-4 py-2.5 font-mono text-xs font-medium">{o.order_no}</TableCell>
                <TableCell className="px-4 py-2.5 text-xs">
                  <div className="font-medium">{o.product_title}</div>
                  <div className="text-[11px] text-muted-foreground">数量 × {o.quantity}</div>
                </TableCell>
                <TableCell className="px-4 py-2.5 font-mono text-xs font-semibold tabular-nums">
                  ¥{formatMoney(o.total_amount)}
                </TableCell>
                <TableCell className="px-4 py-2.5 text-xs">{o.buyer_email}</TableCell>
                <TableCell className="px-4 py-2.5 text-xs font-mono">
                  <div>
                    {o.payment_provider} ({o.payment_channel || "-"})
                  </div>
                  <div className="text-[11px] text-muted-foreground">{o.gateway_trade_no || "-"}</div>
                </TableCell>
                <TableCell className="px-4 py-2.5">
                  <StatusBadge status={o.status} />
                </TableCell>
                <DataTableActionCell>
                  {o.status === "pending_payment" || o.status === "paid" ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px]"
                      onClick={() => setDeliverTarget(o.order_no)}
                    >
                      <CheckCircle2 className="size-3 mr-1 text-emerald-600" />
                      {o.status === "paid" ? "重试交付" : "人工发货"}
                    </Button>
                  ) : (
                    <span className="text-[11px] text-muted-foreground">—</span>
                  )}
                </DataTableActionCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </DataTableFrame>

      <ConfirmDialog
        open={Boolean(deliverTarget)}
        onOpenChange={(o) => !o && setDeliverTarget(null)}
        title="确认人工收款并立即发货？"
        description={
          deliverTarget
            ? `确认已收到订单 ${deliverTarget} 的款项后，系统将立即发放对应 CDK 或自动采购家宽 IP。`
            : undefined
        }
        confirmText="确认发货"
        loading={delivering}
        onConfirm={confirmManualDeliver}
      />
    </div>
  );
}
