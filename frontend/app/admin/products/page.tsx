"use client";

import { useEffect, useState, useCallback } from "react";
import { Plus, Pencil, Trash2, Sparkles, RefreshCw, Package } from "lucide-react";
import { toast } from "sonner";
import { apiRequest, Product } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import {
  AdminEmptyState,
  AdminPageHeader,
  StatusBadge,
  cardModeLabel,
  formatMoney,
} from "@/components/admin/ui-kit";

interface OrbitPlan {
  type: string;
  name: string;
  service_code?: string;
  service_fee: string;
}

const emptyProduct: Partial<Product> = {
  title: "",
  subtitle: "",
  slug: "",
  category: "AI 订阅",
  badge_text: "会员充值",
  accent_color: "emerald",
  plan_badge: "Plus",
  service_code: "chatgpt",
  plan_type: "gpt-plus",
  payment_region: "PH",
  seat_configuration: "",
  price_cny: "115.00",
  original_price_cny: "145.00",
  card_mode: "pool_or_create",
  orbit_product_code: "",
  initial_card_amount: "22.00",
  single_use_card: true,
  max_service_fee: "1.00",
  stock_mode: "pool",
  cdk_prefix: "ORB",
  detail_markdown: "",
  notice_markdown: "",
  support_markdown: "",
  show_in_redeem: true,
  enabled: true,
  sort_order: 100,
};

export default function AdminProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [orbitPlans, setOrbitPlans] = useState<OrbitPlan[]>([]);
  const [regions, setRegions] = useState<{ code: string; default: boolean }[]>([]);
  const [editing, setEditing] = useState<Partial<Product> | null>(null);
  const [saving, setSaving] = useState(false);

  const loadProducts = useCallback(async () => {
    try {
      const res = await apiRequest<{ list: Product[] }>("/api/v1/admin/products");
      setProducts(res.list || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载商品失败");
    }
  }, []);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  async function syncOrbitPlans() {
    try {
      const res = await apiRequest<{ plans?: OrbitPlan[] }>(
        "/api/v1/admin/orbit/subscription-plans?service_code=all"
      );
      setOrbitPlans(res.plans || []);
      toast.success(`已同步 ${res.plans?.length || 0} 个可用上游套餐`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "拉取 Orbitcard 套餐失败");
    }
  }

  async function loadRegions(planType: string) {
    if (!planType) return;
    try {
      const res = await apiRequest<{ payment_regions?: { code: string; default: boolean }[] }>(
        `/api/v1/admin/orbit/subscription-regions?plan_type=${encodeURIComponent(planType)}`
      );
      setRegions(res.payment_regions || []);
      toast.success(`已查询到 ${res.payment_regions?.length || 0} 个可用地区`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "查询支付地区失败");
    }
  }

  async function saveProduct() {
    if (!editing) return;
    setSaving(true);
    try {
      const isUpdate = Boolean(editing.id);
      await apiRequest(isUpdate ? `/api/v1/admin/products/${editing.id}` : "/api/v1/admin/products", {
        method: isUpdate ? "PUT" : "POST",
        body: JSON.stringify(editing),
      });
      toast.success(isUpdate ? "商品已更新" : "商品已创建");
      setEditing(null);
      loadProducts();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(id: number) {
    if (!window.confirm("确定删除该商品？")) return;
    await apiRequest(`/api/v1/admin/products/${id}`, { method: "DELETE" });
    toast.success("已删除");
    loadProducts();
  }

  return (
    <div className="space-y-6 pb-8">
      <AdminPageHeader
        title="商品与 Orbitcard 套餐映射"
        description="统一管理商城 SKU 售价、Orbitcard 订阅套餐/支付地区、选卡策略与兑换台档位"
        actions={
          <>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={syncOrbitPlans}>
              <Sparkles className="size-3.5 mr-1.5" />
              同步上游套餐
            </Button>
            <Button size="sm" className="h-8 text-xs" onClick={() => setEditing({ ...emptyProduct })}>
              <Plus className="size-3.5 mr-1.5" />
              新建商品
            </Button>
          </>
        }
      />

      <DataTableFrame>
        <TableHeader className="bg-muted/30">
          <TableRow className="border-b border-dashed hover:bg-transparent">
            <TableHead className="px-4 text-xs">商品标题 / 兑换档位</TableHead>
            <TableHead className="px-4 text-xs">商城售价</TableHead>
            <TableHead className="px-4 text-xs">上游套餐 / 地区</TableHead>
            <TableHead className="px-4 text-xs">选卡策略</TableHead>
            <TableHead className="px-4 text-xs">库存 / 已售</TableHead>
            <TableHead className="px-4 text-xs">状态</TableHead>
            <TableHead className="sticky right-0 bg-muted/30 px-4 text-center text-xs w-24">操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {products.length === 0 ? (
            <TableRow>
              <TableCell colSpan={7}>
                <AdminEmptyState icon={Package} title="暂无商品" description="点击右上角「新建商品」开始上架。" />
              </TableCell>
            </TableRow>
          ) : (
            products.map((p) => (
              <TableRow key={p.id} className="border-dashed group hover:bg-muted/40">
                <TableCell className="px-4 py-3">
                  <div className="text-sm font-medium text-foreground">{p.title}</div>
                  <div className="text-[11px] text-muted-foreground mt-0.5 flex items-center gap-1.5">
                    <span>{p.category}</span>
                    <span>·</span>
                    <span>
                      兑换档位 <code className="font-mono text-foreground">{p.plan_badge || p.plan_type}</code>
                    </span>
                  </div>
                </TableCell>
                <TableCell className="px-4 py-3 font-mono text-xs font-semibold tabular-nums">
                  ¥{formatMoney(p.price_cny)}
                </TableCell>
                <TableCell className="px-4 py-3 text-xs">
                  <div className="font-mono">
                    {p.service_code} / {p.plan_type}
                  </div>
                  <div className="text-[11px] text-muted-foreground">地区：{p.payment_region || "默认"}</div>
                </TableCell>
                <TableCell className="px-4 py-3 text-xs">
                  <Badge variant="outline" className="text-[11px] font-normal">
                    {cardModeLabel(p.card_mode)}
                  </Badge>
                  {p.orbit_product_code && (
                    <div className="text-[11px] text-muted-foreground mt-0.5 font-mono">
                      {p.orbit_product_code} (${p.initial_card_amount})
                    </div>
                  )}
                </TableCell>
                <TableCell className="px-4 py-3 font-mono text-xs tabular-nums">
                  <span>{p.stock_mode === "auto_generate" ? "自动生成" : p.available_stock ?? 0}</span>
                  <span className="text-muted-foreground"> / 已售 {p.sold_count}</span>
                </TableCell>
                <TableCell className="px-4 py-3">
                  <StatusBadge status={p.enabled ? "active" : "void"} label={p.enabled ? "已上架" : "已下架"} />
                </TableCell>
                <DataTableActionCell>
                  <div className="inline-flex items-center gap-0.5">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      title="编辑商品"
                      aria-label={`编辑 ${p.title}`}
                      onClick={() => setEditing({ ...p })}
                    >
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7 text-destructive"
                      title="删除商品"
                      aria-label={`删除 ${p.title}`}
                      onClick={() => handleDelete(p.id)}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </div>
                </DataTableActionCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </DataTableFrame>

      <Dialog open={Boolean(editing)} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "编辑商品" : "新建商品"}</DialogTitle>
            <DialogDescription>服务端下单时严格以此处价格为准，前端无法篡改</DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">商品标题</Label>
                <Input
                  value={editing.title || ""}
                  onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                  placeholder="如：GPT Plus 菲区充值 可囤货"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">副标题</Label>
                <Input
                  value={editing.subtitle || ""}
                  onChange={(e) => setEditing({ ...editing, subtitle: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">URL Slug</Label>
                <Input
                  value={editing.slug || ""}
                  onChange={(e) => setEditing({ ...editing, slug: e.target.value })}
                  placeholder="gpt-plus-ph"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">商城售价 (CNY)</Label>
                <Input
                  value={editing.price_cny || ""}
                  onChange={(e) => setEditing({ ...editing, price_cny: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">兑换台按钮短标签</Label>
                <Input
                  value={editing.plan_badge || ""}
                  onChange={(e) => setEditing({ ...editing, plan_badge: e.target.value })}
                  placeholder="Plus / 10x / 20x / 50x"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">上游服务 (service_code)</Label>
                <Select
                  value={editing.service_code || "chatgpt"}
                  onValueChange={(v) => setEditing({ ...editing, service_code: v })}
                >
                  <SelectTrigger className="w-full h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="chatgpt">ChatGPT (chatgpt)</SelectItem>
                    <SelectItem value="grok">Grok (grok)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs flex items-center justify-between">
                  <span>上游套餐标识 (plan_type)</span>
                  <button
                    type="button"
                    className="text-[11px] text-primary underline cursor-pointer"
                    onClick={() => loadRegions(editing.plan_type || "")}
                  >
                    查可用地区
                  </button>
                </Label>
                {orbitPlans.length > 0 ? (
                  <Select
                    value={editing.plan_type || ""}
                    onValueChange={(v) => setEditing({ ...editing, plan_type: v })}
                  >
                    <SelectTrigger className="w-full h-9 text-xs">
                      <SelectValue placeholder="选择套餐" />
                    </SelectTrigger>
                    <SelectContent>
                      {orbitPlans.map((pl) => (
                        <SelectItem key={pl.type} value={pl.type}>
                          {pl.type} ({pl.name} · ${pl.service_fee})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    value={editing.plan_type || ""}
                    onChange={(e) => setEditing({ ...editing, plan_type: e.target.value })}
                    placeholder="gpt-plus"
                  />
                )}
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">支付地区 (payment_region)</Label>
                {regions.length > 0 ? (
                  <Select
                    value={editing.payment_region || "__default"}
                    onValueChange={(v) => setEditing({ ...editing, payment_region: v === "__default" ? "" : v })}
                  >
                    <SelectTrigger className="w-full h-9 text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="__default">默认地区</SelectItem>
                      {regions.map((r) => (
                        <SelectItem key={r.code} value={r.code}>
                          {r.code} {r.default ? "(推荐)" : ""}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    value={editing.payment_region || ""}
                    onChange={(e) => setEditing({ ...editing, payment_region: e.target.value })}
                    placeholder="PH / US（留空默认）"
                  />
                )}
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">选卡模式 (card_mode)</Label>
                <Select
                  value={editing.card_mode || "pool_or_create"}
                  onValueChange={(v) => setEditing({ ...editing, card_mode: v })}
                >
                  <SelectTrigger className="w-full h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pool_or_create">卡池优先 · 不足自动开卡</SelectItem>
                    <SelectItem value="pool_only">仅从卡池分配</SelectItem>
                    <SelectItem value="create_only">每次实时一卡一充</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">自动开卡产品码 (orbit_product_code)</Label>
                <Input
                  value={editing.orbit_product_code || ""}
                  onChange={(e) => setEditing({ ...editing, orbit_product_code: e.target.value })}
                  placeholder="如 YK537SAVE"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">自动开卡首充金额 (USD)</Label>
                <Input
                  value={editing.initial_card_amount || ""}
                  onChange={(e) => setEditing({ ...editing, initial_card_amount: e.target.value })}
                  placeholder="22.00"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">最高可接受服务费 (USDT)</Label>
                <Input
                  value={editing.max_service_fee || ""}
                  onChange={(e) => setEditing({ ...editing, max_service_fee: e.target.value })}
                  placeholder="1.00"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">CDK 库存模式</Label>
                <Select
                  value={editing.stock_mode || "pool"}
                  onValueChange={(v) => setEditing({ ...editing, stock_mode: v })}
                >
                  <SelectTrigger className="w-full h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="pool">预生成 CDK 库存池</SelectItem>
                    <SelectItem value="auto_generate">支付成功自动生成 CDK</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center justify-between border rounded-lg px-3 py-2">
                <Label className="text-xs">上架商城</Label>
                <Switch checked={Boolean(editing.enabled)} onCheckedChange={(v) => setEditing({ ...editing, enabled: v })} />
              </div>
              <div className="flex items-center justify-between border rounded-lg px-3 py-2">
                <Label className="text-xs">显示在兑换台</Label>
                <Switch
                  checked={Boolean(editing.show_in_redeem)}
                  onCheckedChange={(v) => setEditing({ ...editing, show_in_redeem: v })}
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">商品详情说明 (Markdown)</Label>
                <Textarea
                  rows={3}
                  value={editing.detail_markdown || ""}
                  onChange={(e) => setEditing({ ...editing, detail_markdown: e.target.value })}
                />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setEditing(null)}>取消</Button>
            <Button size="sm" onClick={saveProduct} disabled={saving}>
              <RefreshCw className={`size-3.5 mr-1.5 ${saving ? "animate-spin" : "hidden"}`} />
              保存商品
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
