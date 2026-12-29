"use client";

import { useEffect, useState, useCallback } from "react";
import { Plus, Pencil, Trash2, Copy, Users, RefreshCw, Link2, ExternalLink } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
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

interface AgentItem {
  id: number;
  name: string;
  code: string;
  tier_name: string;
  discount_percent: string;
  contact: string;
  note: string;
  enabled: boolean;
  last_login_at?: string | null;
  order_count: number;
  total_gmv: string;
  created_at: string;
}

interface AgentForm {
  id?: number;
  name: string;
  code: string;
  tier_name: string;
  discount_percent: string;
  contact: string;
  note: string;
  enabled: boolean;
}

const emptyForm: AgentForm = {
  name: "",
  code: "",
  tier_name: "金牌代理",
  discount_percent: "85",
  contact: "",
  note: "",
  enabled: true,
};

function formatDiscountLabel(pct: string): string {
  const n = Number(pct);
  if (Number.isNaN(n) || n >= 100) return "无折扣 (原价)";
  return `${(n / 10).toFixed(1).replace(/\.0$/, "")} 折 (${n}%)`;
}

export default function AdminAgentsPage() {
  const [agents, setAgents] = useState<AgentItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<AgentForm | null>(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<AgentItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ list: AgentItem[] }>("/api/v1/admin/agents");
      setAgents(res.list || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载代理列表失败");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  function openEdit(a: AgentItem) {
    setEditing({
      id: a.id,
      name: a.name,
      code: a.code,
      tier_name: a.tier_name,
      discount_percent: a.discount_percent,
      contact: a.contact || "",
      note: a.note || "",
      enabled: a.enabled,
    });
  }

  async function saveAgent() {
    if (!editing) return;
    if (!editing.name.trim()) {
      toast.error("请填写代理名称");
      return;
    }
    setSaving(true);
    try {
      const payload = {
        name: editing.name.trim(),
        code: editing.code.trim().toUpperCase(),
        tier_name: editing.tier_name.trim() || "金牌代理",
        discount_percent: editing.discount_percent.trim() || "85",
        contact: editing.contact.trim(),
        note: editing.note.trim(),
        enabled: editing.enabled,
      };
      if (editing.id) {
        await apiRequest(`/api/v1/admin/agents/${editing.id}`, {
          method: "PUT",
          body: JSON.stringify(payload),
        });
        toast.success("代理信息已更新");
      } else {
        await apiRequest("/api/v1/admin/agents", {
          method: "POST",
          body: JSON.stringify(payload),
        });
        toast.success("代理通行口令已创建");
      }
      setEditing(null);
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSaving(false);
    }
  }

  async function toggleEnabled(a: AgentItem, enabled: boolean) {
    try {
      await apiRequest(`/api/v1/admin/agents/${a.id}`, {
        method: "PUT",
        body: JSON.stringify({
          name: a.name,
          code: a.code,
          tier_name: a.tier_name,
          discount_percent: a.discount_percent,
          contact: a.contact,
          note: a.note,
          enabled,
        }),
      });
      toast.success(enabled ? "已启用代理权限" : "已立即吊销该代理会话与权限");
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "切换状态失败");
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await apiRequest(`/api/v1/admin/agents/${deleteTarget.id}`, { method: "DELETE" });
      toast.success("代理已删除");
      setDeleteTarget(null);
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "删除失败");
    } finally {
      setDeleting(false);
    }
  }

  function copyInviteLink(code: string) {
    const origin = typeof window !== "undefined" ? window.location.origin : "";
    const url = `${origin}/agent?code=${encodeURIComponent(code)}`;
    navigator.clipboard.writeText(url);
    toast.success("已复制代理专属登录链接，可直接发送给代理");
  }

  return (
    <div className="space-y-6 pb-8">
      <AdminPageHeader
        title="代理与渠道管理"
        description="为分销代理生成专属口令与等级折扣，代理访问 /agent 即可查看实时拿货价、复制对外报价文案并在线自助拿货（绝不暴露真实上游成本）"
        actions={
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" className="h-8 text-xs" asChild>
              <a href="/agent" target="_blank" rel="noopener noreferrer">
                <ExternalLink className="size-3.5 mr-1.5" />
                打开代理端
              </a>
            </Button>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={loadAll} disabled={loading}>
              <RefreshCw className={`size-3.5 mr-1.5 ${loading ? "animate-spin" : ""}`} />
              刷新
            </Button>
            <Button size="sm" className="h-8 text-xs" onClick={() => setEditing({ ...emptyForm })}>
              <Plus className="size-3.5 mr-1.5" />
              新建代理口令
            </Button>
          </div>
        }
      />

      <DataTableFrame>
        <TableHeader className="bg-muted/30">
          <TableRow className="border-b border-dashed hover:bg-transparent">
            <TableHead className="px-4 text-xs">代理名称 / 等级</TableHead>
            <TableHead className="px-4 text-xs">专属口令 (Code)</TableHead>
            <TableHead className="px-4 text-xs">默认折扣</TableHead>
            <TableHead className="px-4 text-xs">累计拿货 / 成交额</TableHead>
            <TableHead className="px-4 text-xs">联系方式 / 备注</TableHead>
            <TableHead className="px-4 text-xs">状态</TableHead>
            <TableHead className="sticky right-0 z-20 bg-muted px-4 text-center text-xs w-36 shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.08)]">
              操作
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {agents.length === 0 ? (
            <TableRow>
              <TableCell colSpan={7}>
                <AdminEmptyState
                  icon={Users}
                  title="暂未创建渠道代理"
                  description="点击右上角「新建代理口令」，设置代理昵称和默认折扣，生成专属链接发给代理即可使用。"
                />
              </TableCell>
            </TableRow>
          ) : (
            agents.map((a) => (
              <TableRow key={a.id} className="border-dashed group hover:bg-muted/40">
                <TableCell className="px-4 py-2.5 text-xs">
                  <div className="font-semibold text-foreground">{a.name}</div>
                  <div className="mt-0.5">
                    <Badge variant="secondary" className="text-[10px] font-normal">
                      {a.tier_name}
                    </Badge>
                  </div>
                </TableCell>
                <TableCell className="px-4 py-2.5">
                  <div className="flex items-center gap-1.5">
                    <code className="font-mono text-xs bg-muted/60 px-2 py-0.5 rounded font-semibold">
                      {a.code}
                    </code>
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-foreground cursor-pointer"
                      title="复制口令"
                      onClick={() => {
                        navigator.clipboard.writeText(a.code);
                        toast.success(`已复制口令 ${a.code}`);
                      }}
                    >
                      <Copy className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      className="text-muted-foreground hover:text-primary cursor-pointer"
                      title="复制专属登录链接"
                      onClick={() => copyInviteLink(a.code)}
                    >
                      <Link2 className="size-3.5" />
                    </button>
                  </div>
                </TableCell>
                <TableCell className="px-4 py-2.5 font-mono text-xs">
                  <div>{formatDiscountLabel(a.discount_percent)}</div>
                  <div className="text-[10px] text-muted-foreground">单品精确代理价优先</div>
                </TableCell>
                <TableCell className="px-4 py-2.5 font-mono text-xs tabular-nums">
                  <div className="font-semibold">¥{formatMoney(a.total_gmv)}</div>
                  <div className="text-[11px] text-muted-foreground">{a.order_count} 笔已付单</div>
                </TableCell>
                <TableCell className="px-4 py-2.5 text-xs text-muted-foreground max-w-[200px]">
                  <div className="truncate text-foreground">{a.contact || "—"}</div>
                  {a.note && <div className="text-[11px] truncate">{a.note}</div>}
                </TableCell>
                <TableCell className="px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <Switch
                      checked={a.enabled}
                      onCheckedChange={(v) => toggleEnabled(a, v)}
                      aria-label={`切换代理 ${a.name} 状态`}
                    />
                    <span className={`text-xs ${a.enabled ? "text-emerald-600 dark:text-emerald-400" : "text-muted-foreground"}`}>
                      {a.enabled ? "启用" : "停用"}
                    </span>
                  </div>
                </TableCell>
                <DataTableActionCell>
                  <div className="inline-flex items-center gap-0.5">
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7"
                      title="复制邀请链接"
                      onClick={() => copyInviteLink(a.code)}
                    >
                      <Link2 className="size-3.5" />
                    </Button>
                    <Button size="icon" variant="ghost" className="size-7" title="编辑" onClick={() => openEdit(a)}>
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-7 text-destructive"
                      title="删除"
                      onClick={() => setDeleteTarget(a)}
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
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing?.id ? "编辑渠道代理" : "新建渠道代理口令"}</DialogTitle>
            <DialogDescription>
              代理凭专属口令登录 /agent 查看拿货价并直接在线提卡；若商品单独设置了「精确代理价」，将优先采用精确代理价。
            </DialogDescription>
          </DialogHeader>
          {editing && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 py-1">
              <div className="space-y-1.5">
                <Label className="text-xs">代理名称 / 昵称 *</Label>
                <Input
                  value={editing.name}
                  onChange={(e) => setEditing({ ...editing, name: e.target.value })}
                  placeholder="例如：老王核心分销"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">代理等级称谓</Label>
                <Input
                  value={editing.tier_name}
                  onChange={(e) => setEditing({ ...editing, tier_name: e.target.value })}
                  placeholder="核心总代 / 金牌代理 / 渠道分销"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">默认折扣比例 (10–100，如 85 = 8.5 折)</Label>
                <Input
                  type="number"
                  min={10}
                  max={100}
                  step="0.5"
                  value={editing.discount_percent}
                  onChange={(e) => setEditing({ ...editing, discount_percent: e.target.value })}
                />
                <div className="flex items-center gap-1 pt-0.5">
                  {["80", "85", "90", "95"].map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setEditing({ ...editing, discount_percent: p })}
                      className="rounded border px-2 py-0.5 text-[10px] font-mono text-muted-foreground hover:text-foreground hover:border-primary cursor-pointer"
                    >
                      {(Number(p) / 10).toFixed(1).replace(/\.0$/, "")}折
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">专属口令（留空自动生成高熵口令）</Label>
                <Input
                  value={editing.code}
                  onChange={(e) => setEditing({ ...editing, code: e.target.value.toUpperCase() })}
                  placeholder="留空自动生成 AG-..."
                  className="font-mono uppercase"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">联系方式（微信 / TG）</Label>
                <Input
                  value={editing.contact}
                  onChange={(e) => setEditing({ ...editing, contact: e.target.value })}
                  placeholder="可选"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">内部备注</Label>
                <Input
                  value={editing.note}
                  onChange={(e) => setEditing({ ...editing, note: e.target.value })}
                  placeholder="例如：闲鱼大户 / 社群团长"
                />
              </div>
              <div className="flex items-center justify-between border rounded-lg px-3 py-2 sm:col-span-2">
                <div>
                  <Label className="text-xs">允许登录与下单</Label>
                  <div className="text-[10px] text-muted-foreground">关闭后将立刻吊销该代理所有已登录会话</div>
                </div>
                <Switch checked={editing.enabled} onCheckedChange={(v) => setEditing({ ...editing, enabled: v })} />
              </div>
            </div>
          )}
          <DialogFooter>
            <Button variant="outline" size="sm" onClick={() => setEditing(null)}>
              取消
            </Button>
            <Button size="sm" onClick={saveAgent} disabled={saving}>
              {saving ? "保存中..." : "保存代理"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
        title="确认删除该代理？"
        description={deleteTarget ? `即将删除代理「${deleteTarget.name}」并强制下线其所有会话，历史拿货订单仍会保留。` : undefined}
        confirmText="确认删除"
        destructive
        loading={deleting}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
