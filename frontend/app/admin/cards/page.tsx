"use client";

import { useEffect, useState, useCallback } from "react";
import {
  CreditCard,
  Plus,
  RefreshCw,
  Eye,
  Lock,
  Unlock,
  Trash2,
  ArrowDownToLine,
  ArrowUpFromLine,
  Database,
  ShieldAlert,
  Search,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  MapPin,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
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
  ConfirmDialog,
  CREDIT_TABS_LIST,
  CREDIT_TAB_TRIGGER,
  StatusBadge,
} from "@/components/admin/ui-kit";

interface OrbitCardRow {
  card_id?: number;
  id?: number;
  card_number_masked?: string;
  masked_card_number?: string;
  card_number?: string;
  bin?: string;
  product_code?: string;
  card_type?: string;
  status?: string;
  available_amount?: string;
  available_balance?: string;
  balance?: string;
  min_retained_balance?: string;
  currency?: string;
  created_at?: string;
}

interface BillingAddress {
  address_line_one?: string;
  address_line_two?: string;
  city?: string;
  state?: string;
  post_code?: string;
  country?: string;
}

interface OrbitCardDetail {
  card_id?: number;
  id?: number;
  card_number?: string;
  card_number_masked?: string;
  masked_card_number?: string;
  expire?: string;
  cvv?: string;
  bin?: string;
  product_code?: string;
  card_type?: string;
  status?: string;
  available_amount?: string;
  available_balance?: string;
  balance?: string;
  min_retained_balance?: string;
  currency?: string;
  first_name?: string;
  last_name?: string;
  billing_address?: BillingAddress;
  created_at?: string;
  updated_at?: string;
  [key: string]: unknown;
}

function formatCardAmount(val?: string | number): string {
  if (val === undefined || val === null || val === "") return "-";
  const num = Number(val);
  if (Number.isNaN(num)) return String(val);
  return num.toFixed(2);
}

function formatCardNumberGroups(raw?: string): string {
  if (!raw) return "••••  ••••  ••••  ••••";
  const cleaned = raw.replace(/\s+/g, "");
  return cleaned.replace(/(.{4})/g, "$1  ").trim();
}

function detectCardNetwork(binOrNumber?: string): "VISA" | "MASTERCARD" | "CARD" {
  const s = (binOrNumber || "").trim();
  if (s.startsWith("4")) return "VISA";
  if (s.startsWith("5") || s.startsWith("2")) return "MASTERCARD";
  return "CARD";
}

function formatDateTime(iso?: string): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

interface CardPoolItem {
  id: number;
  orbit_card_id: number;
  product_code: string;
  masked_card_no: string;
  status: string;
  single_use: boolean;
  usage_count: number;
  max_usage: number;
  locked_by_order_no: string;
  note: string;
}

interface CardOpenOrder {
  id: number;
  local_order_no: string;
  orbit_order_no: string;
  orbit_card_id: number;
  product_code: string;
  amount: string;
  status: string;
  completed: boolean;
  attempts: number;
  last_error: string;
  created_at: string;
}

interface GPTPlanPrice {
  id: string;
  name: string;
  price: string;
  currency: string;
  source?: string;
}

interface OrbitProductCode {
  product_code: string;
  bin: string;
  network: string;
  issuing_area: string;
  remaining_open_card_num: number;
  open_card_inventory_mode?: string;
  min_initial_amount: string;
  min_retained_balance: string;
  open_card_fee?: string;
  gpt_plan_prices?: GPTPlanPrice[];
}

export default function AdminCardsPage() {
  const [orbitCards, setOrbitCards] = useState<OrbitCardRow[]>([]);
  const [orbitTotal, setOrbitTotal] = useState(0);
  const [orbitPage, setOrbitPage] = useState(1);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [loading, setLoading] = useState(false);

  const [poolItems, setPoolItems] = useState<CardPoolItem[]>([]);
  const [openOrders, setOpenOrders] = useState<CardOpenOrder[]>([]);

  // Open Card Dialog
  const [openCardDialog, setOpenCardDialog] = useState(false);
  const [orbitProducts, setOrbitProducts] = useState<OrbitProductCode[]>([]);
  const [newProductCode, setNewProductCode] = useState("");
  const [newAmount, setNewAmount] = useState("20.00");
  const [newMaxUsage, setNewMaxUsage] = useState("3");
  const [newNote, setNewNote] = useState("");
  const [opening, setOpening] = useState(false);

  // Manual Add / Edit Pool Dialog
  const [poolDialog, setPoolDialog] = useState(false);
  const [editingPoolId, setEditingPoolId] = useState<number | null>(null);
  const [poolCardId, setPoolCardId] = useState("");
  const [poolProdCode, setPoolProdCode] = useState("");
  const [poolMasked, setPoolMasked] = useState("");
  const [poolMaxUsage, setPoolMaxUsage] = useState("3");
  const [poolNote, setPoolNote] = useState("");

  // Card Detail / Fund Dialog
  const [detailDialog, setDetailDialog] = useState<{
    open: boolean;
    cardId: number;
    data: OrbitCardDetail | null;
    sensitive: boolean;
  }>({
    open: false,
    cardId: 0,
    data: null,
    sensitive: false,
  });
  const [fundDialog, setFundDialog] = useState<{
    open: boolean;
    cardId: number;
    action: "recharge" | "refund";
    amount: string;
  }>({
    open: false,
    cardId: 0,
    action: "recharge",
    amount: "20.00",
  });
  const [deleteCardId, setDeleteCardId] = useState<number | null>(null);
  const [deletingCard, setDeletingCard] = useState(false);

  const loadOrbitCards = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(orbitPage),
        page_size: "20",
      });
      if (search.trim()) qs.set("search", search.trim());
      if (statusFilter !== "all") qs.set("status", statusFilter);
      const res = await apiRequest<{ list?: OrbitCardRow[]; total?: number }>(
        `/api/v1/admin/orbit/cards?${qs.toString()}`
      );
      setOrbitCards(res.list || []);
      setOrbitTotal(res.total || 0);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "查询卡列表失败");
    } finally {
      setLoading(false);
    }
  }, [orbitPage, search, statusFilter]);

  const loadPool = useCallback(async () => {
    try {
      const res = await apiRequest<{ pool: CardPoolItem[]; open_orders: CardOpenOrder[] }>(
        "/api/v1/admin/card-pool"
      );
      setPoolItems(res.pool || []);
      setOpenOrders(res.open_orders || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadOrbitCards();
    loadPool();
  }, [loadOrbitCards, loadPool]);

  async function openNewCardModal() {
    setOpenCardDialog(true);
    try {
      const res = await apiRequest<{ list: OrbitProductCode[] }>("/api/v1/admin/orbit/products");
      setOrbitProducts(res.list || []);
      if (res.list?.length && !newProductCode) {
        setNewProductCode(res.list[0].product_code);
        if (res.list[0].min_initial_amount) {
          setNewAmount(res.list[0].min_initial_amount);
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "获取卡产品码失败");
    }
  }

  async function submitOpenCard() {
    if (!newProductCode.trim() || !newAmount.trim()) {
      toast.error("请填写产品码和首充金额");
      return;
    }
    const maxUse = Math.max(1, Number(newMaxUsage) || 3);
    setOpening(true);
    try {
      const res = await apiRequest<CardOpenOrder>("/api/v1/admin/orbit/cards", {
        method: "POST",
        body: JSON.stringify({
          product_code: newProductCode.trim(),
          amount: newAmount.trim(),
          single_use: maxUse === 1,
          max_usage: maxUse,
          note: newNote.trim(),
        }),
      });
      if (res.status === "success") {
        toast.success(`开卡成功！卡 ID：${res.orbit_card_id}（已自动入池，上限 ${maxUse} 次）`);
      } else {
        toast.info(`已提交异步开卡单 ${res.local_order_no}，后台 Worker 正在对账`);
      }
      setOpenCardDialog(false);
      loadOrbitCards();
      loadPool();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "开卡失败");
    } finally {
      setOpening(false);
    }
  }

  async function viewCardDetail(cardId: number, revealSensitive = false) {
    try {
      const data = await apiRequest<OrbitCardDetail>(
        `/api/v1/admin/orbit/cards/${cardId}/detail`,
        {
          method: "POST",
          body: JSON.stringify({ reveal_sensitive: revealSensitive }),
        }
      );
      setDetailDialog({ open: true, cardId, data, sensitive: revealSensitive });
      if (revealSensitive) {
        toast.warning("已记录敏感卡密审计日志，关闭窗口后自动清除");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "查询卡详情失败");
    }
  }

  async function handleFreeze(cardId: number, targetStatus: "ACTIVE" | "CANCELLED") {
    try {
      await apiRequest(`/api/v1/admin/orbit/cards/${cardId}/freeze`, {
        method: "POST",
        body: JSON.stringify({ status: targetStatus }),
      });
      toast.success(targetStatus === "CANCELLED" ? "已冻结卡片" : "已解冻卡片");
      loadOrbitCards();
      loadPool();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败");
    }
  }

  async function confirmDeleteCard() {
    if (!deleteCardId) return;
    setDeletingCard(true);
    try {
      await apiRequest(`/api/v1/admin/orbit/cards/${deleteCardId}/delete`, { method: "POST" });
      toast.success("已提交删卡申请");
      setDeleteCardId(null);
      loadOrbitCards();
      loadPool();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删卡失败");
    } finally {
      setDeletingCard(false);
    }
  }

  async function submitFund() {
    try {
      await apiRequest(`/api/v1/admin/orbit/cards/${fundDialog.cardId}/${fundDialog.action}`, {
        method: "POST",
        body: JSON.stringify({ amount: fundDialog.amount.trim() }),
      });
      toast.success(fundDialog.action === "recharge" ? "充值请求已提交" : "退款请求已提交");
      setFundDialog((prev) => ({ ...prev, open: false }));
      loadOrbitCards();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "资金操作失败");
    }
  }

  async function quickAddPool(card: OrbitCardRow) {
    const cid = card.card_id || card.id || 0;
    if (!cid) return;
    try {
      await apiRequest("/api/v1/admin/card-pool", {
        method: "POST",
        body: JSON.stringify({
          orbit_card_id: cid,
          product_code: card.product_code || "",
          masked_card_no: card.card_number_masked || card.masked_card_number || card.card_number || "",
          single_use: false,
          max_usage: 3,
          note: "从卡列表一键入池（默认一卡3充）",
        }),
      });
      toast.success(`卡 #${cid} 已加入卡池（默认一卡 3 充，可在卡池页随时调整）`);
      loadPool();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "入池失败");
    }
  }

  function openAddPoolModal() {
    setEditingPoolId(null);
    setPoolCardId("");
    setPoolProdCode("");
    setPoolMasked("");
    setPoolMaxUsage("3");
    setPoolNote("");
    setPoolDialog(true);
  }

  function openEditPoolModal(item: CardPoolItem) {
    setEditingPoolId(item.id);
    setPoolCardId(String(item.orbit_card_id));
    setPoolProdCode(item.product_code || "");
    setPoolMasked(item.masked_card_no || "");
    setPoolMaxUsage(String(item.max_usage || 3));
    setPoolNote(item.note || "");
    setPoolDialog(true);
  }

  async function submitManualPool() {
    const maxUse = Math.max(1, Number(poolMaxUsage) || 3);
    if (editingPoolId) {
      try {
        await apiRequest(`/api/v1/admin/card-pool/${editingPoolId}`, {
          method: "PUT",
          body: JSON.stringify({
            product_code: poolProdCode.trim(),
            masked_card_no: poolMasked.trim(),
            max_usage: maxUse,
            note: poolNote.trim(),
          }),
        });
        toast.success(`已更新卡池配置（上限一卡 ${maxUse} 充）`);
        setPoolDialog(false);
        setEditingPoolId(null);
        loadPool();
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "更新失败");
      }
      return;
    }
    const cid = Number(poolCardId);
    if (!cid || cid <= 0) {
      toast.error("请输入有效的 Orbitcard 数字卡 ID");
      return;
    }
    try {
      await apiRequest("/api/v1/admin/card-pool", {
        method: "POST",
        body: JSON.stringify({
          orbit_card_id: cid,
          product_code: poolProdCode.trim(),
          masked_card_no: poolMasked.trim(),
          single_use: maxUse === 1,
          max_usage: maxUse,
          note: poolNote.trim(),
        }),
      });
      toast.success(`已加入本地卡池（上限一卡 ${maxUse} 充）`);
      setPoolDialog(false);
      setPoolCardId("");
      loadPool();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "添加失败");
    }
  }

  async function removePoolItem(id: number) {
    await apiRequest(`/api/v1/admin/card-pool/${id}`, { method: "DELETE" });
    toast.success("已移出卡池");
    loadPool();
  }

  return (
    <div className="space-y-6 pb-8">
      <AdminPageHeader
        title="卡列表与自动化卡池"
        description="实时管理 Orbitcard 虚拟卡（开卡、审计查卡密、充退、冻解、删卡）以及 CDK 自动兑换专用卡池"
        actions={
          <>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={openAddPoolModal}>
              <Database className="size-3.5 mr-1.5" />
              手动入池
            </Button>
            <Button size="sm" className="h-8 text-xs" onClick={openNewCardModal}>
              <Plus className="size-3.5 mr-1.5" />
              申请新卡
            </Button>
          </>
        }
      />

      <Tabs defaultValue="orbit" className="space-y-5">
        <TabsList className={CREDIT_TABS_LIST}>
          <TabsTrigger value="orbit" className={CREDIT_TAB_TRIGGER}>
            Orbitcard 卡列表 ({orbitTotal})
          </TabsTrigger>
          <TabsTrigger value="pool" className={CREDIT_TAB_TRIGGER}>
            本地自动化卡池 ({poolItems.length})
          </TabsTrigger>
          <TabsTrigger value="open_orders" className={CREDIT_TAB_TRIGGER}>
            异步开卡对账单 ({openOrders.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="orbit" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-full sm:w-64">
              <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
              <Input
                placeholder="搜索卡号 / 备注..."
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
                <SelectItem value="ACTIVE">正常 (ACTIVE)</SelectItem>
                <SelectItem value="CANCELLED">冻结 (CANCELLED)</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={loadOrbitCards} disabled={loading}>
              <RefreshCw className={`size-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              查询
            </Button>
          </div>

          <DataTableFrame>
            <TableHeader className="bg-muted/30">
              <TableRow className="border-b border-dashed hover:bg-transparent">
                <TableHead className="px-4 text-xs">卡 ID</TableHead>
                <TableHead className="px-4 text-xs">脱敏卡号</TableHead>
                <TableHead className="px-4 text-xs">产品码</TableHead>
                <TableHead className="px-4 text-xs">状态</TableHead>
                <TableHead className="px-4 text-xs">可用余额</TableHead>
                <TableHead className="px-4 text-xs">创建时间</TableHead>
                <TableHead className="sticky right-0 bg-muted/30 px-4 text-center text-xs w-48">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {orbitCards.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7}>
                    <AdminEmptyState
                      icon={CreditCard}
                      title="暂无 Orbitcard 卡片记录"
                      description="在服务端 backend/.env 配置 ORBITCARD_API_KEY 与 ORBITCARD_API_SECRET（需 cards:read 权限）后，即可同步名下所有虚拟卡。"
                    />
                  </TableCell>
                </TableRow>
              ) : (
                orbitCards.map((c, idx) => {
                  const cid = c.card_id || c.id || idx;
                  const maskedNo = c.card_number_masked || c.masked_card_number || c.card_number || "-";
                  const avail = c.available_amount ?? c.available_balance ?? c.balance;
                  return (
                    <TableRow key={cid} className="border-dashed group hover:bg-muted/40">
                      <TableCell className="px-4 py-2.5 font-mono text-xs font-medium">#{cid}</TableCell>
                      <TableCell className="px-4 py-2.5 font-mono text-xs">
                        {maskedNo}
                      </TableCell>
                      <TableCell className="px-4 py-2.5 font-mono text-xs">{c.product_code || "-"}</TableCell>
                      <TableCell className="px-4 py-2.5">
                        <StatusBadge status={c.status} />
                      </TableCell>
                      <TableCell className="px-4 py-2.5 font-mono text-xs font-semibold tabular-nums">
                        {avail !== undefined ? `$${formatCardAmount(avail)}` : "-"}{" "}
                        {c.currency || (avail !== undefined ? "USD" : "")}
                      </TableCell>
                      <TableCell className="px-4 py-2.5 text-xs text-muted-foreground font-mono">
                        {formatDateTime(c.created_at)}
                      </TableCell>
                      <DataTableActionCell className="px-3">
                        <div className="inline-flex items-center gap-0.5">
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-7"
                            title="查看卡详情"
                            aria-label={`查看卡 #${cid} 详情`}
                            onClick={() => viewCardDetail(cid, false)}
                          >
                            <Eye className="size-3.5" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-7"
                            title="卡充值"
                            aria-label={`给卡 #${cid} 充值`}
                            onClick={() => setFundDialog({ open: true, cardId: cid, action: "recharge", amount: "20.00" })}
                          >
                            <ArrowDownToLine className="size-3.5 text-emerald-600" />
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-7"
                            title="卡退款"
                            aria-label={`从卡 #${cid} 退款`}
                            onClick={() => setFundDialog({ open: true, cardId: cid, action: "refund", amount: "10.00" })}
                          >
                            <ArrowUpFromLine className="size-3.5 text-amber-600" />
                          </Button>
                          {c.status === "ACTIVE" ? (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="size-7"
                              title="冻结卡片"
                              aria-label={`冻结卡 #${cid}`}
                              onClick={() => handleFreeze(cid, "CANCELLED")}
                            >
                              <Lock className="size-3.5" />
                            </Button>
                          ) : (
                            <Button
                              size="icon"
                              variant="ghost"
                              className="size-7"
                              title="解冻卡片"
                              aria-label={`解冻卡 #${cid}`}
                              onClick={() => handleFreeze(cid, "ACTIVE")}
                            >
                              <Unlock className="size-3.5" />
                            </Button>
                          )}
                          <Button size="sm" variant="outline" className="h-6 text-[11px] px-2 mx-1" onClick={() => quickAddPool(c)}>
                            入池
                          </Button>
                          <Button
                            size="icon"
                            variant="ghost"
                            className="size-7 text-destructive"
                            title="删除卡片"
                            aria-label={`删除卡 #${cid}`}
                            onClick={() => setDeleteCardId(cid)}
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

          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span>共 {orbitTotal} 张卡片</span>
            <div className="flex items-center gap-1.5">
              <Button
                variant="outline"
                size="icon"
                className="size-8"
                aria-label="上一页"
                disabled={orbitPage <= 1}
                onClick={() => setOrbitPage((p) => p - 1)}
              >
                <ChevronLeft className="size-3.5" />
              </Button>
              <span className="min-w-10 text-center tabular-nums">第 {orbitPage} 页</span>
              <Button
                variant="outline"
                size="icon"
                className="size-8"
                aria-label="下一页"
                disabled={orbitCards.length < 20}
                onClick={() => setOrbitPage((p) => p + 1)}
              >
                <ChevronRight className="size-3.5" />
              </Button>
            </div>
          </div>
        </TabsContent>

        <TabsContent value="pool" className="space-y-4">
          <DataTableFrame>
            <TableHeader className="bg-muted/30">
              <TableRow className="border-b border-dashed hover:bg-transparent">
                <TableHead className="px-4 text-xs">Orbitcard 卡 ID</TableHead>
                <TableHead className="px-4 text-xs">产品码</TableHead>
                <TableHead className="px-4 text-xs">脱敏卡号</TableHead>
                <TableHead className="px-4 text-xs">使用模式</TableHead>
                <TableHead className="px-4 text-xs">已用 / 上限</TableHead>
                <TableHead className="px-4 text-xs">状态</TableHead>
                <TableHead className="px-4 text-xs">锁定订单</TableHead>
                <TableHead className="sticky right-0 bg-muted/30 px-4 text-center text-xs w-32">操作</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {poolItems.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={8}>
                    <AdminEmptyState
                      icon={Database}
                      title="自动化卡池为空"
                      description="用户兑换 CDK 时将优先从此池中按行锁自动取卡；也可在商品配置中启用不足时自动开卡。"
                      action={
                        <Button size="sm" variant="outline" className="h-8 text-xs" onClick={openAddPoolModal}>
                          手动添加卡 ID 入池
                        </Button>
                      }
                    />
                  </TableCell>
                </TableRow>
              ) : (
                poolItems.map((item) => (
                  <TableRow key={item.id} className="border-dashed group hover:bg-muted/40">
                    <TableCell className="px-4 py-2.5 font-mono text-xs font-medium">#{item.orbit_card_id}</TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs">{item.product_code || "通用卡"}</TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs">{item.masked_card_no || "-"}</TableCell>
                    <TableCell className="px-4 py-2.5 text-xs">
                      {item.max_usage === 1 ? "一卡一充" : `一卡 ${item.max_usage} 充`}
                    </TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs tabular-nums">
                      {item.usage_count} / {item.max_usage}
                    </TableCell>
                    <TableCell className="px-4 py-2.5">
                      <StatusBadge status={item.status} />
                    </TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs text-muted-foreground">
                      {item.locked_by_order_no || "-"}
                    </TableCell>
                    <DataTableActionCell>
                      <div className="inline-flex items-center gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-7 text-xs px-2"
                          onClick={() => openEditPoolModal(item)}
                        >
                          调整
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="text-destructive h-7 text-xs px-2"
                          onClick={() => removePoolItem(item.id)}
                        >
                          移出
                        </Button>
                      </div>
                    </DataTableActionCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </DataTableFrame>
        </TabsContent>

        <TabsContent value="open_orders" className="space-y-4">
          <DataTableFrame>
            <TableHeader className="bg-muted/30">
              <TableRow className="border-b border-dashed hover:bg-transparent">
                <TableHead className="px-4 text-xs">本地单号</TableHead>
                <TableHead className="px-4 text-xs">Orbitcard 订单号</TableHead>
                <TableHead className="px-4 text-xs">产品码 / 首充</TableHead>
                <TableHead className="px-4 text-xs">生成卡 ID</TableHead>
                <TableHead className="px-4 text-xs">状态</TableHead>
                <TableHead className="px-4 text-xs">轮询次数</TableHead>
                <TableHead className="px-4 text-xs">备注 / 异常</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {openOrders.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7}>
                    <AdminEmptyState
                      icon={Clock}
                      title="暂无异步开卡对账单"
                      description="每笔 createCard 请求都会在发单前持久化 Idempotency-Key 与原始 JSON，后台 Worker 持续跟踪至终态。"
                    />
                  </TableCell>
                </TableRow>
              ) : (
                openOrders.map((o) => (
                  <TableRow key={o.id} className="border-dashed hover:bg-muted/40">
                    <TableCell className="px-4 py-2.5 font-mono text-xs">{o.local_order_no}</TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs">{o.orbit_order_no || "-"}</TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs">
                      {o.product_code} / ${o.amount}
                    </TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs">
                      {o.orbit_card_id > 0 ? `#${o.orbit_card_id}` : "-"}
                    </TableCell>
                    <TableCell className="px-4 py-2.5">
                      <StatusBadge status={o.status} />
                    </TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs">{o.attempts}</TableCell>
                    <TableCell className="px-4 py-2.5 text-xs text-muted-foreground max-w-xs truncate">
                      {o.last_error || "-"}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </DataTableFrame>
        </TabsContent>
      </Tabs>

      {/* Open Card Modal */}
      <Dialog open={openCardDialog} onOpenChange={setOpenCardDialog}>
        <DialogContent className="sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CreditCard className="size-4 text-primary" />
              申请 Orbitcard 新卡
            </DialogTitle>
            <DialogDescription>
              先持久化幂等键再提交开卡，异步未完成时由后台 Worker 自动重查并入池
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label className="text-xs">储值卡产品码 (product_code)</Label>
              {orbitProducts.length > 0 ? (
                <Select
                  value={newProductCode}
                  onValueChange={(val) => {
                    setNewProductCode(val);
                    const picked = orbitProducts.find((p) => p.product_code === val);
                    if (picked?.min_initial_amount) {
                      setNewAmount(picked.min_initial_amount);
                    }
                  }}
                >
                  <SelectTrigger className="w-full h-9 text-xs">
                    <SelectValue placeholder="选择产品码" />
                  </SelectTrigger>
                  <SelectContent>
                    {orbitProducts.map((p) => (
                      <SelectItem key={p.product_code} value={p.product_code}>
                        {p.product_code} · BIN {p.bin} · {p.network} · 最低首充 ${Number(p.min_initial_amount || 0).toFixed(0)} · 最低留存 ${Number(p.min_retained_balance || 0).toFixed(2)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              ) : (
                <Input value={newProductCode} onChange={(e) => setNewProductCode(e.target.value)} placeholder="如 YK537SAVE" />
              )}
            </div>

            {(() => {
              const selectedProd = orbitProducts.find((p) => p.product_code === newProductCode);
              if (!selectedProd) return null;
              return (
                <div className="rounded-xl border border-border/70 bg-muted/30 p-3.5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-border/50">
                    <div className="font-medium text-foreground">
                      {selectedProd.network} · {selectedProd.issuing_area} · BIN{" "}
                      <span className="font-mono">{selectedProd.bin}</span>
                    </div>
                    <span className="text-[11px] text-muted-foreground">
                      余量：
                      <span className="font-mono font-semibold text-foreground">
                        {selectedProd.open_card_inventory_mode === "provider_validated"
                          ? "上游实时校验"
                          : selectedProd.remaining_open_card_num}
                      </span>
                    </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2.5">
                    <div className="rounded-lg bg-background border border-border/60 px-2.5 py-2">
                      <div className="text-[11px] text-muted-foreground">最低首充</div>
                      <div className="font-mono text-sm font-semibold mt-0.5">
                        ${Number(selectedProd.min_initial_amount || 0).toFixed(2)}
                      </div>
                    </div>
                    <div className="rounded-lg bg-background border border-border/60 px-2.5 py-2">
                      <div className="text-[11px] text-muted-foreground">最低卡内留存</div>
                      <div className="font-mono text-sm font-semibold mt-0.5 text-amber-600 dark:text-amber-400">
                        ${Number(selectedProd.min_retained_balance || 0).toFixed(2)}
                      </div>
                    </div>
                    <div className="rounded-lg bg-background border border-border/60 px-2.5 py-2">
                      <div className="text-[11px] text-muted-foreground">开卡费</div>
                      <div className="font-mono text-sm font-semibold mt-0.5">
                        {selectedProd.open_card_fee ? (
                          `$${Number(selectedProd.open_card_fee).toFixed(2)}`
                        ) : (
                          <span className="text-[11px] font-sans font-normal text-muted-foreground">
                            下单后返回
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {!selectedProd.open_card_fee && (
                    <div className="text-[11px] text-muted-foreground">
                      注：Orbitcard <code className="font-mono">getProductCode</code> 接口暂未返回开卡费字段，实际开卡费与扣款总额以下单返回结果为准。
                    </div>
                  )}

                  {selectedProd.gpt_plan_prices && selectedProd.gpt_plan_prices.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      <div className="text-[11px] text-muted-foreground">
                        该卡段 GPT 套餐参考实扣（点击可快速填入建议首充金额）：
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {selectedProd.gpt_plan_prices.map((gp) => {
                          const suggested = Math.max(
                            Number(selectedProd.min_initial_amount || 0),
                            Math.ceil(Number(gp.price || 0) + Number(selectedProd.min_retained_balance || 0) + 1)
                          ).toFixed(2);
                          return (
                            <button
                              key={gp.id}
                              type="button"
                              onClick={() => setNewAmount(suggested)}
                              className="px-2.5 py-1 rounded-md bg-background border border-border/70 hover:border-primary/60 text-[11px] transition-colors cursor-pointer"
                              title={`点击填入建议首充 $${suggested}（含留存与缓冲）`}
                            >
                              <span className="font-medium">{gp.name}</span>{" "}
                              <span className="font-mono text-emerald-600 dark:text-emerald-400">
                                ${gp.price}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              );
            })()}

            <div className="space-y-1.5">
              <Label className="text-xs">首充金额 (十进制字符串)</Label>
              <Input value={newAmount} onChange={(e) => setNewAmount(e.target.value)} placeholder="25.00" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">入池最大充值次数（默认一卡 3 充）</Label>
              <Input
                type="number"
                min={1}
                max={999}
                value={newMaxUsage}
                onChange={(e) => setNewMaxUsage(e.target.value)}
                placeholder="3"
              />
              <div className="flex flex-wrap gap-1.5">
                {[1, 3, 5, 10].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setNewMaxUsage(String(preset))}
                    className={`px-2.5 py-0.5 rounded-md text-[11px] font-mono border transition-colors cursor-pointer ${
                      Number(newMaxUsage) === preset
                        ? "border-primary bg-primary/10 text-primary font-semibold"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {preset === 1 ? "一卡 1 充" : preset === 3 ? "一卡 3 充 (默认)" : `一卡 ${preset} 充`}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">备注</Label>
              <Input value={newNote} onChange={(e) => setNewNote(e.target.value)} placeholder="可选备注" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setOpenCardDialog(false)}>
              取消
            </Button>
            <Button size="sm" onClick={submitOpenCard} disabled={opening}>
              {opening ? "正在提交开卡..." : "确认申请开卡"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Manual Pool Add / Edit Modal */}
      <Dialog
        open={poolDialog}
        onOpenChange={(open) => {
          setPoolDialog(open);
          if (!open) setEditingPoolId(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editingPoolId ? `调整卡池配置 #${poolCardId}` : "手动将已有卡加入卡池"}</DialogTitle>
            <DialogDescription>
              {editingPoolId
                ? "调大最大充值次数后，若原状态为已耗尽将自动恢复为可用"
                : "填写 Orbitcard 平台数字卡 ID（非 16 位卡号），默认一卡三充"}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Orbitcard 卡 ID</Label>
              <Input
                value={poolCardId}
                onChange={(e) => setPoolCardId(e.target.value)}
                disabled={Boolean(editingPoolId)}
                placeholder="如 21228157"
              />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">卡产品码（可选，用于按商品匹配）</Label>
              <Input value={poolProdCode} onChange={(e) => setPoolProdCode(e.target.value)} placeholder="如 OC446619，留空表示通用卡" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">脱敏卡号（仅用于展示）</Label>
              <Input value={poolMasked} onChange={(e) => setPoolMasked(e.target.value)} placeholder="446619******4204" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">每卡最大充值次数（默认 3 次）</Label>
              <Input
                type="number"
                min={1}
                max={999}
                value={poolMaxUsage}
                onChange={(e) => setPoolMaxUsage(e.target.value)}
              />
              <div className="flex flex-wrap gap-1.5">
                {[1, 3, 5, 10].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setPoolMaxUsage(String(preset))}
                    className={`px-2.5 py-0.5 rounded-md text-[11px] font-mono border transition-colors cursor-pointer ${
                      Number(poolMaxUsage) === preset
                        ? "border-primary bg-primary/10 text-primary font-semibold"
                        : "border-border bg-background text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {preset === 1 ? "一卡 1 充" : preset === 3 ? "一卡 3 充 (默认)" : `一卡 ${preset} 充`}
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">备注</Label>
              <Input value={poolNote} onChange={(e) => setPoolNote(e.target.value)} placeholder="可选备注" />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setPoolDialog(false)}>取消</Button>
            <Button size="sm" onClick={submitManualPool}>
              {editingPoolId ? "保存调整" : "加入卡池"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Card Detail Modal (Visual Bank Card Presentation) */}
      <Dialog
        open={detailDialog.open}
        onOpenChange={(open) => setDetailDialog((prev) => ({ ...prev, open, data: open ? prev.data : null }))}
      >
        <DialogContent className="sm:max-w-xl max-h-[92vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CreditCard className="size-4 text-primary" />
              虚拟卡信息 #{detailDialog.cardId}
            </DialogTitle>
            <DialogDescription>
              默认脱敏展示；点击「审计查看完整卡密」后将展示明文卡号、CVV 与有效期（记入安全审计日志）
            </DialogDescription>
          </DialogHeader>

          {(() => {
            const d = detailDialog.data;
            if (!d) return null;
            const fullNumber = d.card_number;
            const maskedNumber = d.card_number_masked || d.masked_card_number;
            const displayNumber = detailDialog.sensitive && fullNumber ? fullNumber : maskedNumber;
            const network = detectCardNetwork(d.bin || displayNumber);
            const avail = d.available_amount ?? d.available_balance ?? d.balance;
            const minRetained = d.min_retained_balance;
            const holderName = [d.first_name, d.last_name].filter(Boolean).join(" ").trim();
            const addr = d.billing_address;
            const fullAddress = addr
              ? [addr.address_line_one, addr.address_line_two, addr.city, addr.state, addr.post_code, addr.country]
                  .filter(Boolean)
                  .join(", ")
              : "";

            const copyText = (val: string | undefined, label: string) => {
              if (!val) return;
              navigator.clipboard.writeText(val);
              toast.success(`已复制${label}`);
            };

            return (
              <div className="space-y-4">
                {/* Realistic Metallic Virtual Bank Card */}
                <div className="relative overflow-hidden rounded-2xl border border-white/15 bg-gradient-to-br from-[#141824] via-[#0c1018] to-[#07090e] p-5 text-white shadow-[0_20px_50px_-20px_rgba(0,0,0,0.65)]">
                  {/* Ambient metallic sheen */}
                  <div
                    aria-hidden="true"
                    className="pointer-events-none absolute inset-0"
                    style={{
                      background:
                        network === "VISA"
                          ? "radial-gradient(85% 75% at 95% 5%, rgba(56,189,248,0.22), transparent 65%)"
                          : "radial-gradient(85% 75% at 95% 5%, rgba(235,185,117,0.24), transparent 65%)",
                    }}
                  />
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/30 to-transparent" />

                  <div className="relative z-10 space-y-5">
                    {/* Top Row: Network + Product + Status */}
                    <div className="flex items-start justify-between gap-3">
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <span className="font-mono text-sm font-bold tracking-[0.18em] text-white">
                            {network}
                          </span>
                          {d.product_code && (
                            <span className="rounded-full border border-white/15 bg-white/[0.08] px-2 py-0.5 font-mono text-[10px] text-zinc-200">
                              {d.product_code}
                            </span>
                          )}
                        </div>
                        <div className="text-[11px] text-zinc-400 font-mono">
                          ID #{d.card_id || detailDialog.cardId}
                          {d.bin ? ` · BIN ${d.bin}` : ""}
                        </div>
                      </div>

                      <div className="text-right">
                        <div className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] px-2.5 py-0.5 text-[10px] font-medium">
                          <span
                            className={`size-1.5 rounded-full ${
                              d.status === "ACTIVE" ? "bg-emerald-400" : "bg-amber-400"
                            }`}
                          />
                          <span>{d.status || "UNKNOWN"}</span>
                        </div>
                        <div className="mt-1.5 font-mono text-lg font-semibold tabular-nums text-emerald-300">
                          ${formatCardAmount(avail)}
                          <span className="ml-1 text-[10px] font-normal text-zinc-400">
                            {d.currency || "USD"}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Middle Row: EMV Chip + Card Number */}
                    <div className="space-y-2.5 pt-1">
                      <div className="flex items-center justify-between gap-2">
                        <svg viewBox="0 0 36 26" fill="none" className="w-9 h-6.5 text-amber-200/75" aria-hidden="true">
                          <rect x="1" y="1" width="34" height="24" rx="4.5" stroke="currentColor" strokeWidth="1.2" fill="rgba(235,185,117,0.12)" />
                          <path d="M1 9H12M24 9H35M1 17H12M24 17H35M12 1V25M24 1V25" stroke="currentColor" strokeWidth="1" opacity="0.7" />
                        </svg>
                        {detailDialog.sensitive && fullNumber && (
                          <button
                            type="button"
                            onClick={() => copyText(fullNumber, "完整卡号")}
                            className="inline-flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.08] hover:bg-white/[0.16] px-2.5 py-1 text-[11px] text-zinc-100 transition-colors cursor-pointer"
                          >
                            <Copy className="size-3" />
                            复制卡号
                          </button>
                        )}
                      </div>

                      <div className="font-mono text-lg sm:text-[21px] font-semibold tracking-[0.14em] text-white select-all">
                        {formatCardNumberGroups(displayNumber)}
                      </div>
                    </div>

                    {/* Bottom Row: Cardholder, Expire, CVV */}
                    <div className="grid grid-cols-3 gap-3 pt-2 border-t border-white/10">
                      <div className="min-w-0">
                        <div className="font-mono text-[9px] uppercase tracking-wider text-zinc-400">
                          CARDHOLDER
                        </div>
                        <div className="mt-0.5 text-xs font-medium text-zinc-100 truncate">
                          {holderName || "-"}
                        </div>
                      </div>

                      <div>
                        <div className="font-mono text-[9px] uppercase tracking-wider text-zinc-400">
                          EXPIRES
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 font-mono text-xs font-semibold text-zinc-100">
                          <span>{detailDialog.sensitive && d.expire ? d.expire : "••/••"}</span>
                          {detailDialog.sensitive && d.expire && (
                            <button
                              type="button"
                              onClick={() => copyText(d.expire, "有效期")}
                              className="text-zinc-400 hover:text-white cursor-pointer"
                              title="复制有效期"
                            >
                              <Copy className="size-3" />
                            </button>
                          )}
                        </div>
                      </div>

                      <div>
                        <div className="font-mono text-[9px] uppercase tracking-wider text-zinc-400">
                          CVV / CVC
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 font-mono text-xs font-semibold text-zinc-100">
                          <span>{detailDialog.sensitive && d.cvv ? d.cvv : "•••"}</span>
                          {detailDialog.sensitive && d.cvv && (
                            <button
                              type="button"
                              onClick={() => copyText(d.cvv, "CVV")}
                              className="text-zinc-400 hover:text-white cursor-pointer"
                              title="复制 CVV"
                            >
                              <Copy className="size-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Structured Details Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl border border-border/70 bg-muted/25 p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5 text-[11px]">
                        <User className="size-3.5" />
                        持卡人与卡属性
                      </span>
                      {holderName && (
                        <button
                          type="button"
                          onClick={() => copyText(holderName, "持卡人姓名")}
                          className="text-[11px] text-primary hover:underline cursor-pointer"
                        >
                          复制姓名
                        </button>
                      )}
                    </div>
                    <div className="font-medium text-foreground">{holderName || "-"}</div>
                    <div className="text-[11px] text-muted-foreground font-mono">
                      类型：{d.card_type || "-"} · 最低留存：${formatCardAmount(minRetained)}
                    </div>
                  </div>

                  <div className="rounded-xl border border-border/70 bg-muted/25 p-3 space-y-1.5">
                    <div className="flex items-center justify-between text-muted-foreground">
                      <span className="inline-flex items-center gap-1.5 text-[11px]">
                        <MapPin className="size-3.5" />
                        账单地址 (Billing Address)
                      </span>
                      {fullAddress && (
                        <button
                          type="button"
                          onClick={() => copyText(fullAddress, "账单地址")}
                          className="text-[11px] text-primary hover:underline cursor-pointer"
                        >
                          复制地址
                        </button>
                      )}
                    </div>
                    <div className="text-foreground leading-relaxed break-words">
                      {fullAddress || "-"}
                    </div>
                    {addr?.post_code && (
                      <div className="text-[11px] text-muted-foreground font-mono">
                        邮编：{addr.post_code} · 国家：{addr.country || "-"}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground px-1">
                  <span>创建时间：{formatDateTime(d.created_at)}</span>
                  <span>更新时间：{formatDateTime(d.updated_at)}</span>
                </div>

                {/* Collapsible Raw JSON for debugging */}
                <details className="rounded-lg border border-border/60 bg-muted/20 px-3 py-2 text-xs">
                  <summary className="cursor-pointer select-none text-[11px] text-muted-foreground hover:text-foreground">
                    展开原始接口 JSON（排障用）
                  </summary>
                  <pre className="mt-2 rounded bg-muted/60 p-2.5 text-[11px] font-mono overflow-auto max-h-48">
                    {JSON.stringify(d, null, 2)}
                  </pre>
                </details>
              </div>
            );
          })()}

          <DialogFooter className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {!detailDialog.sensitive ? (
                <Button variant="destructive" size="sm" onClick={() => viewCardDetail(detailDialog.cardId, true)}>
                  <ShieldAlert className="size-3.5 mr-1.5" />
                  审计查看完整卡密
                </Button>
              ) : (
                detailDialog.data?.card_number && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      const d = detailDialog.data!;
                      const holder = [d.first_name, d.last_name].filter(Boolean).join(" ");
                      const addr = d.billing_address;
                      const addrLine = addr
                        ? [addr.address_line_one, addr.city, addr.state, addr.post_code, addr.country]
                            .filter(Boolean)
                            .join(", ")
                        : "";
                      const bundle = [
                        `卡号: ${d.card_number || ""}`,
                        `有效期: ${d.expire || ""}`,
                        `CVV: ${d.cvv || ""}`,
                        holder ? `持卡人: ${holder}` : "",
                        addrLine ? `账单地址: ${addrLine}` : "",
                      ]
                        .filter(Boolean)
                        .join("\n");
                      navigator.clipboard.writeText(bundle);
                      toast.success("已复制完整卡信息");
                    }}
                  >
                    <Copy className="size-3.5 mr-1.5" />
                    一键复制全套信息
                  </Button>
                )
              )}
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setDetailDialog({ open: false, cardId: 0, data: null, sensitive: false })}
            >
              关闭并清除
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Recharge / Refund Modal */}
      <Dialog open={fundDialog.open} onOpenChange={(open) => setFundDialog((p) => ({ ...p, open }))}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {fundDialog.action === "recharge" ? "卡片充值" : "卡片退款"} · #{fundDialog.cardId}
            </DialogTitle>
            <DialogDescription>金额须为十进制定点字符串（如 20.00），退款需满足产品最低留存余额</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Label className="text-xs">操作金额</Label>
            <Input
              value={fundDialog.amount}
              onChange={(e) => setFundDialog((p) => ({ ...p, amount: e.target.value }))}
              placeholder="20.00"
            />
          </div>
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setFundDialog((p) => ({ ...p, open: false }))}>
              取消
            </Button>
            <Button size="sm" onClick={submitFund}>确认提交</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={Boolean(deleteCardId)}
        onOpenChange={(o) => !o && setDeleteCardId(null)}
        title={`确认删除 Orbitcard 卡 #${deleteCardId ?? ""}？`}
        description="删除不可恢复，剩余可用余额将按上游渠道规则退回钱包。"
        confirmText="确认删卡"
        destructive
        loading={deletingCard}
        onConfirm={confirmDeleteCard}
      />
    </div>
  );
}
