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
  "h-10 rounded-xl bg-[#07090d] border border-white/[0.1] text-xs text-zinc-100 placeholder:text-zinc-500 shadow-none transition-all focus-visible:outline-none focus-visible:border-sky-400/55 focus-visible:ring-2 focus-visible:ring-sky-400/15";

export const TECH_INPUT_ERROR_CLASS =
  "border-rose-400/60 bg-rose-500/[0.04] focus-visible:border-rose-400/80 focus-visible:ring-rose-400/20";

/** Obsidian-styled inline field validation message replacing native white browser popups */
export function TechFieldError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="flex items-center gap-1.5 rounded-lg border border-rose-400/25 bg-rose-500/[0.08] px-2.5 py-1.5 text-[11px] leading-snug text-rose-200 animate-in fade-in-0 slide-in-from-top-1 duration-150"
    >
      <AlertCircle className="size-3.5 shrink-0 text-rose-400" />
      <span>{message}</span>
    </div>
  );
}

/**
 * Linear / Vercel Obsidian Architectural Backdrop:
 * Deep #050608 canvas + precision 48px coordinate grid masked at the top
 * + restrained horizon cold-cyan/emerald atmospheric glow.
 */
export function TechBackdrop() {
  const { theme } = useShopTheme();

  if (theme === "porcelain") {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#f5f7fa]"
      >
        <div
          className="absolute -top-36 left-1/2 -translate-x-1/2 h-[440px] w-[1120px] rounded-full opacity-90 blur-3xl"
          style={{
            background:
              "radial-gradient(ellipse 62% 55% at 50% 35%, rgba(56, 189, 248, 0.16), rgba(16, 185, 129, 0.09) 48%, rgba(99, 102, 241, 0.07) 75%, transparent 100%)",
          }}
        />
        <div
          className="absolute inset-0 opacity-[0.55]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(15,23,42,0.04) 1px, transparent 1px), linear-gradient(to bottom, rgba(15,23,42,0.04) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
            maskImage:
              "radial-gradient(ellipse 85% 65% at 50% 0%, #000 30%, rgba(0,0,0,0.2) 70%, transparent 100%)",
            WebkitMaskImage:
              "radial-gradient(ellipse 85% 65% at 50% 0%, #000 30%, rgba(0,0,0,0.2) 70%, transparent 100%)",
          }}
        />
      </div>
    );
  }

  if (theme === "linen") {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#f6f2ea]"
      >
        <div
          className="absolute -top-32 left-1/2 -translate-x-1/2 h-[440px] w-[1100px] rounded-full opacity-90 blur-3xl"
          style={{
            background:
              "radial-gradient(ellipse 60% 55% at 50% 30%, rgba(217, 119, 6, 0.14), rgba(234, 88, 12, 0.07) 48%, rgba(16, 185, 129, 0.04) 76%, transparent 100%)",
          }}
        />
        <div
          className="absolute inset-0 opacity-[0.45]"
          style={{
            backgroundImage:
              "radial-gradient(rgba(120, 96, 72, 0.12) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
            maskImage:
              "radial-gradient(ellipse 85% 65% at 50% 0%, #000 25%, rgba(0,0,0,0.18) 70%, transparent 100%)",
            WebkitMaskImage:
              "radial-gradient(ellipse 85% 65% at 50% 0%, #000 25%, rgba(0,0,0,0.18) 70%, transparent 100%)",
          }}
        />
      </div>
    );
  }

  if (theme === "aurora") {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#06091a]"
      >
        <div
          className="absolute -top-32 left-1/2 -translate-x-1/2 h-[500px] w-[1240px] rounded-full opacity-95 blur-3xl"
          style={{
            background:
              "radial-gradient(ellipse 58% 52% at 38% 32%, rgba(56, 189, 248, 0.24), transparent 65%), radial-gradient(ellipse 52% 48% at 68% 28%, rgba(139, 92, 246, 0.24), transparent 65%)",
          }}
        />
        <div
          className="absolute inset-0 opacity-[0.45]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(148,163,184,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(148,163,184,0.06) 1px, transparent 1px)",
            backgroundSize: "48px 48px",
            maskImage:
              "radial-gradient(ellipse 85% 65% at 50% 0%, #000 35%, rgba(0,0,0,0.22) 72%, transparent 100%)",
            WebkitMaskImage:
              "radial-gradient(ellipse 85% 65% at 50% 0%, #000 35%, rgba(0,0,0,0.22) 72%, transparent 100%)",
          }}
        />
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-indigo-400/50 to-transparent" />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden bg-[#050608]"
    >
      {/* Top atmospheric horizon glow (restrained Linear/Vercel precision aura) */}
      <div
        className="absolute -top-32 left-1/2 -translate-x-1/2 h-[420px] w-[1080px] rounded-full opacity-90 blur-3xl"
        style={{
          background:
            "radial-gradient(ellipse 60% 55% at 50% 35%, rgba(56, 189, 248, 0.14), rgba(16, 185, 129, 0.08) 45%, rgba(139, 92, 246, 0.05) 70%, transparent 100%)",
        }}
      />

      {/* Precision 48px architectural coordinate grid (radial-masked toward top center) */}
      <div
        className="absolute inset-0 opacity-[0.42]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(255,255,255,0.045) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.045) 1px, transparent 1px)",
          backgroundSize: "48px 48px",
          maskImage:
            "radial-gradient(ellipse 85% 65% at 50% 0%, #000 35%, rgba(0,0,0,0.25) 72%, transparent 100%)",
          WebkitMaskImage:
            "radial-gradient(ellipse 85% 65% at 50% 0%, #000 35%, rgba(0,0,0,0.25) 72%, transparent 100%)",
        }}
      />

      {/* Subtle top laser hairline */}
      <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-sky-400/30 to-transparent" />
    </div>
  );
}

const SPOTLIGHT_ACCENT_RGB: Record<string, string> = {
  emerald: "52, 211, 153",
  blue: "56, 189, 248",
  violet: "167, 139, 250",
  amber: "235, 185, 117",
  neutral: "228, 228, 231",
};

/**
 * 60fps CSS-variable cursor-tracking Spotlight Card:
 * Zero React re-renders on mousemove; drives both laser border rim + inner specular glow.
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
      ? "bg-slate-900/[0.08] hover:bg-slate-900/[0.14] shadow-[0_8px_30px_-16px_rgba(15,23,42,0.16)]"
      : theme === "linen"
        ? "bg-stone-900/[0.09] hover:bg-stone-900/[0.15] shadow-[0_8px_30px_-16px_rgba(68,51,34,0.14)]"
        : theme === "aurora"
          ? "bg-indigo-300/[0.14] hover:bg-sky-300/[0.22]"
          : "bg-white/[0.08] hover:bg-white/[0.12]";

  const innerSurface =
    theme === "porcelain"
      ? "bg-white"
      : theme === "linen"
        ? "bg-[#fffdf9]"
        : theme === "aurora"
          ? "bg-[#0c1229]/95 backdrop-blur-md"
          : "bg-[#0a0c11]/95 backdrop-blur-md";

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
        "group relative rounded-[20px] p-[1px] transition-all duration-300",
        outerSurface,
        className
      )}
    >
      {/* Dynamic cursor-tracking laser border rim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[20px] transition-opacity duration-300"
        style={{
          opacity: "var(--spot-o)",
          background: isLight
            ? "radial-gradient(280px circle at var(--mx) var(--my), rgba(var(--spot-rgb), 0.55), transparent 68%)"
            : "radial-gradient(280px circle at var(--mx) var(--my), rgba(var(--spot-rgb), 0.75), transparent 68%)",
        }}
      />

      {/* Inner surface */}
      <div
        className={cn(
          "relative h-full w-full overflow-hidden rounded-[19px]",
          innerSurface,
          innerClassName
        )}
      >
        {/* Top subtle glass bevel */}
        {!isLight && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/[0.14] to-transparent"
          />
        )}

        {/* Dynamic inner surface specular spotlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: "var(--spot-o)",
            background: isLight
              ? "radial-gradient(360px circle at var(--mx) var(--my), rgba(var(--spot-rgb), 0.08), transparent 65%)"
              : "radial-gradient(360px circle at var(--mx) var(--my), rgba(var(--spot-rgb), 0.11), transparent 65%)",
          }}
        />

        <div className="relative z-10 h-full flex flex-col">{children}</div>
      </div>
    </div>
  );
}
