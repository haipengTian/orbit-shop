"use client";

import { useEffect, useState, useCallback } from "react";
import { Plus, Pencil, Trash2, Copy, Tag, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { apiRequest, Product } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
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
import { AdminEmptyState, AdminPageHeader, ConfirmDialog, formatMoney } from "@/components/admin/ui-kit";

interface CouponItem {
  id: number;
  code: string;
  title: string;
  discount_type: "fixed" | "percent";
  discount_value: string;
  min_amount_cny: string;
  max_uses: number;
  used_count: number;
  product_id: number;
  expires_at?: string | null;
  enabled: boolean;
  created_at: string;
}

interface CouponForm {
  id?: number;
  code: string;
  title: string;
  discount_type: "fixed" | "percent";
  discount_value: string;
  min_amount_cny: string;
  max_uses: string;
  product_id: string;
  expires_at: string;
  enabled: boolean;
}

const emptyForm: CouponForm = {
  code: "",
  title: "",
  discount_type: "fixed",
  discount_value: "10.00",
  min_amount_cny: "0.00",
  max_uses: "0",
  product_id: "0",
  expires_at: "",
  enabled: true,
};

function toLocalDateTimeInput(iso?: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export default function AdminCouponsPage() {
  const [coupons, setCoupons] = useState<CouponItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<CouponForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<CouponItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [cRes, pRes] = await Promise.all([
        apiRequest<{ list: CouponItem[] }>("/api/v1/admin/coupons"),
        apiRequest<{ list: Product[] }>("/api/v1/admin/products"),
      ]);
      setCoupons(cRes.list || []);
      setProducts(pRes.list || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载优惠券失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function openEdit(c: CouponItem) {
    setEditing({
      id: c.id,
      code: c.code,
      title: c.title || "",
      discount_type: c.discount_type === "percent" ? "percent" : "fixed",
      discount_value: c.discount_value,
      min_amount_cny: c.min_amount_cny || "0.00",
      max_uses: String(c.max_uses ?? 0),
      product_id: String(c.product_id ?? 0),
      expires_at: toLocalDateTimeInput(c.expires_at),
      enabled: c.enabled,
    });
  }

  async function saveCoupon() {
    if (!editing) return;
    if (!editing.code.trim()) {
      toast.error("请输入优惠码");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        code: editing.code.trim().toUpperCase(),
        title: editing.title.trim(),
        discount_type: editing.discount_type,
        discount_value: editing.discount_value.trim(),
        min_amount_cny: editing.min_amount_cny.trim() || "0.00",
        max_uses: Math.max(0, Number(editing.max_uses) || 0),
        product_id: Math.max(0, Number(editing.product_id) || 0),
        expires_at: editing.expires_at ? new Date(editing.expires_at).toISOString() : null,
        enabled: editing.enabled,
      };
      if (editing.id) {
        await apiRequest(`/api/v1/admin/coupons/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        toast.success("优惠券已更新");
      } else {
        await apiRequest("/api/v1/admin/coupons", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        toast.success("优惠券已创建");
      }
      setEditing(null);
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  async function toggleEnabled(c: CouponItem, enabled: boolean) {
    try {
      await apiRequest(`/api/v1/admin/coupons/${c.id}`, {
        method: "PUT",
        body: JSON.stringify({
          code: c.code,
          title: c.title,
          discount_type: c.discount_type,
          discount_value: c.discount_value,
          min_amount_cny: c.min_amount_cny,
          max_uses: c.max_uses,
          product_id: c.product_id,
          expires_at: c.expires_at || null,
          enabled,
        }),
      });
      toast.success(enabled ? "已启用优惠券" : "已停用优惠券");
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "切换状态失败");
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/v1/admin/coupons/${deleteTarget.id}`, { method: "DELETE" });
      toast.success("优惠券已删除");
      setDeleteTarget(null);
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删除失败");
    } finally {
      setDeleting(false);
    }
  }

  const productNameById = (pid: number) => {
    if (!pid) return "全场通用";
    return products.find((p) => p.id === pid)?.title || `商品 #${pid}`;
  };

  return (
    <div className="space-y-6 pb-8">
      <AdminPageHeader
        title="优惠券与促销活动"
        description="创建固定立减或百分比折扣优惠码，支持最低消费门槛、使用次数上限、指定商品范围与有效期控制"
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={loadAll} disabled={loading}>
              <RefreshCw className={`size-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              刷新
            </Button>
            <Button size="sm" className="h-8 text-xs" onClick={() => setEditing({ ...emptyForm })}>
              <Plus className="size-3.5 mr-1.5" />
              新建优惠券
            </Button>
          </div>
        }
      />

      <DataTableFrame>
        <TableHeader className="bg-muted/30">
          <TableRow className="border-b border-dashed hover:bg-transparent">
            <TableHead className="px-4 text-xs">优惠码 / 名称</TableHead>
            <TableHead className="px-4 text-xs">优惠内容</TableHead>
            <TableHead className="px-4 text-xs">使用门槛与范围</TableHead>
            <TableHead className="px-4 text-xs">已用 / 上限</TableHead>
            <TableHead className="px-4 text-xs">有效期</TableHead>
            <TableHead className="px-4 text-xs">状态</TableHead>
            <TableHead className="sticky right-0 z-20 bg-muted px-4 text-center text-xs w-28 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.08)]">
              操作
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {coupons.length === 0 ? (
            <TableRow>
              <TableCell colSpan={7}>
                <AdminEmptyState
                  icon={Tag}
                  title="暂无优惠券"
                  description="点击右上角「新建优惠券」，如配置 WELCOME10 为新客提供首单立减。"
                />
              </TableCell>
            </TableRow>
          ) : (
            coupons.map((c) => {
              const expired = c.expires_at ? new Date(c.expires_at).getTime() < Date.now() : false;
              const exhausted = c.max_uses > 0 && c.used_count >= c.max_uses;
              return (
                <TableRow key={c.id} className="border-dashed group hover:bg-muted/40">
                  <TableCell className="px-4 py-2.5">
                    <div className="flex items-center gap-1.5">
                      <code className="font-mono text-xs font-semibold text-foreground">{c.code}</code>
                      <button
                        type="button"
                        className="text-muted-foreground hover:text-foreground cursor-pointer"
                        title="复制优惠码"
                        onClick={() => {
                          navigator.clipboard.writeText(c.code);
                          toast.success(`已复制 ${c.code}`);
                        }}
                      >
                        <Copy className="size-3" />
                      </button>
                    </div>
                    {c.title && <div className="text-[11px] text-muted-foreground mt-0.5">{c.title}</div>}
                  </TableCell>
                  <TableCell className="px-4 py-2.5 font-mono text-xs">
                    {c.discount_type === "percent" ? (
                      <Badge variant="secondary" className="font-mono">
                        减 {Number(c.discount_value).toFixed(0)}%（{(10 - Number(c.discount_value) / 10).toFixed(1)} 折）
                      </Badge>
                    ) : (
                      <Badge variant="secondary" className="font-mono">
                        立减 ¥{formatMoney(c.discount_value)}
                      </Badge>
                    )}
                  </TableCell>
                  <TableCell className="px-4 py-2.5 text-xs">
                    <div>{Number(c.min_amount_cny) > 0 ? `满 ¥${formatMoney(c.min_amount_cny)} 可用` : "无门槛"}</div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">{productNameById(c.product_id)}</div>
                  </TableCell>
                  <TableCell className="px-4 py-2.5 font-mono text-xs tabular-nums">
                    {c.used_count} / {c.max_uses > 0 ? c.max_uses : "不限"}
                    {exhausted && (
                      <span className="ml-1.5 text-[10px] text-amber-600 dark:text-amber-400">已领完</span>
                    )}
                  </TableCell>
                  <TableCell className="px-4 py-2.5 text-xs text-muted-foreground font-mono">
                    {c.expires_at ? (
                      <span className={expired ? "text-rose-500" : ""}>
                        {new Date(c.expires_at).toLocaleString()}
                        {expired ? " (已过期)" : ""}
                      </span>
                    ) : (
                      "长期有效"
                    )}
                  </TableCell>
                  <TableCell className="px-4 py-2.5">
                    <div className="flex items-center gap-2">
                      <Switch
                        checked={c.enabled}
                        onCheckedChange={(v) => toggleEnabled(c, v)}
                        aria-label={`切换优惠码 ${c.code} 状态`}
                      />
                      <span className={`text-xs ${c.enabled ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`}>
                        {c.enabled ? "启用" : "停用"}
                      </span>
                    </div>
                  </TableCell>
                  <DataTableActionCell>
                    <div className="inline-flex items-center gap-0.5">
                      <Button size="icon" variant="ghost" className="size-7" title="编辑" onClick={() => openEdit(c)}>
                        <Pencil className="size-3.5" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-7 text-destructive"
                        title="删除"
                        onClick={() => setDeleteTarget(c)}
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </DataTableActionCell>
                </TableRow>
              );
            })
          )}
        </TableBody>
      </DataTableFrame>

      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "编辑优惠券" : "新建优惠券"}</DialogTitle>
            <DialogDescription>
              优惠码将自动转为大写字母，下单页用户输入后实时核验抵扣金额并原子扣减可用次数
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 py-1">
              <div className="space-y-1.5">
                <Label className="text-xs">优惠码 (3–64 位)</Label>
                <Input
                  value={editing.code}
                  onChange={(e) => setEditing({ ...editing, code: e.target.value.toUpperCase() })}
                  placeholder="如 GUAPI10 / VIP88"
                  className="font-mono uppercase"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">活动备注名称</Label>
                <Input
                  value={editing.title}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  placeholder="如：新客首单立减"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">优惠类型</Label>
                <Select
                  value={editing.discount_type}
                  onValueChange={(v) => setEditing({ ...editing, discount_type: v as "fixed" | "percent" })}
                >
                  <SelectTrigger className="w-full h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="fixed">固定立减 (CNY)</SelectItem>
                    <SelectItem value="percent">百分比减免 (%)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">
                  {editing.discount_type === "percent" ? "减免百分比 (如 10 = 9折，上限95)" : "立减金额 (CNY)"}
                </Label>
                <Input
                  type="number"
                  step="0.01"
                  value={editing.discount_value}
                  onChange={(e) => setEditing({ ...editing, discount_value: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">最低消费门槛 (CNY，0=无门槛)</Label>
                <Input
                  type="number"
                  step="0.01"
                  value={editing.min_amount_cny}
                  onChange={(e) => setEditing({ ...editing, min_amount_cny: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">总可用次数 (0=不限次)</Label>
                <Input
                  type="number"
                  min={0}
                  value={editing.max_uses}
                  onChange={(e) => setEditing({ ...editing, max_uses: e.target.value })}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">适用商品范围</Label>
                <Select value={editing.product_id} onValueChange={(v) => setEditing({ ...editing, product_id: v })}>
                  <SelectTrigger className="w-full h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="0">全场通用（所有商品可用）</SelectItem>
                    {products.map((p) => (
                      <SelectItem key={p.id} value={String(p.id)}>
                        仅限：{p.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">过期时间（留空表示长期有效）</Label>
                <Input
                  type="datetime-local"
                  value={editing.expires_at}
                  onChange={(e) => setEditing({ ...editing, expires_at: e.target.value })}
                />
              </div>
              <div className="flex items-center justify-between border rounded-lg px-3 py-2 sm:col-span-2">
                <Label className="text-xs">立即启用该优惠码</Label>
                <Switch checked={editing.enabled} onCheckedChange={(v) => setEditing({ ...editing, enabled: v })} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setEditing(null)}>
              取消
            </Button>
            <Button size="sm" onClick={saveCoupon} disabled={saving}>
              {saving ? "保存中..." : "保存优惠券"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="确认删除优惠券？"
        description={deleteTarget ? `即将删除优惠码 ${deleteTarget.code}，已核销订单的历史记录不受影响。` : undefined}
        confirmText="确认删除"
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
