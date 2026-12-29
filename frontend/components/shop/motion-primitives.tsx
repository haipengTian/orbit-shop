"use client";

import * as React from "react";
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
  useTransform,
} from "motion/react";
import { ArrowRight, Sparkles } from "lucide-react";
import { useShopTheme } from "@/components/shop/shop-theme";
import {
  ClaudeMark,
  CodeMark,
  CrestMark,
  GeminiMark,
  GrokMark,
  OpenAIMark,
  ProxyMark,
} from "@/components/shop/product-card-art";
import { cn } from "@/lib/utils";

export const APPLE_EASE = [0.22, 1, 0.36, 1] as const;

export const SPRING_SNAPPY = {
  type: "spring" as const,
  stiffness: 420,
  damping: 32,
  mass: 0.85,
};

export const SPRING_GENTLE = {
  type: "spring" as const,
  stiffness: 260,
  damping: 26,
  mass: 0.9,
};

/**
 * Apple Configurator-style Rolling Price Display.
 * Smoothly slides & cross-fades price figures whenever tier, quantity, or coupon changes.
 */
export function RollingPrice({
  value,
  prefix = "¥",
  className,
}: {
  value: string | number;
  prefix?: string;
  className?: string;
}) {
  const formatted = React.useMemo(() => {
    const num = Number(value);
    if (Number.isNaN(num)) return String(value);
    return num.toFixed(2);
  }, [value]);

  return (
    <span
      className={cn(
        "inline-flex items-baseline overflow-hidden tabular-nums tracking-[-0.03em]",
        className
      )}
    >
      {prefix && <span className="mr-0.5 text-[0.72em] font-medium opacity-80">{prefix}</span>}
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={formatted}
          initial={{ y: 14, opacity: 0, filter: "blur(3px)" }}
          animate={{ y: 0, opacity: 1, filter: "blur(0px)" }}
          exit={{ y: -14, opacity: 0, filter: "blur(3px)" }}
          transition={{ duration: 0.24, ease: APPLE_EASE }}
          className="inline-block"
        >
          {formatted}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

/**
 * Tactile Flagship Button with subtle diagonal light sheen sweep on hover + spring tap.
 */
export function SheenButton({
  children,
  className,
  disabled,
  onClick,
  type = "button",
}: {
  children: React.ReactNode;
  className?: string;
  disabled?: boolean;
  onClick?: (e: React.MouseEvent<HTMLButtonElement>) => void;
  type?: "button" | "submit" | "reset";
}) {
  return (
    <motion.button
      type={type}
      disabled={disabled}
      onClick={onClick}
      whileHover={disabled ? undefined : { y: -1 }}
      whileTap={disabled ? undefined : { scale: 0.97 }}
      transition={SPRING_SNAPPY}
      className={cn(
        "group/sheen relative inline-flex items-center justify-center gap-1.5 overflow-hidden rounded-full font-medium transition-shadow cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed",
        className
      )}
    >
      {!disabled && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 -translate-x-full group-hover/sheen:translate-x-[135%] transition-transform duration-700 ease-out bg-gradient-to-r from-transparent via-white/25 to-transparent skew-x-[-20deg]"
        />
      )}
      <span className="relative z-10 inline-flex items-center gap-1.5">{children}</span>
    </motion.button>
  );
}

/**
 * Scroll-triggered editorial reveal block (subtle Apple keynote lift).
 */
export function RevealSection({
  children,
  className,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  delay?: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 18 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: 0.52, delay, ease: APPLE_EASE }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export interface HeroShowcaseItem {
  key: string;
  name: string;
  org: string;
  tagline: string;
  minPrice: number;
  tierCount: number;
  sampleTier: string;
  slug?: string;
  finish: "titanium" | "sapphire" | "champagne" | "amethyst" | "emerald";
}

const PASS_FINISHES: Record<
  HeroShowcaseItem["finish"],
  {
    bg: string;
    border: string;
    accentText: string;
    chip: string;
    glow: string;
    dot: string;
  }
> = {
  emerald: {
    bg: "linear-gradient(140deg, #12211c 0%, #0b1411 52%, #070a09 100%)",
    border: "rgba(52, 211, 153, 0.28)",
    accentText: "#6ee7b7",
    chip: "rgba(110, 231, 183, 0.55)",
    glow: "radial-gradient(85% 75% at 92% 8%, rgba(16, 185, 129, 0.32), transparent 64%)",
    dot: "#34d399",
  },
  sapphire: {
    bg: "linear-gradient(140deg, #101c2d 0%, #0b1320 52%, #070a11 100%)",
    border: "rgba(56, 189, 248, 0.28)",
    accentText: "#7dd3fc",
    chip: "rgba(125, 211, 252, 0.55)",
    glow: "radial-gradient(85% 75% at 92% 8%, rgba(56, 189, 248, 0.3), transparent 64%)",
    dot: "#38bdf8",
  },
  champagne: {
    bg: "linear-gradient(140deg, #251d14 0%, #17120c 52%, #0c0a08 100%)",
    border: "rgba(235, 185, 117, 0.34)",
    accentText: "#f3cb8f",
    chip: "rgba(243, 203, 143, 0.6)",
    glow: "radial-gradient(85% 75% at 92% 8%, rgba(235, 185, 117, 0.32), transparent 64%)",
    dot: "#ebb975",
  },
  amethyst: {
    bg: "linear-gradient(140deg, #1d1530 0%, #120d1f 52%, #090710 100%)",
    border: "rgba(167, 139, 250, 0.3)",
    accentText: "#c4b5fd",
    chip: "rgba(196, 181, 253, 0.55)",
    glow: "radial-gradient(85% 75% at 92% 8%, rgba(139, 92, 246, 0.32), transparent 64%)",
    dot: "#a78bfa",
  },
  titanium: {
    bg: "linear-gradient(140deg, #222328 0%, #141519 52%, #0b0c0e 100%)",
    border: "rgba(255, 255, 255, 0.18)",
    accentText: "#e4e4e7",
    chip: "rgba(228, 228, 231, 0.5)",
    glow: "radial-gradient(85% 75% at 92% 8%, rgba(255, 255, 255, 0.16), transparent 64%)",
    dot: "#d4d4d8",
  },
};

function BrandGlyph({ brandKey, className }: { brandKey: string; className?: string }) {
  switch (brandKey) {
    case "gemini":
      return <GeminiMark className={className} />;
    case "claude":
      return <ClaudeMark className={className} />;
    case "grok":
      return <GrokMark className={className} />;
    case "proxy":
      return <ProxyMark className={className} />;
    case "opencode":
    case "devin":
      return <CodeMark className={className} />;
    case "nous":
    case "x":
      return <CrestMark className={className} />;
    default:
      return <OpenAIMark className={className} />;
  }
}

/**
 * Interactive 3D Physics Titanium Pass Deck for the Flagship Hero.
 * Smooth Framer Motion springs track pointer tilt & specular metallic glare,
 * with crisp brand switching and layered depth cards behind.
 */
export function HeroCardShowcase({
  items,
  onSelectBrand,
  onQuickBuy,
}: {
  items: HeroShowcaseItem[];
  onSelectBrand?: (brandKey: string) => void;
  onQuickBuy?: (slug: string) => void;
}) {
  const { isLight } = useShopTheme();
  const [activeIdx, setActiveIdx] = React.useState(0);
  const [paused, setPaused] = React.useState(false);

  const safeItems: HeroShowcaseItem[] =
    items.length > 0
      ? items
      : [
          {
            key: "chatgpt",
            name: "ChatGPT",
            org: "OPENAI",
            tagline: "Plus / Pro 独立虚拟卡直充",
            minPrice: 133,
            tierCount: 4,
            sampleTier: "Plus",
            finish: "emerald",
          },
          {
            key: "gemini",
            name: "Gemini",
            org: "GOOGLE AI",
            tagline: "Google One AI Pro / Ultra",
            minPrice: 38,
            tierCount: 5,
            sampleTier: "AI Pro",
            finish: "sapphire",
          },
          {
            key: "claude",
            name: "Claude",
            org: "ANTHROPIC",
            tagline: "Pro / Max 5x / Max 20x",
            minPrice: 170,
            tierCount: 3,
            sampleTier: "Pro",
            finish: "champagne",
          },
        ];

  const currentIdx = activeIdx % safeItems.length;
  const active = safeItems[currentIdx];
  const nextItem = safeItems[(currentIdx + 1) % safeItems.length];
  const thirdItem = safeItems[(currentIdx + 2) % safeItems.length];

  React.useEffect(() => {
    if (paused || safeItems.length <= 1) return;
    const id = window.setInterval(() => {
      setActiveIdx((i) => (i + 1) % safeItems.length);
    }, 5200);
    return () => window.clearInterval(id);
  }, [paused, safeItems.length]);

  // Physics-driven pointer 3D tilt
  const mouseX = useMotionValue(0.5);
  const mouseY = useMotionValue(0.5);
  const smoothX = useSpring(mouseX, { stiffness: 180, damping: 22 });
  const smoothY = useSpring(mouseY, { stiffness: 180, damping: 22 });
  const rotateX = useTransform(smoothY, [0, 1], [9, -9]);
  const rotateY = useTransform(smoothX, [0, 1], [-11, 11]);
  const glareX = useTransform(smoothX, [0, 1], [0, 100]);
  const glareY = useTransform(smoothY, [0, 1], [0, 100]);
  const glareBg = useMotionTemplate`radial-gradient(320px circle at ${glareX}% ${glareY}%, rgba(255,255,255,0.22), rgba(255,255,255,0.04) 40%, transparent 72%)`;

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    mouseX.set((e.clientX - rect.left) / rect.width);
    mouseY.set((e.clientY - rect.top) / rect.height);
  };

  const handleLeave = () => {
    mouseX.set(0.5);
    mouseY.set(0.5);
    setPaused(false);
  };

  const finish = PASS_FINISHES[active.finish] || PASS_FINISHES.titanium;

  return (
    <div
      className="relative flex flex-col items-center lg:items-end select-none"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {/* Ambient soft studio glow beneath the deck */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -inset-6 rounded-[40px] blur-3xl transition-opacity duration-500"
        style={{
          background: isLight
            ? `radial-gradient(60% 55% at 55% 48%, ${finish.dot}26, transparent 72%)`
            : `radial-gradient(60% 55% at 55% 48%, ${finish.dot}30, transparent 72%)`,
        }}
      />

      {/* 3D Perspective Stage */}
      <div
        style={{ perspective: "1200px" }}
        className="relative w-full max-w-[410px] pt-5 pb-3"
        onPointerMove={handleMove}
        onPointerLeave={handleLeave}
      >
        {/* Background depth card #3 */}
        {safeItems.length > 2 && (
          <motion.div
            key={`bg3-${thirdItem.key}`}
            aria-hidden="true"
            initial={false}
            animate={{ y: -20, scale: 0.9, opacity: isLight ? 0.52 : 0.38 }}
            transition={SPRING_GENTLE}
            className="card-art-preserve pointer-events-none absolute inset-x-4 top-5 aspect-[1.64/1] rounded-[22px] border"
            style={{
              background: PASS_FINISHES[thirdItem.finish].bg,
              borderColor: PASS_FINISHES[thirdItem.finish].border,
            }}
          />
        )}

        {/* Background depth card #2 */}
        {safeItems.length > 1 && (
          <motion.div
            key={`bg2-${nextItem.key}`}
            aria-hidden="true"
            initial={false}
            animate={{ y: -10, scale: 0.95, opacity: isLight ? 0.78 : 0.65 }}
            transition={SPRING_GENTLE}
            className="card-art-preserve pointer-events-none absolute inset-x-2 top-5 aspect-[1.64/1] rounded-[22px] border shadow-xl"
            style={{
              background: PASS_FINISHES[nextItem.finish].bg,
              borderColor: PASS_FINISHES[nextItem.finish].border,
            }}
          />
        )}

        {/* Foreground Interactive 3D Machined Pass */}
        <motion.div
          style={{ rotateX, rotateY, transformStyle: "preserve-3d" }}
          className="relative z-10 w-full"
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={active.key}
              initial={{ opacity: 0, y: 16, rotateX: -8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, rotateX: 0, scale: 1 }}
              exit={{ opacity: 0, y: -14, rotateX: 8, scale: 0.96 }}
              transition={{ duration: 0.36, ease: APPLE_EASE }}
              className="card-art-preserve relative aspect-[1.64/1] w-full overflow-hidden rounded-[22px] border p-5 sm:p-6 flex flex-col justify-between shadow-[0_28px_70px_-24px_rgba(15,23,42,0.5)]"
              style={{
                background: finish.bg,
                borderColor: finish.border,
              }}
            >
              {/* Subtle top machined bevel */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/40 to-transparent"
              />
              {/* Soft corner specular ambient */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{ background: finish.glow }}
              />
              {/* Dynamic pointer-driven specular glare */}
              <motion.div
                aria-hidden="true"
                className="pointer-events-none absolute inset-0"
                style={{ background: glareBg }}
              />

              {/* Top Row */}
              <div className="relative z-10 flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <span
                    className="inline-flex size-9 items-center justify-center rounded-xl border border-white/15 bg-white/[0.07] backdrop-blur-md"
                    style={{ color: finish.accentText }}
                  >
                    <BrandGlyph brandKey={active.key} className="size-4.5" />
                  </span>
                  <div>
                    <div className="text-[10px] font-mono uppercase tracking-[0.16em] text-white/55">
                      {active.org}
                    </div>
                    <div className="text-[15px] font-semibold tracking-tight text-white leading-tight">
                      {active.name} Pass
                    </div>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.07] px-2.5 py-1 text-[10px] font-mono text-white/85">
                  <span
                    className="size-1.5 rounded-full"
                    style={{ backgroundColor: finish.dot, boxShadow: `0 0 8px ${finish.dot}` }}
                  />
                  {active.tierCount} 档可选
                </span>
              </div>

              {/* Center Minimal Card Engraving */}
              <div className="relative z-10 my-auto flex items-center justify-between">
                <div className="space-y-0.5">
                  <div className="text-[11px] text-white/50">{active.tagline}</div>
                  <div className="font-mono text-[11px] tracking-[0.22em] text-white/35">
                    •••• •••• •••• {active.sampleTier.replace(/\s+/g, "").toUpperCase().slice(0, 6)}
                  </div>
                </div>
                {/* Engraved EMV chip */}
                <svg
                  viewBox="0 0 36 26"
                  fill="none"
                  aria-hidden="true"
                  className="w-9 h-6.5 shrink-0"
                  style={{ color: finish.chip }}
                >
                  <rect x="1" y="1" width="34" height="24" rx="5" stroke="currentColor" strokeWidth="1.2" />
                  <path
                    d="M1 9.5H12M24 9.5H35M1 16.5H12M24 16.5H35M12 1V25M24 1V25"
                    stroke="currentColor"
                    strokeWidth="1"
                    opacity="0.7"
                  />
                </svg>
              </div>

              {/* Bottom Row: Price + Quick Entry */}
              <div className="relative z-10 flex items-end justify-between gap-3 pt-2 border-t border-white/[0.09]">
                <div>
                  <div className="text-[10px] text-white/45 uppercase tracking-wider">起步价</div>
                  <div className="flex items-baseline gap-1 text-white">
                    <span className="text-xl font-semibold tracking-tight tabular-nums">
                      ¥{Math.round(active.minPrice)}
                    </span>
                    <span className="text-[11px] text-white/50">起</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    if (active.slug && onQuickBuy) {
                      onQuickBuy(active.slug);
                    } else if (onSelectBrand) {
                      onSelectBrand(active.key);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-full bg-white/95 hover:bg-white text-[#09090b] px-3.5 py-1.5 text-[11px] font-semibold transition-transform active:scale-95 cursor-pointer shadow-lg"
                >
                  <span>立即选购</span>
                  <ArrowRight className="size-3" />
                </button>
              </div>
            </motion.div>
          </AnimatePresence>
        </motion.div>
      </div>

      {/* Tactile Brand Switcher Pills under the Deck */}
      <div className="mt-2 flex flex-wrap items-center justify-center lg:justify-end gap-1.5 max-w-[410px]">
        {safeItems.slice(0, 6).map((item, idx) => {
          const selected = idx === currentIdx;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => {
                setActiveIdx(idx);
                onSelectBrand?.(item.key);
              }}
              className={cn(
                "relative inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium transition-colors cursor-pointer",
                selected
                  ? isLight
                    ? "shop-on-dark text-white"
                    : "text-[#09090b]"
                  : isLight
                    ? "text-slate-600 hover:text-slate-950 bg-slate-900/[0.04] hover:bg-slate-900/[0.08]"
                    : "text-zinc-400 hover:text-white bg-white/[0.04] hover:bg-white/[0.08]"
              )}
            >
              {selected && (
                <motion.span
                  layoutId="hero-deck-pill"
                  transition={SPRING_SNAPPY}
                  className={cn(
                    "absolute inset-0 rounded-full",
                    isLight ? "bg-slate-900 shadow-sm" : "bg-white shadow-sm"
                  )}
                />
              )}
              <span className="relative z-10 inline-flex items-center gap-1">
                <BrandGlyph brandKey={item.key} className="size-3" />
                <span>{item.name}</span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Editorial 3-Step Flow with Animated Luminous Beam Connector.
 */
export function AnimatedStepShowcase({
  steps,
  action,
}: {
  steps: { no: string; title: string; desc: string }[];
  action?: React.ReactNode;
}) {
  const { isLight } = useShopTheme();

  return (
    <RevealSection className="mt-16">
      <div
        className={cn(
          "relative overflow-hidden rounded-[28px] border p-6 sm:p-9 transition-colors",
          isLight
            ? "bg-white border-slate-900/[0.08] shadow-[0_20px_60px_-30px_rgba(15,23,42,0.12)]"
            : "bg-[#111216] border-white/[0.08] shadow-[0_24px_70px_-32px_rgba(0,0,0,0.85)]"
        )}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between pb-7 border-b border-black/[0.06] dark:border-white/[0.07]">
          <div className="space-y-1.5">
            <div
              className={cn(
                "inline-flex items-center gap-1.5 text-[11px] font-medium tracking-wide",
                isLight ? "text-slate-500" : "text-zinc-400"
              )}
            >
              <Sparkles className="size-3.5 text-emerald-500" />
              <span>自助履约流程</span>
            </div>
            <h2
              className={cn(
                "text-xl sm:text-2xl font-semibold tracking-[-0.025em]",
                isLight ? "text-slate-950" : "text-white"
              )}
            >
              三步直达，全程全自动完成
            </h2>
          </div>
          {action}
        </div>

        {/* Steps Grid with Animated Desktop Connecting Hairline */}
        <div className="relative pt-8 grid grid-cols-1 md:grid-cols-3 gap-7 md:gap-8">
          {/* Connecting baseline + animated light pulse on desktop */}
          <div
            aria-hidden="true"
            className={cn(
              "hidden md:block pointer-events-none absolute top-[52px] left-[8%] right-[8%] h-px overflow-hidden",
              isLight ? "bg-slate-200" : "bg-white/[0.09]"
            )}
          >
            <div className="h-full w-1/3 bg-gradient-to-r from-transparent via-emerald-500 to-transparent animate-[beam-slide_3.6s_ease-in-out_infinite]" />
          </div>

          {steps.map((step, idx) => (
            <motion.div
              key={step.no}
              initial={{ opacity: 0, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.3 }}
              transition={{ duration: 0.42, delay: idx * 0.1, ease: APPLE_EASE }}
              className="relative space-y-3"
            >
              <div className="flex items-center gap-3">
                <span
                  className={cn(
                    "relative z-10 inline-flex size-10 items-center justify-center rounded-2xl border font-mono text-xs font-semibold tracking-wider transition-colors",
                    isLight
                      ? "bg-[#fafafa] border-slate-200 text-slate-900 shadow-xs"
                      : "bg-[#181a20] border-white/[0.12] text-white"
                  )}
                >
                  {step.no}
                </span>
                <span
                  className={cn(
                    "text-[11px] font-mono uppercase tracking-[0.14em]",
                    isLight ? "text-slate-400" : "text-zinc-500"
                  )}
                >
                  STEP {idx + 1}
                </span>
              </div>
              <div className="space-y-1.5 pt-1">
                <h3
                  className={cn(
                    "text-[15px] font-semibold tracking-tight",
                    isLight ? "text-slate-950" : "text-zinc-100"
                  )}
                >
                  {step.title}
                </h3>
                <p
                  className={cn(
                    "text-[13px] leading-relaxed",
                    isLight ? "text-slate-600" : "text-zinc-400"
                  )}
                >
                  {step.desc}
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </RevealSection>
  );
}
