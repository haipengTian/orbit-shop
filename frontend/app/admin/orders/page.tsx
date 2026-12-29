"use client";

import { useEffect, useState, useCallback } from "react";
import { RefreshCw, CheckCircle2, Search, ShoppingBag, Download, RotateCcw, Copy } from "lucide-react";
import { toast } from "sonner";
import { apiRequest, ShopOrder } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DataTableFrame, DataTableActionCell } from "@/components/credit/data-table-frame";
import { AdminEmptyState, AdminPageHeader, ConfirmDialog, StatusBadge, formatMoney } from "@/components/admin/ui-kit";

interface LinkedCDKInfo {
  code: string;
  status: string;
  redeem_order_no?: string;
  redeem_status?: string;
  target_email?: string;
  upstream_provider?: string;
}

interface EnrichedShopOrder extends ShopOrder {
  linked_cdks?: LinkedCDKInfo[];
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<EnrichedShopOrder[]>([]);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(false);
  const [deliverTarget, setDeliverTarget] = useState<string | null>(null);
  const [delivering, setDelivering] = useState(false);

  const [refundTarget, setRefundTarget] = useState<EnrichedShopOrder | null>(null);
  const [refundReason, setRefundReason] = useState("");
  const [voidUnusedCDKs, setVoidUnusedCDKs] = useState(true);
  const [refunding, setRefunding] = useState(false);

  const loadOrders = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ page: "1", page_size: "50", status: statusFilter });
      if (search.trim()) qs.set("search", search.trim());
      const res = await apiRequest<{ list: EnrichedShopOrder[] }>(`/api/v1/admin/orders?${qs.toString()}`);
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

  async function handleRefund() {
    if (!refundTarget) return;
    setRefunding(true);
    try {
      const res = await apiRequest<{ voided_cdks: string[]; already_used_cdks: string[] }>(
        `/api/v1/admin/orders/${refundTarget.order_no}/refund`,
        {
          method: "POST",
          body: JSON.stringify({
            reason: refundReason.trim() || "后台人工退款",
            void_unused_cdks: voidUnusedCDKs,
          }),
        }
      );
      const voidCount = res.voided_cdks?.length || 0;
      const usedCount = res.already_used_cdks?.length || 0;
      toast.success(
        `订单已标记退款${voidCount > 0 ? `，已作废 ${voidCount} 枚未核销卡密` : ""}${
          usedCount > 0 ? `（另有 ${usedCount} 枚已核销未回收）` : ""
        }`
      );
      setRefundTarget(null);
      setRefundReason("");
      loadOrders();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "退款操作失败");
    } finally {
      setRefunding(false);
    }
  }

  function exportCSV() {
    const qs = new URLSearchParams({ status: statusFilter });
    if (search.trim()) qs.set("search", search.trim());
    window.open(`/api/v1/admin/orders/export?${qs.toString()}`, "_blank");
  }

  return (
    <div className="space-y-6 pb-8">
      <AdminPageHeader
        title="商城收款订单"
        description="查看客户端所有购买订单、关联 CDK 核销进度与支付流水；支持人工发货、一键退款回收卡密与 Excel 对账导出"
        actions={
          <Button variant="outline" size="sm" className="h-8 text-xs" onClick={exportCSV}>
            <Download className="size-3.5 mr-1.5" />
            导出 CSV 对账单
          </Button>
        }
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
            <SelectItem value="paid">已支付待发</SelectItem>
            <SelectItem value="delivered">已发货</SelectItem>
            <SelectItem value="refunded">已退款</SelectItem>
            <SelectItem value="expired">已过期</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" className="h-8 text-xs" onClick={loadOrders} disabled={loading}>
          <RefreshCw className={`size-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
          刷新
        </Button>
      </div>

      <DataTableFrame minWidthClassName="min-w-[1120px]">
        <TableHeader className="bg-muted/30">
          <TableRow className="border-b border-dashed hover:bg-transparent">
            <TableHead className="px-4 text-xs">订单号 / 买家</TableHead>
            <TableHead className="px-4 text-xs">商品 / 数量</TableHead>
            <TableHead className="px-4 text-xs">实付金额 (CNY)</TableHead>
            <TableHead className="px-4 text-xs">关联 CDK / 激活进度</TableHead>
            <TableHead className="px-4 text-xs">支付渠道 / 流水号</TableHead>
            <TableHead className="px-4 text-xs">状态</TableHead>
            <TableHead className="sticky right-0 z-20 bg-muted px-4 text-center text-xs w-36 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.08)]">
              操作
            </TableHead>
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
                <TableCell className="px-4 py-2.5 text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="font-mono font-medium text-foreground">{o.order_no}</span>
                    {o.agent_name && (
                      <span className="rounded bg-sky-500/12 border border-sky-500/25 px-1.5 py-0.5 text-[10px] font-medium text-sky-600 dark:text-sky-400">
                        代理 · {o.agent_name}
                      </span>
                    )}
                  </div>
                  <div className="text-[11px] text-muted-foreground mt-0.5">{o.buyer_email}</div>
                </TableCell>
                <TableCell className="px-4 py-2.5 text-xs">
                  <div className="font-medium">{o.product_title}</div>
                  <div className="text-[11px] text-muted-foreground">数量 × {o.quantity}</div>
                </TableCell>
                <TableCell className="px-4 py-2.5 font-mono text-xs tabular-nums">
                  <div className="font-semibold">¥{formatMoney(o.total_amount)}</div>
                  {o.coupon_code && (
                    <div className="text-[10px] text-emerald-600 dark:text-emerald-400 mt-0.5">
                      券 {o.coupon_code} (-¥{formatMoney(o.discount_amount || 0)})
                    </div>
                  )}
                </TableCell>
                <TableCell className="px-4 py-2.5 text-xs">
                  {o.linked_cdks && o.linked_cdks.length > 0 ? (
                    <div className="space-y-1">
                      {o.linked_cdks.map((ck) => (
                        <div key={ck.code} className="flex flex-wrap items-center gap-1.5">
                          <code className="font-mono text-[11px] bg-muted/60 px-1.5 py-0.5 rounded">{ck.code}</code>
                          <button
                            type="button"
                            className="text-muted-foreground hover:text-foreground cursor-pointer"
                            title="复制卡密"
                            onClick={() => {
                              navigator.clipboard.writeText(ck.code);
                              toast.success("已复制卡密");
                            }}
                          >
                            <Copy className="size-3" />
                          </button>
                          <StatusBadge status={ck.redeem_status || ck.status} />
                          {ck.target_email && (
                            <span className="text-[10px] text-muted-foreground truncate max-w-[140px]">
                              → {ck.target_email}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <span className="text-[11px] text-muted-foreground">—</span>
                  )}
                </TableCell>
                <TableCell className="px-4 py-2.5 text-xs font-mono">
                  <div>
                    {o.payment_provider} ({o.payment_channel || "-"})
                  </div>
                  <div className="text-[11px] text-muted-foreground">{o.gateway_trade_no || "-"}</div>
                </TableCell>
                <TableCell className="px-4 py-2.5">
                  <div className="space-y-1">
                    <StatusBadge status={o.status} />
                    {o.refund_reason && (
                      <div className="text-[10px] text-rose-500 max-w-[140px] truncate" title={o.refund_reason}>
                        {o.refund_reason}
                      </div>
                    )}
                  </div>
                </TableCell>
                <DataTableActionCell>
                  <div className="inline-flex items-center gap-1">
                    {(o.status === "pending_payment" || o.status === "paid") && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px] px-2"
                        onClick={() => setDeliverTarget(o.order_no)}
                      >
                        <CheckCircle2 className="size-3 mr-1 text-emerald-600" />
                        {o.status === "paid" ? "重试" : "发货"}
                      </Button>
                    )}
                    {(o.status === "paid" || o.status === "delivered") && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-[11px] px-2 text-rose-600 hover:text-rose-700"
                        onClick={() => {
                          setRefundTarget(o);
                          setRefundReason("");
                          setVoidUnusedCDKs(true);
                        }}
                      >
                        <RotateCcw className="size-3 mr-1" />
                        退款
                      </Button>
                    )}
                    {o.status !== "pending_payment" && o.status !== "paid" && o.status !== "delivered" && (
                      <span className="text-[11px] text-muted-foreground">—</span>
                    )}
                  </div>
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
            ? `确认已收到订单 ${deliverTarget} 的款项后，系统将立即发放对应 CDK 或自动采购家宽 IP，并发送交付邮件。`
            : undefined
        }
        confirmText="确认发货"
        loading={delivering}
        onConfirm={confirmManualDeliver}
      />

      <Dialog open={Boolean(refundTarget)} onOpenChange={(o) => !o && setRefundTarget(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>订单退款与卡密回收</DialogTitle>
            <DialogDescription>
              将订单 <span className="font-mono font-semibold">{refundTarget?.order_no}</span> 标记为已退款（请在支付宝/易支付商户后台同步完成原路资金退回）。
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-1">
            <div className="space-y-1.5">
              <Label className="text-xs">退款原因备注</Label>
              <Input
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                placeholder="例如：买家拍错档位 / 账号风控无法充值协商退款"
              />
            </div>
            <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
              <div>
                <div className="text-xs font-medium">自动作废该订单未核销 CDK</div>
                <div className="text-[11px] text-muted-foreground">防止退款后卡密仍被二次使用（已核销卡密不会误删）</div>
              </div>
              <Switch checked={voidUnusedCDKs} onCheckedChange={setVoidUnusedCDKs} />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setRefundTarget(null)}>
              取消
            </Button>
            <Button size="sm" variant="destructive" onClick={handleRefund} disabled={refunding}>
              {refunding ? "处理中..." : "确认退款并回收"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
