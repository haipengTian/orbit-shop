"use client";

import { useEffect, useState, useCallback } from "react";
import { Plus, Copy, Ban, RotateCcw, RefreshCw, Download, Search, KeyRound } from "lucide-react";
import { toast } from "sonner";
import { apiRequest, Product } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { AdminEmptyState, AdminPageHeader, StatusBadge, formatMoney } from "@/components/admin/ui-kit";

interface CDKItem {
  id: number;
  code: string;
  product_id: number;
  product?: Product;
  batch_no: string;
  status: string;
  shop_order_id?: number | null;
  note: string;
  created_at: string;
}

export default function AdminCDKsPage() {
  const [cdks, setCdks] = useState<CDKItem[]>([]);
  const [total, setTotal] = useState(0);
  const [products, setProducts] = useState<Product[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [productFilter, setProductFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);

  const [genOpen, setGenOpen] = useState(false);
  const [genProductId, setGenProductId] = useState("");
  const [genQty, setGenQty] = useState("10");
  const [genBatch, setGenBatch] = useState("");
  const [genNote, setGenNote] = useState("");
  const [generatedCodes, setGeneratedCodes] = useState<string[]>([]);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: "1",
        page_size: "100",
        status: statusFilter,
        product_id: productFilter,
      });
      if (search.trim()) qs.set("search", search.trim());
      const [cdkRes, prodRes] = await Promise.all([
        apiRequest<{ list: CDKItem[]; total: number }>(`/api/v1/admin/cdks?${qs.toString()}`),
        apiRequest<{ list: Product[] }>("/api/v1/admin/products"),
      ]);
      setCdks(cdkRes.list || []);
      setTotal(cdkRes.total || 0);
      setProducts(prodRes.list || []);
      if (prodRes.list?.length && !genProductId) {
        setGenProductId(String(prodRes.list[0].id));
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载 CDK 失败");
    } finally {
      setLoading(false);
    }
  }, [statusFilter, productFilter, search, genProductId]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function handleGenerate() {
    try {
      const res = await apiRequest<{ batch_no: string; codes: string[] }>("/api/v1/admin/cdks/generate", {
        method: "POST",
        body: JSON.stringify({
          product_id: Number(genProductId),
          quantity: Number(genQty) || 1,
          batch_no: genBatch.trim(),
          note: genNote.trim(),
        }),
      });
      setGeneratedCodes(res.codes || []);
      toast.success(`成功生成 ${res.codes.length} 枚高熵 CDK（批次 ${res.batch_no}）`);
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "生成失败");
    }
  }

  async function toggleStatus(id: number, status: "available" | "void") {
    try {
      await apiRequest(`/api/v1/admin/cdks/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      toast.success(status === "void" ? "已作废该卡密" : "已恢复可用");
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "操作失败");
    }
  }

  function downloadCodes(codes: string[]) {
    const blob = new Blob([codes.join("\n")], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `cdks-${Date.now()}.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function exportCSV() {
    const qs = new URLSearchParams({
      status: statusFilter,
      product_id: productFilter,
    });
    if (search.trim()) qs.set("search", search.trim());
    window.open(`/api/v1/admin/cdks/export?${qs.toString()}`, "_blank");
  }

  return (
    <div className="space-y-6 pb-8">
      <AdminPageHeader
        title="CDK 卡密库存管理"
        description={`批量生成高熵防枚举 CDK、一键导出发放给私域客户或供给发卡商城自动发货（共 ${total} 条）`}
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={exportCSV}>
              <Download className="size-3.5 mr-1.5" />
              导出 CSV
            </Button>
            <Button
              size="sm"
              className="h-8 text-xs"
              onClick={() => {
                setGeneratedCodes([]);
                setGenOpen(true);
              }}
            >
              <Plus className="size-3.5 mr-1.5" />
              批量生成 CDK
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap items-center gap-2.5">
        <div className="relative w-full sm:w-64">
          <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
          <Input
            placeholder="搜索卡密 / 批次号 / 备注..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="h-8 pl-8 text-xs"
          />
        </div>
        <Select value={productFilter} onValueChange={setProductFilter}>
          <SelectTrigger className="h-8! w-48 text-xs">
            <SelectValue placeholder="全部商品" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部商品</SelectItem>
            {products.map((p) => (
              <SelectItem key={p.id} value={String(p.id)}>
                {p.title}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="h-8! w-36 text-xs">
            <SelectValue placeholder="全部状态" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">全部状态</SelectItem>
            <SelectItem value="available">可用</SelectItem>
            <SelectItem value="reserved">待付预占</SelectItem>
            <SelectItem value="redeeming">兑换中</SelectItem>
            <SelectItem value="used">已核销</SelectItem>
            <SelectItem value="void">已作废</SelectItem>
          </SelectContent>
        </Select>
        <Button variant="outline" size="sm" className="h-8 text-xs" onClick={loadAll} disabled={loading}>
          <RefreshCw className={`size-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
          刷新
        </Button>
      </div>

      <DataTableFrame>
        <TableHeader className="bg-muted/30">
          <TableRow className="border-b border-dashed hover:bg-transparent">
            <TableHead className="px-4 text-xs">CDK 卡密</TableHead>
            <TableHead className="px-4 text-xs">所属商品</TableHead>
            <TableHead className="px-4 text-xs">批次号</TableHead>
            <TableHead className="px-4 text-xs">状态</TableHead>
            <TableHead className="px-4 text-xs">备注</TableHead>
            <TableHead className="sticky right-0 z-20 bg-muted px-4 text-center text-xs w-24 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.08)]">操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {cdks.length === 0 ? (
            <TableRow>
              <TableCell colSpan={6}>
                <AdminEmptyState icon={KeyRound} title="暂无 CDK 记录" description="点击右上角「批量生成 CDK」补充库存。" />
              </TableCell>
            </TableRow>
          ) : (
            cdks.map((c) => (
              <TableRow key={c.id} className="border-dashed group hover:bg-muted/40">
                <TableCell className="px-4 py-2.5 font-mono text-xs font-medium">{c.code}</TableCell>
                <TableCell className="px-4 py-2.5 text-xs">{c.product?.title || `#${c.product_id}`}</TableCell>
                <TableCell className="px-4 py-2.5 font-mono text-xs text-muted-foreground">{c.batch_no || "-"}</TableCell>
                <TableCell className="px-4 py-2.5">
                  <StatusBadge status={c.status} />
                </TableCell>
                <TableCell className="px-4 py-2.5 text-xs text-muted-foreground">{c.note || "-"}</TableCell>
                <DataTableActionCell>
                  <div className="inline-flex items-center gap-0.5">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      title="复制卡密"
                      aria-label={`复制 ${c.code}`}
                      onClick={() => {
                        navigator.clipboard.writeText(c.code);
                        toast.success("已复制卡密");
                      }}
                    >
                      <Copy className="size-3.5" />
                    </Button>
                    {c.status === "available" && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-7 text-destructive"
                        title="作废卡密"
                        aria-label={`作废 ${c.code}`}
                        onClick={() => toggleStatus(c.id, "void")}
                      >
                        <Ban className="size-3.5" />
                      </Button>
                    )}
                    {c.status === "void" && (
                      <Button
                        size="icon"
                        variant="ghost"
                        className="size-7"
                        title="恢复可用"
                        aria-label={`恢复 ${c.code}`}
                        onClick={() => toggleStatus(c.id, "available")}
                      >
                        <RotateCcw className="size-3.5" />
                      </Button>
                    )}
                  </div>
                </DataTableActionCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </DataTableFrame>

      <Dialog open={genOpen} onOpenChange={setGenOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>批量生成高熵 CDK</DialogTitle>
            <DialogDescription>每枚卡密包含 &gt;100 bit 加密随机熵，防止暴力枚举</DialogDescription>
          </DialogHeader>
          {generatedCodes.length > 0 ? (
            <div className="space-y-3">
              <Textarea readOnly rows={8} className="font-mono text-xs" value={generatedCodes.join("\n")} />
              <div className="flex gap-2">
                <Button
                  size="sm"
                  className="flex-1"
                  onClick={() => {
                    navigator.clipboard.writeText(generatedCodes.join("\n"));
                    toast.success("已复制全部卡密");
                  }}
                >
                  <Copy className="size-3.5 mr-1.5" />
                  一键复制全部
                </Button>
                <Button size="sm" variant="outline" onClick={() => downloadCodes(generatedCodes)}>
                  <Download className="size-3.5 mr-1.5" />
                  导出 TXT
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label className="text-xs">关联商品</Label>
                <Select value={genProductId} onValueChange={setGenProductId}>
                  <SelectTrigger className="w-full h-9 text-xs">
                    <SelectValue placeholder="选择商品" />
                  </SelectTrigger>
                  <SelectContent>
                    {products.map((p) => (
                      <SelectItem key={p.id} value={String(p.id)}>
                        {p.title} (¥{formatMoney(p.price_cny)})
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">生成数量 (1–500)</Label>
                <Input type="number" min={1} max={500} value={genQty} onChange={(e) => setGenQty(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">批次号（可选）</Label>
                <Input value={genBatch} onChange={(e) => setGenBatch(e.target.value)} placeholder="留空自动生成" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">备注</Label>
                <Input value={genNote} onChange={(e) => setGenNote(e.target.value)} placeholder="如：微信手工单 / 活动囤货" />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setGenOpen(false)}>关闭</Button>
            {generatedCodes.length === 0 && <Button size="sm" onClick={handleGenerate}>立即生成</Button>}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
