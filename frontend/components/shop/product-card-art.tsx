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

/** Subtle physical EMV chip engraving */
function CardChipMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 24" fill="none" aria-hidden="true" className={className}>
      <rect x="1" y="1" width="30" height="22" rx="4.5" stroke="currentColor" strokeWidth="1.2" />
      <path d="M1 9H11M21 9H31M1 15H11M21 15H31M11 1V23M21 1V23" stroke="currentColor" strokeWidth="1" opacity="0.7" />
    </svg>
  );
}

type CardFinish = "alpine" | "slate" | "midnight" | "obsidian_gold";

const FINISH_MAP: Record<
  CardFinish,
  {
    surface: string;
    border: string;
    logoColor: string;
    titleColor: string;
    metaColor: string;
    chipColor: string;
    glow: string;
  }
> = {
  // Apple Card Titanium / Matte Alpine Pearl (Plus)
  alpine: {
    surface: "bg-gradient-to-br from-[#fafcfb] via-[#f1f5f3] to-[#e4ece8] dark:from-[#17211d] dark:via-[#111916] dark:to-[#0c1210]",
    border: "border-black/[0.08] dark:border-emerald-200/15",
    logoColor: "text-[#0e3f2e] dark:text-emerald-300",
    titleColor: "text-[#0f172a] dark:text-zinc-50",
    metaColor: "text-[#475569] dark:text-zinc-400",
    chipColor: "text-[#0e3f2e]/30 dark:text-emerald-200/25",
    glow: "radial-gradient(80% 70% at 95% 0%, rgba(16, 185, 129, 0.14), transparent 70%)",
  },
  // Anodized Slate Aluminum (Pro 10x / 5x)
  slate: {
    surface: "bg-gradient-to-br from-[#232a36] via-[#191f29] to-[#11151d]",
    border: "border-white/[0.12]",
    logoColor: "text-slate-100",
    titleColor: "text-white",
    metaColor: "text-slate-400",
    chipColor: "text-slate-300/30",
    glow: "radial-gradient(80% 70% at 95% 0%, rgba(148, 163, 184, 0.22), transparent 70%)",
  },
  // Midnight Titanium (Pro 20x)
  midnight: {
    surface: "bg-gradient-to-br from-[#1f1c2e] via-[#161421] to-[#0e0c14]",
    border: "border-white/[0.12]",
    logoColor: "text-indigo-200",
    titleColor: "text-white",
    metaColor: "text-zinc-400",
    chipColor: "text-indigo-200/30",
    glow: "radial-gradient(80% 70% at 95% 0%, rgba(165, 180, 252, 0.2), transparent 70%)",
  },
  // Obsidian Brushed Gold (Pro 50x / 25x Flagship)
  obsidian_gold: {
    surface: "bg-gradient-to-br from-[#1d1914] via-[#14110e] to-[#0b0a08]",
    border: "border-[#e6b97a]/25",
    logoColor: "text-[#ebb975]",
    titleColor: "text-[#fff4e4]",
    metaColor: "text-[#b69f82]",
    chipColor: "text-[#ebb975]/35",
    glow: "radial-gradient(80% 70% at 95% 0%, rgba(235, 185, 117, 0.22), transparent 70%)",
  },
};

function resolveFinish(accentColor?: string): CardFinish {
  switch (accentColor) {
    case "blue":
      return "slate";
    case "violet":
      return "midnight";
    case "amber":
      return "obsidian_gold";
    default:
      return "alpine";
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
  const finish = FINISH_MAP[resolveFinish(accentColor)];
  const isGrok = serviceCode === "grok";
  const displayTier = isGrok
    ? `Grok ${planBadge || planType || ""}`
    : `ChatGPT ${planBadge || planType || "Plus"}`;

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden rounded-[16px] border select-none flex flex-col justify-between transition-transform duration-300",
        size === "lg" ? "aspect-[1.62/1] p-6" : "aspect-[1.65/1] p-4",
        finish.surface,
        finish.border,
        className
      )}
    >
      {/* Subtle metallic ambient glow */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{ background: finish.glow }}
      />

      {/* Subtle diagonal satin specular sweep on parent group hover */}
      <div className="pointer-events-none absolute inset-0 -translate-x-full group-hover:translate-x-full transition-transform duration-1000 ease-out bg-gradient-to-r from-transparent via-white/[0.09] to-transparent" />

      {/* Top Row: Authentic Brand Logo + Engraved Region Code */}
      <div className="relative z-10 flex items-start justify-between gap-2">
        <div className={cn("flex items-center gap-2", finish.logoColor)}>
          {isGrok ? (
            <GrokMark className={size === "lg" ? "size-7" : "size-6"} />
          ) : (
            <OpenAIMark className={size === "lg" ? "size-7" : "size-6"} />
          )}
          <span
            className={cn(
              "font-mono uppercase tracking-[0.16em] opacity-75",
              size === "lg" ? "text-[11px]" : "text-[10px]"
            )}
          >
            {isGrok ? "X.AI" : "OPENAI"}
          </span>
        </div>

        <span
          className={cn(
            "font-mono uppercase tracking-[0.12em] opacity-85",
            size === "lg" ? "text-[11px]" : "text-[10px]",
            finish.metaColor
          )}
        >
          {paymentRegion ? `${paymentRegion} · ` : ""}CDK
        </span>
      </div>

      {/* Bottom Row: Editorial Tier Typography + Subtle EMV Chip Engraving */}
      <div className="relative z-10 flex items-end justify-between gap-3">
        <div className="min-w-0">
          <div
            className={cn(
              "font-semibold tracking-tight leading-tight truncate",
              size === "lg" ? "text-2xl" : "text-[17px]",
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
            {badgeText || "自助激活卡密"} · 一卡一充
          </div>
        </div>

        <CardChipMark
          className={cn("shrink-0", size === "lg" ? "w-9 h-7" : "w-7 h-5", finish.chipColor)}
        />
      </div>
    </div>
  );
}
