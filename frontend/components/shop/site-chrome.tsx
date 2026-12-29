"use client";

import * as React from "react";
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

  if (dismissed || !cfg?.announcement_enabled || !cfg.announcement_text?.trim()) {
    return null;
  }

  const toneClass =
    cfg.announcement_tone === "warning"
      ? isLight
        ? "bg-amber-50 border-amber-200 text-amber-900"
        : "bg-amber-500/12 border-amber-400/25 text-amber-200"
      : cfg.announcement_tone === "promo"
        ? isLight
          ? "bg-emerald-50 border-emerald-200 text-emerald-900"
          : "bg-emerald-500/12 border-emerald-400/25 text-emerald-200"
        : isLight
          ? "bg-sky-50 border-sky-200 text-sky-900"
          : "bg-sky-500/12 border-sky-400/25 text-sky-200";

  return (
    <div className={cn("relative z-40 border-b px-4 py-2 text-xs", toneClass)}>
      <div className="max-w-6xl mx-auto flex items-center justify-center gap-2 pr-6">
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
    </div>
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
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={cn(
          "shop-theme-trigger fixed bottom-5 right-5 z-40 inline-flex items-center gap-2 h-10 px-4 rounded-full border text-xs font-medium shadow-xl transition-all hover:scale-[1.03] active:scale-[0.98] cursor-pointer",
          isLight
            ? "bg-slate-900 text-white border-slate-800 hover:bg-slate-800 shadow-[0_12px_32px_rgba(15,23,42,0.22)]"
            : "bg-[#111520]/95 text-zinc-100 border-white/15 hover:border-sky-400/50 backdrop-blur-xl shadow-[0_12px_36px_rgba(0,0,0,0.65)]"
        )}
      >
        <Headphones className="size-4 text-emerald-400" />
        <span>在线客服</span>
      </button>

      {open && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "shop-theme-menu w-full max-w-md rounded-2xl border p-6 space-y-4 shadow-2xl animate-in fade-in-0 zoom-in-95 duration-150",
              isLight
                ? "bg-white border-slate-200 text-slate-900"
                : "bg-[#0e1118] border-white/12 text-zinc-100"
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="size-9 rounded-xl bg-emerald-500/15 border border-emerald-500/25 flex items-center justify-center text-emerald-500">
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
                  "p-1 rounded-lg transition-colors cursor-pointer",
                  isLight ? "text-slate-400 hover:text-slate-900" : "text-zinc-400 hover:text-white"
                )}
              >
                <X className="size-4" />
              </button>
            </div>

            {cfg.support_note && (
              <p
                className={cn(
                  "text-xs leading-relaxed rounded-xl px-3.5 py-2.5 border",
                  isLight
                    ? "bg-slate-50 border-slate-200/80 text-slate-600"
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
                  className="size-40 rounded-xl border border-black/10 object-contain bg-white p-1.5"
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
                          "flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs",
                          isLight
                            ? "border-slate-200 bg-slate-50/70"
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
                            "inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] shrink-0 transition-colors cursor-pointer",
                            isLight
                              ? "bg-white border border-slate-200 text-slate-700 hover:bg-slate-100"
                              : "bg-white/[0.06] text-zinc-200 hover:bg-white/[0.12]"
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
          </div>
        </div>
      )}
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
        className="hover:text-zinc-200 transition-colors cursor-pointer"
      >
        服务条款
      </button>
      <button
        type="button"
        onClick={() => setActiveDoc("refund")}
        className="hover:text-zinc-200 transition-colors cursor-pointer"
      >
        售后与退款政策
      </button>

      {activeDoc && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setActiveDoc(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className={cn(
              "shop-theme-menu w-full max-w-lg max-h-[82vh] overflow-y-auto rounded-2xl border p-6 space-y-4 shadow-2xl",
              isLight
                ? "bg-white border-slate-200 text-slate-900"
                : "bg-[#0e1118] border-white/12 text-zinc-100"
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
                className="p-1 rounded-lg opacity-70 hover:opacity-100 cursor-pointer"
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
          </div>
        </div>
      )}
    </>
  );
}
