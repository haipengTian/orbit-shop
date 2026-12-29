"use client";

import * as React from "react";
import { Check, Palette } from "lucide-react";
import { FloatingSupportWidget, SiteAnnouncementBar } from "@/components/shop/site-chrome";
import { cn } from "@/lib/utils";

export type ShopThemeId = "obsidian" | "porcelain" | "linen" | "aurora";

export interface ShopThemeOption {
  id: ShopThemeId;
  name: string;
  desc: string;
  mode: "dark" | "light";
  swatches: [string, string, string];
}

export const SHOP_THEMES: ShopThemeOption[] = [
  {
    id: "obsidian",
    name: "曜石黑",
    desc: "深邃极客暗色",
    mode: "dark",
    swatches: ["#050608", "#11151d", "#34d399"],
  },
  {
    id: "porcelain",
    name: "极简瓷白",
    desc: "清爽纯净亮色",
    mode: "light",
    swatches: ["#f5f7fa", "#ffffff", "#0f172a"],
  },
  {
    id: "linen",
    name: "暖白米纸",
    desc: "柔和奶油纸感",
    mode: "light",
    swatches: ["#f6f2ea", "#fffdf9", "#c2783a"],
  },
  {
    id: "aurora",
    name: "深海极光",
    desc: "冷调蓝紫星云",
    mode: "dark",
    swatches: ["#06091a", "#0f1738", "#38bdf8"],
  },
];

const STORAGE_KEY = "guapi_shop_theme";
const CHANGE_EVENT = "guapi-shop-theme-change";

function isValidTheme(v: string | null): v is ShopThemeId {
  return v === "obsidian" || v === "porcelain" || v === "linen" || v === "aurora";
}

export function useShopTheme() {
  const [theme, setThemeState] = React.useState<ShopThemeId>("obsidian");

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
          "shop-theme-trigger inline-flex items-center gap-1.5 h-8 rounded-full border text-xs transition-colors cursor-pointer",
          compact ? "px-2.5" : "px-2.5 sm:px-3",
          isLight
            ? "border-slate-900/12 bg-slate-900/[0.04] text-slate-700 hover:bg-slate-900/[0.08] hover:text-slate-950"
            : "border-white/[0.1] bg-white/[0.05] text-zinc-300 hover:bg-white/[0.1] hover:text-white"
        )}
      >
        <Palette className="size-3.5 shrink-0" />
        {!compact && <span className="hidden lg:inline">{meta.name}</span>}
      </button>

      {open && (
        <div
          className={cn(
            "shop-theme-menu absolute right-0 mt-2 w-52 rounded-2xl border p-1.5 shadow-2xl z-50 animate-in fade-in-0 zoom-in-95 duration-150",
            isLight
              ? "bg-white/95 border-slate-900/10 text-slate-900 backdrop-blur-xl shadow-[0_18px_48px_rgba(15,23,42,0.14)]"
              : "bg-[#0d1018]/95 border-white/[0.12] text-zinc-100 backdrop-blur-xl shadow-[0_20px_56px_rgba(0,0,0,0.75)]"
          )}
        >
          <div
            className={cn(
              "px-2.5 py-1.5 text-[10px] font-medium uppercase tracking-wider",
              isLight ? "text-slate-500" : "text-zinc-500"
            )}
          >
            选择页面样式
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
                        ? "bg-slate-900/[0.07] text-slate-950"
                        : "bg-white/[0.1] text-white"
                      : isLight
                        ? "hover:bg-slate-900/[0.04] text-slate-700"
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
        </div>
      )}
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
        "shop-shell relative min-h-screen flex flex-col transition-colors duration-300",
        isLight
          ? "selection:bg-sky-500/20"
          : "dark obsidian-scope text-zinc-100 selection:bg-sky-400/25",
        className
      )}
    >
      <SiteAnnouncementBar />
      {children}
      <FloatingSupportWidget />
    </div>
  );
}
