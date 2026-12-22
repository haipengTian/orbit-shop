"use client";

import * as React from "react";
import { AlertCircle } from "lucide-react";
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
        "group relative rounded-[20px] p-[1px] bg-white/[0.08] transition-all duration-300",
        "hover:bg-white/[0.12]",
        className
      )}
    >
      {/* Dynamic cursor-tracking laser border rim */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 rounded-[20px] transition-opacity duration-300"
        style={{
          opacity: "var(--spot-o)",
          background:
            "radial-gradient(280px circle at var(--mx) var(--my), rgba(var(--spot-rgb), 0.75), transparent 68%)",
        }}
      />

      {/* Inner dark obsidian surface */}
      <div
        className={cn(
          "relative h-full w-full overflow-hidden rounded-[19px] bg-[#0a0c11]/95 backdrop-blur-md",
          innerClassName
        )}
      >
        {/* Top subtle glass bevel */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/[0.14] to-transparent"
        />

        {/* Dynamic inner surface specular spotlight */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 transition-opacity duration-300"
          style={{
            opacity: "var(--spot-o)",
            background:
              "radial-gradient(360px circle at var(--mx) var(--my), rgba(var(--spot-rgb), 0.11), transparent 65%)",
          }}
        />

        <div className="relative z-10 h-full flex flex-col">{children}</div>
      </div>
    </div>
  );
}
