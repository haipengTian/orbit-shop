"use client";

import * as React from "react";
import { AlertTriangle, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";

export const CREDIT_TABS_LIST =
  "flex h-auto p-0 gap-6 rounded-none w-full bg-transparent justify-start border-b border-border overflow-x-auto overflow-y-hidden";

export const CREDIT_TAB_TRIGGER =
  "flex-none rounded-none border-0 border-b-2 border-transparent bg-transparent px-0 pb-2.5 pt-1 text-sm font-medium text-muted-foreground shadow-none -mb-px transition-colors hover:text-foreground data-[state=active]:border-primary data-[state=active]:bg-transparent data-[state=active]:text-foreground data-[state=active]:font-semibold data-[state=active]:shadow-none";

const STATUS_META: Record<
  string,
  { label: string; dot: string; badge: string }
> = {
  // General / Card / Pool
  ACTIVE: {
    label: "正常 ACTIVE",
    dot: "bg-emerald-500",
    badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
  },
  active: {
    label: "可用",
    dot: "bg-emerald-500",
    badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
  },
  CANCELLED: {
    label: "已冻结",
    dot: "bg-amber-500",
    badge: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
  },
  frozen: {
    label: "已冻结",
    dot: "bg-amber-500",
    badge: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
  },
  in_use: {
    label: "占用中",
    dot: "bg-blue-500",
    badge: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20",
  },
  consumed: {
    label: "已用完",
    dot: "bg-zinc-400",
    badge: "bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border-zinc-500/20",
  },
  deleted: {
    label: "已删除",
    dot: "bg-rose-500",
    badge: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
  },

  // CDK statuses
  available: {
    label: "可用",
    dot: "bg-emerald-500",
    badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
  },
  reserved: {
    label: "待付预占",
    dot: "bg-amber-500",
    badge: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
  },
  redeeming: {
    label: "兑换中",
    dot: "bg-blue-500",
    badge: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20",
  },
  used: {
    label: "已核销",
    dot: "bg-zinc-400",
    badge: "bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border-zinc-500/20",
  },
  void: {
    label: "已作废",
    dot: "bg-rose-500",
    badge: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
  },

  // Shop orders
  pending_payment: {
    label: "待支付",
    dot: "bg-amber-500",
    badge: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
  },
  paid: {
    label: "已支付",
    dot: "bg-blue-500",
    badge: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20",
  },
  delivered: {
    label: "已发货",
    dot: "bg-emerald-500",
    badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
  },
  expired: {
    label: "已过期",
    dot: "bg-zinc-400",
    badge: "bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border-zinc-500/20",
  },

  // Redemptions & open cards
  success: {
    label: "成功",
    dot: "bg-emerald-500",
    badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
  },
  succeeded: {
    label: "订阅成功",
    dot: "bg-emerald-500",
    badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 border-emerald-500/20",
  },
  processing: {
    label: "处理中",
    dot: "bg-blue-500 animate-pulse",
    badge: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20",
  },
  running: {
    label: "执行中",
    dot: "bg-blue-500 animate-pulse",
    badge: "bg-blue-500/10 text-blue-700 dark:text-blue-300 border-blue-500/20",
  },
  awaiting_captcha: {
    label: "待人机验证",
    dot: "bg-amber-500 animate-pulse",
    badge: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
  },
  reconciling: {
    label: "自动对账中",
    dot: "bg-violet-500 animate-pulse",
    badge: "bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/20",
  },
  waiting_confirmation: {
    label: "等待确认",
    dot: "bg-amber-500 animate-pulse",
    badge: "bg-amber-500/10 text-amber-700 dark:text-amber-300 border-amber-500/20",
  },
  reconcile_required: {
    label: "待对账",
    dot: "bg-violet-500",
    badge: "bg-violet-500/10 text-violet-700 dark:text-violet-300 border-violet-500/20",
  },
  failed: {
    label: "失败",
    dot: "bg-rose-500",
    badge: "bg-rose-500/10 text-rose-700 dark:text-rose-300 border-rose-500/20",
  },
  refunded: {
    label: "已退回",
    dot: "bg-zinc-400",
    badge: "bg-zinc-500/10 text-zinc-600 dark:text-zinc-400 border-zinc-500/20",
  },
};

export function StatusBadge({ status, label }: { status?: string; label?: string }) {
  const key = status || "unknown";
  const meta = STATUS_META[key] || {
    label: key,
    dot: "bg-zinc-400",
    badge: "bg-muted text-muted-foreground border-border",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium whitespace-nowrap",
        meta.badge
      )}
    >
      <span className={cn("size-1.5 rounded-full shrink-0", meta.dot)} />
      {label || meta.label}
    </span>
  );
}

export function cardModeLabel(mode?: string): string {
  switch (mode) {
    case "pool_or_create":
      return "卡池优先 · 自动开卡";
    case "pool_only":
      return "仅从卡池分配";
    case "create_only":
      return "实时一卡一充";
    default:
      return mode || "-";
  }
}

export function formatMoney(val?: string | number | null): string {
  if (val === undefined || val === null || val === "") return "0.00";
  const n = Number(val);
  if (Number.isNaN(n)) return String(val);
  return n.toFixed(2);
}

export function AdminPageHeader({
  title,
  description,
  actions,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 pb-4 border-b border-border/60">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">{title}</h1>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  );
}

export function AdminEmptyState({
  icon: Icon,
  title,
  description,
  action,
}: {
  icon: React.ComponentType<{ className?: string }>;
  title: string;
  description?: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center py-12 px-6 text-center whitespace-normal">
      <div className="size-10 rounded-full bg-muted/80 border border-border/60 flex items-center justify-center text-muted-foreground mb-3">
        <Icon className="size-4" />
      </div>
      <div className="text-sm font-medium text-foreground">{title}</div>
      {description && (
        <p className="text-xs text-muted-foreground mt-1.5 max-w-md leading-relaxed break-words">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmText = "确认",
  cancelText = "取消",
  destructive = false,
  loading = false,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmText?: string;
  cancelText?: string;
  destructive?: boolean;
  loading?: boolean;
  onConfirm: () => void | Promise<void>;
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !loading && onOpenChange(o)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-base">
            {destructive && (
              <span className="inline-flex size-7 items-center justify-center rounded-full bg-destructive/10 text-destructive shrink-0">
                <AlertTriangle className="size-4" />
              </span>
            )}
            <span>{title}</span>
          </DialogTitle>
          {description && (
            <DialogDescription className="pt-1 text-xs leading-relaxed">
              {description}
            </DialogDescription>
          )}
        </DialogHeader>
        <DialogFooter className="gap-2 sm:gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={loading}
            onClick={() => onOpenChange(false)}
          >
            {cancelText}
          </Button>
          <Button
            type="button"
            variant={destructive ? "destructive" : "default"}
            size="sm"
            disabled={loading}
            onClick={() => onConfirm()}
          >
            {loading && <Loader2 className="size-3.5 mr-1.5 animate-spin" />}
            {confirmText}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
