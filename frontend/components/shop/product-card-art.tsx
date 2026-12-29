"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

/** Authentic minimal OpenAI geometric knot mark (monochrome vector) */
export function OpenAIMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M22.2819 9.8211a5.9847 5.9847 0 0 0-.5157-4.9108 6.0462 6.0462 0 0 0-6.5098-2.9A6.0651 6.0651 0 0 0 4.9807 4.1818a5.9847 5.9847 0 0 0-3.9977 2.9 6.0462 6.0462 0 0 0 .7427 7.0966 5.98 5.98 0 0 0 .511 4.9107 6.051 6.051 0 0 0 6.5146 2.9001A5.9847 5.9847 0 0 0 13.2599 24a6.0557 6.0557 0 0 0 5.7718-4.2058 5.9894 5.9894 0 0 0 3.9977-2.9001 6.0557 6.0557 0 0 0-.7475-7.0729zm-9.022 12.6081a4.4755 4.4755 0 0 1-2.8764-1.0408l.1419-.0804 4.7783-2.7582a.7948.7948 0 0 0 .3927-.6813v-6.7369l2.02 1.1686a.071.071 0 0 1 .038.052v5.5826a4.504 4.504 0 0 1-4.4945 4.4944zm-9.6607-4.1254a4.4708 4.4708 0 0 1-.5346-3.0137l.142.0852 4.783 2.7582a.7712.7712 0 0 0 .7806 0l5.8428-3.3685v2.3324a.0804.0804 0 0 1-.0332.0615L9.74 19.9502a4.4992 4.4992 0 0 1-6.1408-1.6464zM2.3408 7.8956a4.485 4.485 0 0 1 2.3655-1.9728V11.6a.7664.7664 0 0 0 .3879.6765l5.8144 3.3543-2.0201 1.1685a.0757.0757 0 0 1-.071 0l-4.8303-2.7865A4.504 4.504 0 0 1 2.3408 7.872zm16.5963 3.8558L13.1038 8.364 15.1192 7.2a.0757.0757 0 0 1 .071 0l4.8303 2.7913a4.4944 4.4944 0 0 1-.6765 8.1042v-5.6772a.79.79 0 0 0-.407-.667zm2.0107-3.0231l-.142-.0852-4.7735-2.7818a.7759.7759 0 0 0-.7854 0L9.409 9.2297V6.8974a.0662.0662 0 0 1 .0284-.0615l4.8303-2.7866a4.4992 4.4992 0 0 1 6.6802 4.66zM8.3065 12.863l-2.02-1.1638a.0804.0804 0 0 1-.038-.0567V6.0742a4.4992 4.4992 0 0 1 7.3757-3.4537l-.142.0805L8.704 5.459a.7948.7948 0 0 0-.3927.6813zm1.0976-2.3654l2.602-1.4998 2.6069 1.4998v2.9994l-2.5974 1.4997-2.6067-1.4997Z" />
    </svg>
  );
}

/** Minimal geometric slash mark for Grok */
export function GrokMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true" className={className}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M7.5 16.5L16.5 7.5" strokeLinecap="round" />
    </svg>
  );
}

/** 4-point Gemini star mark */
export function GeminiMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M12 2C12.8 7.6 16.4 11.2 22 12C16.4 12.8 12.8 16.4 12 22C11.2 16.4 7.6 12.8 2 12C7.6 11.2 11.2 7.6 12 2Z" />
    </svg>
  );
}

/** Anthropic / Claude radial burst mark */
export function ClaudeMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" aria-hidden="true" className={className}>
      <path d="M12 3v18M3 12h18M5.6 5.6l12.8 12.8M18.4 5.6L5.6 18.4" />
    </svg>
  );
}

/** Terminal brackets mark for opencode / Devin */
export function CodeMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M8 7L3 12l5 5M16 7l5 5-5 5M13.5 5l-3 14" />
    </svg>
  );
}

/** Network globe mark for Static Residential Proxy IP */
export function ProxyMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" aria-hidden="true" className={className}>
      <circle cx="12" cy="12" r="9" />
      <ellipse cx="12" cy="12" rx="4" ry="9" />
      <path d="M3 12h18M5 7.5h14M5 16.5h14" />
    </svg>
  );
}

/** Diamond crest mark for Hermes / X */
export function CrestMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d="M12 3L20 12L12 21L4 12Z" />
      <circle cx="12" cy="12" r="2.2" fill="currentColor" />
    </svg>
  );
}

/** Subtle physical EMV chip engraving */
function CardChipMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 24" fill="none" aria-hidden="true" className={className}>
      <rect x="1" y="1" width="30" height="22" rx="4.5" stroke="currentColor" strokeWidth="1.2" />
      <path d="M1 9H11M21 9H31M1 15H11M21 15H31M11 1V23M21 1V23" stroke="currentColor" strokeWidth="1" opacity="0.7" />
    </svg>
  );
}

/** Subtle contactless NFC arc engraving */
function ContactlessMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true" className={className}>
      <path d="M5.5 5.5a3.6 3.6 0 0 1 0 5" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M8.2 3.8a6 6 0 0 1 0 8.4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M10.9 2.2a8.3 8.3 0 0 1 0 11.6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    </svg>
  );
}

type CardFinish = "emerald_carbon" | "cyan_slate" | "indigo_titanium" | "obsidian_gold";

const FINISH_MAP: Record<
  CardFinish,
  {
    surface: string;
    border: string;
    laserLine: string;
    dotColor: string;
    logoColor: string;
    titleColor: string;
    metaColor: string;
    numberColor: string;
    pillBg: string;
    chipColor: string;
    glow: string;
    holoRgb: string;
  }
> = {
  // Carbon Obsidian + Laser Emerald (Plus)
  emerald_carbon: {
    surface: "bg-gradient-to-br from-[#0e1b17] via-[#09110f] to-[#060809]",
    border: "border-emerald-400/20",
    laserLine: "via-emerald-400/90",
    dotColor: "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]",
    logoColor: "text-emerald-300",
    titleColor: "text-white",
    metaColor: "text-emerald-200/60",
    numberColor: "text-emerald-200/35",
    pillBg: "bg-emerald-400/[0.08] border-emerald-400/25 text-emerald-200",
    chipColor: "text-emerald-300/45",
    glow: "radial-gradient(90% 80% at 100% 0%, rgba(16, 185, 129, 0.24), transparent 68%)",
    holoRgb: "52, 211, 153",
  },
  // Anodized Gunmetal + Laser Ice-Cyan (Pro 5x / 10x)
  cyan_slate: {
    surface: "bg-gradient-to-br from-[#0d1826] via-[#090f18] to-[#06080b]",
    border: "border-sky-400/20",
    laserLine: "via-sky-400/90",
    dotColor: "bg-sky-400 shadow-[0_0_8px_rgba(56,189,248,0.9)]",
    logoColor: "text-sky-300",
    titleColor: "text-white",
    metaColor: "text-sky-200/60",
    numberColor: "text-sky-200/35",
    pillBg: "bg-sky-400/[0.08] border-sky-400/25 text-sky-200",
    chipColor: "text-sky-300/45",
    glow: "radial-gradient(90% 80% at 100% 0%, rgba(56, 189, 248, 0.25), transparent 68%)",
    holoRgb: "56, 189, 248",
  },
  // Midnight Titanium + Laser Electric-Violet (Pro 20x)
  indigo_titanium: {
    surface: "bg-gradient-to-br from-[#161129] via-[#0d0a18] to-[#07060b]",
    border: "border-violet-400/22",
    laserLine: "via-violet-400/90",
    dotColor: "bg-violet-400 shadow-[0_0_8px_rgba(167,139,250,0.9)]",
    logoColor: "text-violet-300",
    titleColor: "text-white",
    metaColor: "text-violet-200/60",
    numberColor: "text-violet-200/35",
    pillBg: "bg-violet-400/[0.08] border-violet-400/25 text-violet-200",
    chipColor: "text-violet-300/45",
    glow: "radial-gradient(90% 80% at 100% 0%, rgba(167, 139, 250, 0.25), transparent 68%)",
    holoRgb: "167, 139, 250",
  },
  // Brushed Obsidian + Laser Champagne-Gold (Pro 25x / 50x Flagship)
  obsidian_gold: {
    surface: "bg-gradient-to-br from-[#1e170e] via-[#120e09] to-[#080706]",
    border: "border-[#ebb975]/28",
    laserLine: "via-[#f3cb8f]/95",
    dotColor: "bg-[#ebb975] shadow-[0_0_8px_rgba(235,185,117,0.9)]",
    logoColor: "text-[#f2c98a]",
    titleColor: "text-[#fff7ea]",
    metaColor: "text-[#d4b68c]/70",
    numberColor: "text-[#ebb975]/40",
    pillBg: "bg-[#ebb975]/[0.1] border-[#ebb975]/28 text-[#f6d5a2]",
    chipColor: "text-[#ebb975]/50",
    glow: "radial-gradient(90% 80% at 100% 0%, rgba(235, 185, 117, 0.28), transparent 68%)",
    holoRgb: "235, 185, 117",
  },
};

function resolveFinish(accentColor?: string): CardFinish {
  switch (accentColor) {
    case "blue":
      return "cyan_slate";
    case "violet":
      return "indigo_titanium";
    case "amber":
      return "obsidian_gold";
    default:
      return "emerald_carbon";
  }
}

export function ProductCardArt({
  serviceCode,
  planBadge,
  planType,
  paymentRegion,
  accentColor,
  badgeText,
  size = "md",
  className,
}: {
  serviceCode?: string;
  planBadge?: string;
  planType?: string;
  paymentRegion?: string;
  accentColor?: string;
  badgeText?: string;
  size?: "md" | "lg";
  className?: string;
}) {
  const cardRef = React.useRef<HTMLDivElement>(null);
  const finish = FINISH_MAP[resolveFinish(accentColor)];
  const svc = (serviceCode || "chatgpt").toLowerCase();
  const isProxy = svc === "proxy";
  const brandInfo = (() => {
    switch (svc) {
      case "gemini":
        return { org: "GOOGLE AI", name: "Gemini", Mark: GeminiMark };
      case "claude":
        return { org: "ANTHROPIC", name: "Claude", Mark: ClaudeMark };
      case "grok":
        return { org: "X.AI", name: "Grok", Mark: GrokMark };
      case "nous":
        return { org: "NOUS RESEARCH", name: "Hermes", Mark: CrestMark };
      case "opencode":
        return { org: "OPENCODE.AI", name: "opencode", Mark: CodeMark };
      case "x":
        return { org: "X PREMIUM", name: "X", Mark: CrestMark };
      case "devin":
        return { org: "COGNITION", name: "Devin", Mark: CodeMark };
      case "proxy":
        return { org: "STATIC ISP", name: "静态家宽", Mark: ProxyMark };
      default:
        return { org: "OPENAI", name: "ChatGPT", Mark: OpenAIMark };
    }
  })();

  const shortCode = (planBadge || planType || "PLUS")
    .replace(/^gpt-?/i, "")
    .replace(/^pro-?/i, "")
    .replace(/\s+/g, "")
    .toUpperCase()
    .slice(0, 6);
  const displayTier = `${brandInfo.name} ${planBadge || planType || "Plus"}`;

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = cardRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width;
    const py = (e.clientY - rect.top) / rect.height;
    const rx = (0.5 - py) * 7;
    const ry = (px - 0.5) * 7;
    el.style.setProperty("--rx", `${rx.toFixed(2)}deg`);
    el.style.setProperty("--ry", `${ry.toFixed(2)}deg`);
    el.style.setProperty("--gx", `${(px * 100).toFixed(1)}%`);
    el.style.setProperty("--gy", `${(py * 100).toFixed(1)}%`);
    el.style.setProperty("--go", "1");
  };

  const handlePointerLeave = () => {
    const el = cardRef.current;
    if (!el) return;
    el.style.setProperty("--rx", "0deg");
    el.style.setProperty("--ry", "0deg");
    el.style.setProperty("--go", "0");
  };

  return (
    <div style={{ perspective: "900px" }} className="card-art-preserve w-full">
      <div
        ref={cardRef}
        onPointerMove={handlePointerMove}
        onPointerLeave={handlePointerLeave}
        style={
          {
            "--rx": "0deg",
            "--ry": "0deg",
            "--gx": "50%",
            "--gy": "0%",
            "--go": "0",
            transform: "rotateX(var(--rx)) rotateY(var(--ry))",
          } as React.CSSProperties
        }
        className={cn(
          "relative w-full overflow-hidden rounded-[14px] border select-none flex flex-col justify-between transition-transform duration-200 ease-out will-change-transform",
          size === "lg" ? "aspect-[1.62/1] p-6" : "aspect-[1.85/1] p-4",
          finish.surface,
          finish.border,
          className
        )}
      >
        {/* Top laser-etched energy beam */}
        <div
          className={cn(
            "pointer-events-none absolute inset-x-0 top-0 h-[1.5px] bg-gradient-to-r from-transparent to-transparent",
            finish.laserLine
          )}
        />

        {/* Ambient metallic corner glow */}
        <div
          className="pointer-events-none absolute inset-0"
          style={{ background: finish.glow }}
        />

        {/* Precision micro-grid etched inside the card */}
        <div
          className="pointer-events-none absolute inset-0 opacity-[0.18]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(255,255,255,0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.08) 1px, transparent 1px)",
            backgroundSize: "20px 20px",
            maskImage: "radial-gradient(ellipse 90% 80% at 80% 10%, #000 10%, transparent 75%)",
            WebkitMaskImage: "radial-gradient(ellipse 90% 80% at 80% 10%, #000 10%, transparent 75%)",
          }}
        />

        {/* Cursor-tracking holographic foil glare */}
        <div
          className="pointer-events-none absolute inset-0 transition-opacity duration-200"
          style={{
            opacity: "var(--go)",
            background: `radial-gradient(220px circle at var(--gx) var(--gy), rgba(${finish.holoRgb}, 0.22), rgba(255,255,255,0.06) 35%, transparent 70%)`,
          }}
        />

        {/* Top Row: Authentic Brand Logo + Compact Single-Line Badge */}
        <div className="relative z-10 flex items-center justify-between gap-2 min-w-0">
          <div className={cn("flex items-center gap-2 min-w-0", finish.logoColor)}>
            <brandInfo.Mark className={cn("shrink-0", size === "lg" ? "size-7" : "size-4.5")} />
            <span
              className={cn(
                "font-mono uppercase tracking-[0.14em] font-medium opacity-90 whitespace-nowrap truncate",
                size === "lg" ? "text-[11px]" : "text-[10px]"
              )}
            >
              {brandInfo.org}
            </span>
          </div>

          <span
            className={cn(
              "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono uppercase tracking-[0.1em] whitespace-nowrap shrink-0",
              size === "lg" ? "text-[10px]" : "text-[9px]",
              finish.pillBg
            )}
          >
            <span className={cn("size-1.5 rounded-full shrink-0", finish.dotColor)} />
            {isProxy ? "IP" : "CDK"}
          </span>
        </div>

        {/* Middle Row: Only shown on large hero card on product detail page */}
        {size === "lg" && (
          <div className="relative z-10 flex items-center justify-between gap-2 my-auto">
            <div
              className={cn(
                "font-mono tracking-[0.2em] uppercase whitespace-nowrap truncate text-xs",
                finish.numberColor
              )}
            >
              ••••&nbsp;&nbsp;••••&nbsp;&nbsp;••••&nbsp;&nbsp;{shortCode}
            </div>
          </div>
        )}

        {/* Bottom Row: Clean Tier Typography + Contactless & EMV Chip */}
        <div className="relative z-10 flex items-end justify-between gap-3 pt-2">
          <div className="min-w-0">
            <div
              className={cn(
                "font-semibold tracking-tight leading-tight truncate",
                size === "lg" ? "text-2xl" : "text-[16px]",
                finish.titleColor
              )}
            >
              {displayTier}
            </div>
            <div
              className={cn(
                "mt-0.5 tracking-wide truncate",
                size === "lg" ? "text-xs" : "text-[11px]",
                finish.metaColor
              )}
            >
              {badgeText || (isProxy ? "独享原生线路" : "自助直充")}
            </div>
          </div>

          <div className={cn("flex items-center gap-1.5 shrink-0", finish.chipColor)}>
            <ContactlessMark className={size === "lg" ? "size-4" : "size-3.5"} />
            <CardChipMark className={size === "lg" ? "w-9 h-7" : "w-6.5 h-5"} />
          </div>
        </div>
      </div>
    </div>
  );
}
