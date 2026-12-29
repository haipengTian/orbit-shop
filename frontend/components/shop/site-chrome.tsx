"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  Bell,
  Clock,
  Copy,
  FileText,
  Headphones,
  Mail,
  MessageCircle,
  Send,
  ShieldCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest, PublicSiteConfig } from "@/lib/api";
import { useShopTheme } from "@/components/shop/shop-theme";
import { cn } from "@/lib/utils";

let cachedSiteConfig: PublicSiteConfig | null = null;
let pendingSiteConfig: Promise<PublicSiteConfig | null> | null = null;

export function usePublicSiteConfig() {
  const [config, setConfig] = React.useState<PublicSiteConfig | null>(cachedSiteConfig);

  React.useEffect(() => {
    if (cachedSiteConfig) {
      setConfig(cachedSiteConfig);
      return;
    }
    if (!pendingSiteConfig) {
      pendingSiteConfig = apiRequest<PublicSiteConfig>("/api/v1/shop/site-config")
        .then((res) => {
          cachedSiteConfig = res;
          return res;
        })
        .catch(() => null);
    }
    pendingSiteConfig.then((res) => {
      if (res) setConfig(res);
    });
  }, []);

  return config;
}

export function SiteAnnouncementBar() {
  const cfg = usePublicSiteConfig();
  const { isLight } = useShopTheme();
  const [dismissed, setDismissed] = React.useState(false);

  const visible = !dismissed && Boolean(cfg?.announcement_enabled && cfg.announcement_text?.trim());

  const toneClass =
    cfg?.announcement_tone === "warning"
      ? isLight
        ? "bg-amber-50/95 border-amber-200/80 text-amber-950"
        : "bg-amber-500/12 border-amber-400/20 text-amber-200"
      : cfg?.announcement_tone === "promo"
        ? isLight
          ? "bg-emerald-50/95 border-emerald-200/80 text-emerald-950"
          : "bg-emerald-500/12 border-emerald-400/20 text-emerald-200"
        : isLight
          ? "shop-on-dark bg-slate-900 text-white border-slate-800"
          : "bg-white/[0.06] border-white/[0.08] text-zinc-100";

  return (
    <AnimatePresence initial={false}>
      {visible && cfg && (
        <motion.div
          initial={{ height: 0, opacity: 0 }}
          animate={{ height: "auto", opacity: 1 }}
          exit={{ height: 0, opacity: 0 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className={cn("relative z-40 overflow-hidden border-b text-xs", toneClass)}
        >
          <div className="max-w-6xl mx-auto flex items-center justify-center gap-2 px-4 py-2 pr-9">
            <Bell className="size-3.5 shrink-0 opacity-85" />
            <span className="leading-snug text-center">{cfg.announcement_text}</span>
            <button
              type="button"
              aria-label="关闭公告"
              onClick={() => setDismissed(true)}
              className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-black/10 transition-colors cursor-pointer"
            >
              <X className="size-3.5" />
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function FloatingSupportWidget() {
  const cfg = usePublicSiteConfig();
  const { isLight } = useShopTheme();
  const [open, setOpen] = React.useState(false);

  if (!cfg?.support_enabled) return null;

  const hasContacts = Boolean(
    cfg.support_wechat || cfg.support_telegram || cfg.support_qq || cfg.support_email || cfg.support_qr_url
  );

  const copyContact = (val: string, label: string) => {
    navigator.clipboard.writeText(val);
    toast.success(`已复制${label}`);
  };

  return (
    <>
      <motion.button
        type="button"
        onClick={() => setOpen(true)}
        whileHover={{ y: -2, scale: 1.02 }}
        whileTap={{ scale: 0.96 }}
        transition={{ type: "spring", stiffness: 420, damping: 28 }}
        className={cn(
          "shop-theme-trigger fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 h-10 px-4 rounded-full border text-xs font-medium cursor-pointer",
          isLight
            ? "shop-on-dark bg-[#111113] text-white border-black/10 hover:bg-[#222226] shadow-[0_14px_34px_-8px_rgba(15,23,42,0.32)]"
            : "bg-[#16181f]/95 text-zinc-100 border-white/[0.12] hover:border-white/25 backdrop-blur-xl shadow-[0_16px_40px_-10px_rgba(0,0,0,0.75)]"
        )}
      >
        <Headphones className="size-3.5 text-emerald-400" />
        <span>在线客服</span>
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ type: "spring", stiffness: 420, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className={cn(
                "shop-theme-menu w-full max-w-md rounded-3xl border p-6 space-y-4 shadow-2xl",
                isLight
                  ? "bg-white border-slate-200/90 text-slate-900"
                  : "bg-[#121318] border-white/[0.12] text-zinc-100"
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="size-10 rounded-2xl bg-emerald-500/12 border border-emerald-500/20 flex items-center justify-center text-emerald-500">
                    <Headphones className="size-4.5" />
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold">
                      {cfg.support_title || "在线客服与售后支持"}
                    </h3>
                    {cfg.support_hours && (
                      <div
                        className={cn(
                          "flex items-center gap-1 text-[11px] mt-0.5",
                          isLight ? "text-slate-500" : "text-zinc-400"
                        )}
                      >
                        <Clock className="size-3" />
                        <span>{cfg.support_hours}</span>
                      </div>
                    )}
                  </div>
                </div>
                <button
                  type="button"
                  aria-label="关闭客服窗口"
                  onClick={() => setOpen(false)}
                  className={cn(
                    "p-1.5 rounded-full transition-colors cursor-pointer",
                    isLight
                      ? "text-slate-400 hover:bg-slate-100 hover:text-slate-900"
                      : "text-zinc-400 hover:bg-white/[0.08] hover:text-white"
                  )}
                >
                  <X className="size-4" />
                </button>
              </div>

              {cfg.support_note && (
                <p
                  className={cn(
                    "text-xs leading-relaxed rounded-2xl px-4 py-3 border",
                    isLight
                      ? "bg-slate-50 border-slate-200/70 text-slate-600"
                      : "bg-white/[0.03] border-white/[0.08] text-zinc-300"
                  )}
                >
                  {cfg.support_note}
                </p>
              )}

              {cfg.support_qr_url && (
                <div className="flex flex-col items-center gap-2 py-2">
                  <img
                    src={cfg.support_qr_url}
                    alt="客服二维码"
                    className="size-40 rounded-2xl border border-black/10 object-contain bg-white p-2 shadow-sm"
                  />
                  <span className={cn("text-[11px]", isLight ? "text-slate-500" : "text-zinc-400")}>
                    扫码添加客服微信 / 售后群
                  </span>
                </div>
              )}

              {hasContacts ? (
                <div className="space-y-2">
                  {[
                    { label: "客服微信", value: cfg.support_wechat, icon: MessageCircle },
                    { label: "Telegram", value: cfg.support_telegram, icon: Send },
                    { label: "客服 QQ", value: cfg.support_qq, icon: MessageCircle },
                    { label: "售后邮箱", value: cfg.support_email, icon: Mail },
                  ]
                    .filter((i) => i.value?.trim())
                    .map((item) => {
                      const Icon = item.icon;
                      return (
                        <div
                          key={item.label}
                          className={cn(
                            "flex items-center justify-between gap-2 rounded-2xl border px-3.5 py-2.5 text-xs",
                            isLight
                              ? "border-slate-200/80 bg-slate-50/70"
                              : "border-white/[0.08] bg-white/[0.03]"
                          )}
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <Icon className="size-3.5 text-emerald-500 shrink-0" />
                            <span className={cn("shrink-0", isLight ? "text-slate-500" : "text-zinc-400")}>
                              {item.label}
                            </span>
                            <span className="font-mono font-medium truncate">{item.value}</span>
                          </div>
                          <button
                            type="button"
                            onClick={() => copyContact(item.value, item.label)}
                            className={cn(
                              "inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] shrink-0 transition-colors cursor-pointer",
                              isLight
                                ? "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                                : "bg-white/[0.08] text-zinc-200 hover:bg-white/[0.14]"
                            )}
                          >
                            <Copy className="size-3" />
                            复制
                          </button>
                        </div>
                      );
                    })}
                </div>
              ) : (
                <div
                  className={cn(
                    "text-center text-xs py-4",
                    isLight ? "text-slate-500" : "text-zinc-400"
                  )}
                >
                  站长暂未在后台填写具体联系方式，请通过订单查询页自助提取卡密或联系管理员。
                </div>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export function LegalPolicyTriggers() {
  const cfg = usePublicSiteConfig();
  const { isLight } = useShopTheme();
  const [activeDoc, setActiveDoc] = React.useState<"terms" | "refund" | null>(null);

  const title = activeDoc === "terms" ? "购前须知与服务条款" : "售后与退款政策";
  const markdown =
    activeDoc === "terms"
      ? cfg?.terms_markdown || "付款后系统自动交付数字卡密或代理线路，凭下单邮箱与查单密码随时提取。"
      : cfg?.refund_policy_markdown || "充值失败自动退还卡密可重试；未核销卡密可联系客服协商，已核销数字商品不支持无理由退款。";

  return (
    <>
      <button
        type="button"
        onClick={() => setActiveDoc("terms")}
        className={cn(
          "transition-colors cursor-pointer",
          isLight ? "hover:text-slate-950" : "hover:text-zinc-200"
        )}
      >
        服务条款
      </button>
      <button
        type="button"
        onClick={() => setActiveDoc("refund")}
        className={cn(
          "transition-colors cursor-pointer",
          isLight ? "hover:text-slate-950" : "hover:text-zinc-200"
        )}
      >
        售后与退款政策
      </button>

      <AnimatePresence>
        {activeDoc && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setActiveDoc(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={{ type: "spring", stiffness: 420, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              className={cn(
                "shop-theme-menu w-full max-w-lg max-h-[82vh] overflow-y-auto rounded-3xl border p-6 space-y-4 shadow-2xl",
                isLight
                  ? "bg-white border-slate-200 text-slate-900"
                  : "bg-[#121318] border-white/[0.12] text-zinc-100"
              )}
            >
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-current/10">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  {activeDoc === "terms" ? (
                    <FileText className="size-4 text-sky-500" />
                  ) : (
                    <ShieldCheck className="size-4 text-emerald-500" />
                  )}
                  <span>{title}</span>
                </div>
                <button
                  type="button"
                  aria-label="关闭弹窗"
                  onClick={() => setActiveDoc(null)}
                  className="p-1.5 rounded-full opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="size-4" />
                </button>
              </div>
              <div
                className={cn(
                  "prose prose-sm max-w-none leading-relaxed",
                  isLight ? "prose-slate" : "prose-invert"
                )}
              >
                <ReactMarkdown remarkPlugins={[remarkGfm]}>{markdown}</ReactMarkdown>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
