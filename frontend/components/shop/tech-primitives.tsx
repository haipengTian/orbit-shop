"use client";

import * as React from "react";
import { AlertCircle } from "lucide-react";
import { useShopTheme } from "@/components/shop/shop-theme";
import { cn } from "@/lib/utils";

export const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(val: string): boolean {
  return EMAIL_REGEX.test(val.trim());
}

export const TECH_INPUT_CLASS =
  "h-10 rounded-xl bg-[#0b0c10] border border-white/[0.1] text-xs text-zinc-100 placeholder:text-zinc-500 shadow-none transition-all focus-visible:outline-none focus-visible:border-sky-400/55 focus-visible:ring-2 focus-visible:ring-sky-400/15";

export const TECH_INPUT_ERROR_CLASS =
  "border-rose-400/60 bg-rose-500/[0.04] focus-visible:border-rose-400/80 focus-visible:ring-rose-400/20";

/** Styled inline field validation message replacing native browser popups */
export function TechFieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-center gap-1.5 rounded-xl border border-rose-400/25 bg-rose-500/[0.08] px-3 py-1.5 text-[11px] leading-snug text-rose-200 animate-in fade-in-0 slide-in-from-top-1 duration-150"
    >
      <AlertCircle className="size-3.5 shrink-0 text-rose-400" />
      <span>{message}</span>
    </div>
  );
}

/**
 * Refined Apple / Swiss Studio Backdrop:
 * Zero AI-template coordinate grids, zero loud neon blobs — pure sculpted studio tone
 * with whisper-soft directional illumination.
 */
export function TechBackdrop() {
  const { theme } = useShopTheme();

  if (theme === "porcelain") {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#fafafb]"
      >
        {/* Ultra-soft studio overhead wash */}
        <div
          className="absolute -top-48 left-1/2 -translate-x-1/2 h-[540px] w-[1260px] rounded-full blur-3xl opacity-80"
          style={{
            background:
              "radial-gradient(ellipse 65% 58% at 50% 25%, rgba(226, 232, 240, 0.7), rgba(241, 245, 249, 0.35) 55%, transparent 100%)",
          }}
        />
      </div>
    );
  }

  if (theme === "linen") {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#f5f1e8]"
      >
        <div
          className="absolute -top-44 left-1/2 -translate-x-1/2 h-[520px] w-[1200px] rounded-full blur-3xl opacity-75"
          style={{
            background:
              "radial-gradient(ellipse 62% 55% at 50% 25%, rgba(235, 221, 198, 0.65), rgba(245, 241, 232, 0.25) 60%, transparent 100%)",
          }}
        />
      </div>
    );
  }

  if (theme === "aurora") {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#080b18]"
      >
        <div
          className="absolute -top-40 left-1/2 -translate-x-1/2 h-[520px] w-[1200px] rounded-full blur-3xl opacity-80"
          style={{
            background:
              "radial-gradient(ellipse 58% 50% at 50% 25%, rgba(56, 189, 248, 0.14), rgba(99, 102, 241, 0.08) 55%, transparent 100%)",
          }}
        />
      </div>
    );
  }

  // Obsidian Titanium Studio Dark (clean matte carbon, zero grid)
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#09090b]"
    >
      <div
        className="absolute -top-44 left-1/2 -translate-x-1/2 h-[520px] w-[1180px] rounded-full blur-3xl opacity-75"
        style={{
          background:
            "radial-gradient(ellipse 60% 52% at 50% 25%, rgba(255, 255, 255, 0.06), rgba(161, 161, 170, 0.025) 55%, transparent 100%)",
        }}
      />
    </div>
  );
}

const SPOTLIGHT_ACCENT_RGB: Record<string, string> = {
  emerald: "16, 185, 129",
  blue: "14, 165, 233",
  violet: "139, 92, 246",
  amber: "217, 119, 6",
  neutral: "161, 161, 170",
};

/**
 * Refined Flagship Surface Card:
 * Clean Apple/Swiss elevation with whisper-quiet specular border highlight on pointer hover.
 */
export function SpotlightCard({
  children,
  accent = "neutral",
  className,
  innerClassName,
  onClick,
}: {
  children: React.ReactNode;
  accent?: string;
  className?: string;
  innerClassName?: string;
  onClick?: () => void;
}) {
  const ref = React.useRef<HTMLDivElement>(null);
  const { theme, isLight } = useShopTheme();
  const rgb = SPOTLIGHT_ACCENT_RGB[accent] || SPOTLIGHT_ACCENT_RGB.neutral;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    el.style.setProperty("--mx", `${e.clientX - rect.left}px`);
    el.style.setProperty("--my", `${e.clientY - rect.top}px`);
    el.style.setProperty("--spot-o", "1");
  };

  const handlePointerLeave = () => {
    const el = ref.current;
    if (!el) return;
    el.style.setProperty("--spot-o", "0");
  };

  const outerSurface =
    theme === "porcelain"
      ? "bg-slate-900/[0.075] hover:bg-slate-900/[0.12] shadow-[0_2px_8px_-2px_rgba(15,23,42,0.05),0_18px_40px_-24px_rgba(15,23,42,0.12)] hover:shadow-[0_4px_12px_-2px_rgba(15,23,42,0.06),0_26px_54px_-22px_rgba(15,23,42,0.18)]"
      : theme === "linen"
        ? "bg-stone-900/[0.085] hover:bg-stone-900/[0.14] shadow-[0_2px_8px_-2px_rgba(68,51,34,0.05),0_18px_40px_-24px_rgba(68,51,34,0.12)] hover:shadow-[0_4px_14px_-2px_rgba(68,51,34,0.08),0_24px_50px_-22px_rgba(68,51,34,0.18)]"
        : theme === "aurora"
          ? "bg-indigo-200/[0.12] hover:bg-indigo-200/[0.2] shadow-[0_20px_50px_-28px_rgba(0,0,0,0.85)]"
          : "bg-white/[0.08] hover:bg-white/[0.13] shadow-[0_20px_50px_-28px_rgba(0,0,0,0.9)]";

  const innerSurface =
    theme === "porcelain"
      ? "bg-white"
      : theme === "linen"
        ? "bg-[#fffdf9]"
        : theme === "aurora"
          ? "bg-[#0e1326]/95 backdrop-blur-md"
          : "bg-[#121316]/95 backdrop-blur-md";

  return (
    <div
      ref={ref}
      onPointerMove={handlePointerMove}
      onPointerLeave={handlePointerLeave}
      onClick={onClick}
      style={
        {
          "--mx": "50%",
          "--my": "0%",
          "--spot-o": "0",
          "--spot-rgb": rgb,
        } as React.CSSProperties
      }
      className={cn(
        "group relative rounded-[24px] p-[1px] transition-all duration-300",
        outerSurface,
        className
      )}
    >
      {/* Whisper-subtle border highlight */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[24px] transition-opacity duration-300"
        style={{
          opacity: "var(--spot-o)",
          background: isLight
            ? "radial-gradient(280px circle at var(--mx) var(--my), rgba(var(--spot-rgb), 0.34), transparent 70%)"
            : "radial-gradient(280px circle at var(--mx) var(--my), rgba(var(--spot-rgb), 0.48), transparent 70%)",
        }}
      />

      {/* Inner surface */}
      <div
        className={cn(
          "relative h-full w-full overflow-hidden rounded-[23px]",
          innerSurface,
          innerClassName
        )}
      >
        {!isLight && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/[0.12] to-transparent"
          />
        )}

        {/* Whisper-soft surface reflection */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: "var(--spot-o)",
            background: isLight
              ? "radial-gradient(360px circle at var(--mx) var(--my), rgba(var(--spot-rgb), 0.045), transparent 68%)"
              : "radial-gradient(360px circle at var(--mx) var(--my), rgba(var(--spot-rgb), 0.07), transparent 68%)",
          }}
        />

        <div className="relative z-10 h-full flex flex-col">{children}</div>
      </div>
    </div>
  );
}
