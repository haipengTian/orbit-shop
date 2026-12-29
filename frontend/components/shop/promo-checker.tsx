"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import {
  BadgePercent,
  CheckCircle2,
  ExternalLink,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { useShopTheme } from "@/components/shop/shop-theme";
import { SPRING_SNAPPY, SheenButton } from "@/components/shop/motion-primitives";
import { cn } from "@/lib/utils";

export interface PromoPlanItem {
  plan: string;
  label: string;
  eligible: boolean;
  discount_percent?: number;
}

export interface PromoCheckResult {
  product: "gpt" | "grok" | string;
  eligible: boolean;
  uncertain?: boolean;
  account_email?: string;
  current_plan?: string;
  discount_percent?: number;
  blocking_reason?: string;
  summary: string;
  plans?: PromoPlanItem[];
}

export function PromoEligibilityModal({
  open,
  onClose,
  defaultProduct = "gpt",
  initialCredential = "",
  endpoint = "/api/v1/redeem/check-promo",
  onUseCredential,
}: {
  open: boolean;
  onClose: () => void;
  defaultProduct?: "gpt" | "grok";
  initialCredential?: string;
  endpoint?: string;
  onUseCredential?: (cred: string, product: "gpt" | "grok") => void;
}) {
  const { isLight } = useShopTheme();
  const [product, setProduct] = React.useState<"gpt" | "grok">(defaultProduct);
  const [credential, setCredential] = React.useState(initialCredential);
  const [checking, setChecking] = React.useState(false);
  const [result, setResult] = React.useState<PromoCheckResult | null>(null);
  const [errMsg, setErrMsg] = React.useState("");

  React.useEffect(() => {
    if (open) {
      setProduct(defaultProduct);
      if (initialCredential) setCredential(initialCredential);
      setResult(null);
      setErrMsg("");
    }
  }, [open, defaultProduct, initialCredential]);

  async function handleCheck(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = credential.trim();
    if (!trimmed) {
      setErrMsg(
        product === "gpt"
          ? "请先粘贴 ChatGPT Session JSON（需包含 accessToken）"
          : "请先粘贴 grok.com 的 sso Cookie"
      );
      return;
    }

    let payloadSession: unknown = trimmed;
    if (product === "gpt") {
      try {
        payloadSession = JSON.parse(trimmed);
      } catch {
        setErrMsg("Session JSON 格式不完整，请从 chatgpt.com/api/auth/session 全选完整复制");
        return;
      }
    }

    setErrMsg("");
    setResult(null);
    setChecking(true);
    try {
      const res = await apiRequest<PromoCheckResult>(endpoint, {
        method: "POST",
        body: JSON.stringify({
          product,
          session_json: payloadSession,
        }),
      });
      setResult(res);
      if (res.eligible) {
        toast.success("恭喜！检测到该账号具备半价优惠资格");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "检测失败，请稍后重试";
      setErrMsg(msg);
      toast.error(msg);
    } finally {
      setChecking(false);
    }
  }

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.16 }}
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={onClose}
        >
          <motion.div
            initial={{ opacity: 0, scale: 0.95, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={SPRING_SNAPPY}
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "shop-theme-menu w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-3xl border p-6 space-y-5 shadow-2xl",
              isLight
                ? "bg-white border-slate-200 text-slate-900"
                : "bg-[#121318] border-white/[0.12] text-zinc-100"
            )}
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="size-10 rounded-2xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                  <BadgePercent className="size-5" />
                </div>
                <div>
                  <h3 className="text-base font-semibold tracking-tight">免费检测账号半价资格</h3>
                  <p className={cn("text-[11px] mt-0.5", isLight ? "text-slate-500" : "text-zinc-400")}>
                    零费用实时预检 · 不建单、不扣款、不保存您的任何凭据
                  </p>
                </div>
              </div>
              <button
                type="button"
                aria-label="关闭检测弹窗"
                onClick={onClose}
                className="p-1.5 rounded-full opacity-70 hover:opacity-100 cursor-pointer"
              >
                <X className="size-4" />
              </button>
            </div>

            {/* Product Switcher */}
            <div
              className={cn(
                "grid grid-cols-2 gap-1.5 rounded-2xl p-1 border",
                isLight ? "bg-slate-100/80 border-slate-200/80" : "bg-white/[0.04] border-white/[0.08]"
              )}
            >
              {(
                [
                  { id: "gpt", label: "ChatGPT Plus 半价" },
                  { id: "grok", label: "Grok 首月半价" },
                ] as const
              ).map((tab) => {
                const active = product === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setProduct(tab.id);
                      setResult(null);
                      setErrMsg("");
                    }}
                    className={cn(
                      "h-9 rounded-xl text-xs font-medium transition-all cursor-pointer",
                      active
                        ? isLight
                          ? "bg-white text-slate-950 shadow-xs"
                          : "bg-white/[0.12] text-white"
                        : isLight
                          ? "text-slate-500 hover:text-slate-900"
                          : "text-zinc-400 hover:text-zinc-100"
                    )}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            {/* Form */}
            <form onSubmit={handleCheck} className="space-y-3.5">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                  <span className="font-medium">
                    {product === "gpt" ? "粘贴 ChatGPT Session JSON" : "粘贴 Grok sso Cookie"}
                  </span>
                  <div className="flex items-center gap-2 text-[11px]">
                    {product === "gpt" ? (
                      <>
                        <a
                          href="https://session.thpvip.com"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400 hover:underline"
                        >
                          一键导出助手 <ExternalLink className="size-3" />
                        </a>
                        <a
                          href="https://chatgpt.com/api/auth/session"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-0.5 text-sky-600 dark:text-sky-400 hover:underline"
                        >
                          官方接口 <ExternalLink className="size-3" />
                        </a>
                      </>
                    ) : (
                      <a
                        href="https://grok.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-0.5 text-sky-600 dark:text-sky-400 hover:underline"
                      >
                        打开 grok.com 复制 sso Cookie <ExternalLink className="size-3" />
                      </a>
                    )}
                  </div>
                </div>

                <textarea
                  rows={5}
                  value={credential}
                  onChange={(e) => {
                    setCredential(e.target.value);
                    setErrMsg("");
                  }}
                  placeholder={
                    product === "gpt"
                      ? '请粘贴完整的 ChatGPT Session JSON，例如 {"user":{"email":"..."},"accessToken":"..."}'
                      : "请粘贴 grok.com Cookie 中的 sso 值（eyJ...）"
                  }
                  className={cn(
                    "w-full rounded-2xl border p-3.5 font-mono text-xs leading-relaxed focus:outline-none transition-colors",
                    isLight
                      ? "bg-[#fafafb] border-slate-200 text-slate-900 placeholder:text-slate-400 focus:border-slate-900/35"
                      : "bg-[#0a0b0f] border-white/[0.1] text-zinc-100 placeholder:text-zinc-500 focus:border-emerald-400/50"
                  )}
                />
              </div>

              {errMsg && (
                <div className="rounded-xl border border-rose-500/25 bg-rose-500/10 px-3.5 py-2.5 text-xs text-rose-600 dark:text-rose-300 flex items-start gap-2">
                  <XCircle className="size-4 shrink-0 mt-0.5" />
                  <span>{errMsg}</span>
                </div>
              )}

              <div className="flex items-center justify-between gap-3">
                <div className="inline-flex items-center gap-1.5 text-[11px] opacity-65">
                  <ShieldCheck className="size-3.5 text-emerald-500 shrink-0" />
                  <span>仅内存核验，绝不落盘</span>
                </div>

                <SheenButton
                  type="submit"
                  disabled={checking}
                  className={cn(
                    "h-10 px-6 text-xs",
                    isLight
                      ? "shop-on-dark bg-[#111113] text-white hover:bg-[#27272a]"
                      : "bg-white text-[#09090b] hover:bg-zinc-200"
                  )}
                >
                  {checking ? (
                    <>
                      <Loader2 className="size-3.5 animate-spin" />
                      <span>正在实时检测...</span>
                    </>
                  ) : (
                    <>
                      <Sparkles className="size-3.5" />
                      <span>立即免费检测</span>
                    </>
                  )}
                </SheenButton>
              </div>
            </form>

            {/* Result Card */}
            <AnimatePresence mode="wait">
              {result && (
                <motion.div
                  key={result.summary}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2 }}
                  className={cn(
                    "rounded-2xl border p-4 space-y-3",
                    result.eligible
                      ? isLight
                        ? "border-emerald-300 bg-emerald-50/80 text-emerald-950"
                        : "border-emerald-400/35 bg-emerald-500/10 text-emerald-100"
                      : isLight
                        ? "border-slate-200 bg-slate-50 text-slate-800"
                        : "border-white/12 bg-white/[0.04] text-zinc-200"
                  )}
                >
                  <div className="flex items-start gap-2.5">
                    {result.eligible ? (
                      <CheckCircle2 className="size-5 text-emerald-500 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="size-5 text-amber-500 shrink-0 mt-0.5" />
                    )}
                    <div className="space-y-1 min-w-0">
                      <div className="text-xs font-semibold leading-snug">{result.summary}</div>
                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] opacity-75 font-mono">
                        {result.account_email && <span>账号：{result.account_email}</span>}
                        {result.current_plan && <span>当前状态：{result.current_plan}</span>}
                      </div>
                    </div>
                  </div>

                  {result.plans && result.plans.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {result.plans.map((pl) => (
                        <span
                          key={pl.plan}
                          className={cn(
                            "inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-medium",
                            pl.eligible
                              ? "border-emerald-500/40 bg-emerald-500/15 text-emerald-700 dark:text-emerald-300"
                              : isLight
                                ? "border-slate-200 bg-white text-slate-500"
                                : "border-white/10 bg-white/[0.03] text-zinc-400"
                          )}
                        >
                          <span>{pl.label}</span>
                          <span>{pl.eligible ? `✓ 约 ${pl.discount_percent || 50}% 折` : "无半价"}</span>
                        </span>
                      ))}
                    </div>
                  )}

                  {onUseCredential && (
                    <div className="pt-1 flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          onUseCredential(credential.trim(), product);
                          onClose();
                        }}
                        className="text-xs font-semibold underline underline-offset-2 cursor-pointer"
                      >
                        将该凭据一键填入激活表单 →
                      </button>
                    </div>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
