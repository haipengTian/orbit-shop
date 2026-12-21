"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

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
