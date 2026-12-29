"use client";

import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, Palette } from "lucide-react";
import { FloatingSupportWidget, SiteAnnouncementBar } from "@/components/shop/site-chrome";
import { VisitTracker } from "@/components/shop/visit-tracker";
import { cn } from "@/lib/utils";

export type ShopThemeId = "porcelain" | "obsidian" | "linen" | "aurora";

export interface ShopThemeOption {
  id: ShopThemeId;
  name: string;
  desc: string;
  mode: "dark" | "light";
  swatches: [string, string, string];
}

export const SHOP_THEMES: ShopThemeOption[] = [
  {
    id: "porcelain",
    name: "极简瓷白",
    desc: "Apple 旗舰纯净亮色",
    mode: "light",
    swatches: ["#fafafb", "#ffffff", "#111113"],
  },
  {
    id: "obsidian",
    name: "曜石深黑",
    desc: "哑光钛金深邃暗色",
    mode: "dark",
    swatches: ["#09090b", "#141519", "#34d399"],
  },
  {
    id: "linen",
    name: "暖白米纸",
    desc: "柔和奶油纸感风格",
    mode: "light",
    swatches: ["#f5f1e8", "#fffdf9", "#261e17"],
  },
  {
    id: "aurora",
    name: "深海午夜",
    desc: "静谧深蓝星夜暗色",
    mode: "dark",
    swatches: ["#080b18", "#10162d", "#38bdf8"],
  },
];

const STORAGE_KEY = "guapi_shop_theme_v2";
const CHANGE_EVENT = "guapi-shop-theme-change";

function isValidTheme(v: string | null): v is ShopThemeId {
  return v === "obsidian" || v === "porcelain" || v === "linen" || v === "aurora";
}

export function useShopTheme() {
  // Default to Apple Studio Porcelain (clean, high-trust retail aesthetic)
  const [theme, setThemeState] = React.useState<ShopThemeId>("porcelain");

  React.useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (isValidTheme(saved)) {
        setThemeState(saved);
      }
    } catch {
      // ignore storage errors
    }

    const onSync = (e: Event) => {
      const next = (e as CustomEvent<ShopThemeId>).detail;
      if (isValidTheme(next)) {
        setThemeState(next);
      }
    };
    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY && isValidTheme(e.newValue)) {
        setThemeState(e.newValue);
      }
    };
    window.addEventListener(CHANGE_EVENT, onSync);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener(CHANGE_EVENT, onSync);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const setTheme = React.useCallback((next: ShopThemeId) => {
    setThemeState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
    window.dispatchEvent(new CustomEvent<ShopThemeId>(CHANGE_EVENT, { detail: next }));
  }, []);

  const meta = SHOP_THEMES.find((t) => t.id === theme) || SHOP_THEMES[0];
  return { theme, setTheme, meta, isLight: meta.mode === "light" };
}

export function ShopThemePicker({ compact = false }: { compact?: boolean }) {
  const { theme, setTheme, meta, isLight } = useShopTheme();
  const [open, setOpen] = React.useState(false);
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onEsc);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onEsc);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-label="切换页面主题风格"
        aria-expanded={open}
        title={`当前主题：${meta.name}（点击切换）`}
        className={cn(
          "shop-theme-trigger inline-flex items-center gap-1.5 h-8 rounded-full border text-xs transition-all cursor-pointer active:scale-95",
          compact ? "px-2.5" : "px-2.5 sm:px-3",
          isLight
            ? "border-slate-900/10 bg-slate-900/[0.035] text-slate-700 hover:bg-slate-900/[0.07] hover:text-slate-950"
            : "border-white/[0.1] bg-white/[0.05] text-zinc-300 hover:bg-white/[0.1] hover:text-white"
        )}
      >
        <Palette className="size-3.5 shrink-0" />
        {!compact && <span className="hidden lg:inline">{meta.name}</span>}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 6, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 4, scale: 0.96 }}
            transition={{ type: "spring", stiffness: 460, damping: 32 }}
            className={cn(
              "shop-theme-menu absolute right-0 mt-2 w-56 rounded-2xl border p-1.5 z-50",
              isLight
                ? "bg-white/95 border-slate-900/10 text-slate-900 backdrop-blur-2xl shadow-[0_24px_60px_-16px_rgba(15,23,42,0.18)]"
                : "bg-[#121318]/95 border-white/[0.12] text-zinc-100 backdrop-blur-2xl shadow-[0_24px_60px_-16px_rgba(0,0,0,0.8)]"
            )}
          >
            <div
              className={cn(
                "px-2.5 py-1.5 text-[10px] font-medium uppercase tracking-wider",
                isLight ? "text-slate-400" : "text-zinc-500"
              )}
            >
              外观主题
            </div>
            <div className="space-y-0.5">
              {SHOP_THEMES.map((item) => {
                const active = item.id === theme;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTheme(item.id);
                      setOpen(false);
                    }}
                    className={cn(
                      "w-full flex items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors cursor-pointer",
                      active
                        ? isLight
                          ? "bg-slate-900/[0.06] text-slate-950"
                          : "bg-white/[0.09] text-white"
                        : isLight
                          ? "hover:bg-slate-900/[0.035] text-slate-700"
                          : "hover:bg-white/[0.05] text-zinc-300"
                    )}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="inline-flex items-center -space-x-1 shrink-0">
                        {item.swatches.map((hex, i) => (
                          <span
                            key={i}
                            className="size-3.5 rounded-full ring-1 ring-black/15"
                            style={{ backgroundColor: hex }}
                          />
                        ))}
                      </span>
                      <div className="min-w-0">
                        <div className="text-xs font-medium leading-tight">{item.name}</div>
                        <div
                          className={cn(
                            "text-[10px] mt-0.5 leading-tight",
                            isLight ? "text-slate-500" : "text-zinc-400"
                          )}
                        >
                          {item.desc}
                        </div>
                      </div>
                    </div>
                    {active && (
                      <Check
                        className={cn(
                          "size-3.5 shrink-0",
                          isLight ? "text-slate-900" : "text-emerald-400"
                        )}
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

export function ShopShell({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  const { theme, isLight } = useShopTheme();
  return (
    <div
      data-shop-theme={theme}
      className={cn(
        "shop-shell relative min-h-screen flex flex-col transition-colors duration-300 antialiased",
        isLight
          ? "selection:bg-slate-900/12"
          : "dark obsidian-scope text-zinc-100 selection:bg-white/20",
        className
      )}
    >
      <VisitTracker />
      <SiteAnnouncementBar />
      {children}
      <FloatingSupportWidget />
    </div>
  );
}
