"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { motion } from "motion/react";
import {
  CreditCard,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  X,
  Zap,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ShopThemePicker, useShopTheme } from "@/components/shop/shop-theme";
import { LegalPolicyTriggers } from "@/components/shop/site-chrome";
import { RevealSection, SPRING_SNAPPY } from "@/components/shop/motion-primitives";
import { cn } from "@/lib/utils";

interface StorefrontHeaderProps {
  search?: string;
  onSearchChange?: (val: string) => void;
  showSearch?: boolean;
}

const navLinks = [
  { href: "/", label: "商店", exact: true },
  { href: "/redeem", label: "CDK 激活", exact: false },
  { href: "/orders", label: "订单查询", exact: false },
];

export function BrandLogo({ className }: { className?: string }) {
  return (
    <img
      src="/brand-logo.png?v=2"
      alt=""
      aria-hidden="true"
      width={32}
      height={32}
      className={cn(
        "size-8 rounded-[10px] object-cover ring-1 ring-black/10 dark:ring-[#ebb975]/35 shadow-sm shrink-0",
        className
      )}
    />
  );
}

export function StorefrontHeader({
  search = "",
  onSearchChange,
  showSearch = false,
}: StorefrontHeaderProps) {
  const pathname = usePathname();
  const { theme, isLight } = useShopTheme();

  const headerClass =
    theme === "porcelain"
      ? "bg-[#fafafb]/82 border-slate-900/[0.07]"
      : theme === "linen"
        ? "bg-[#f5f1e8]/84 border-stone-900/[0.08]"
        : theme === "aurora"
          ? "bg-[#080b18]/80 border-indigo-200/[0.1]"
          : "bg-[#09090b]/80 border-white/[0.07]";

  return (
    <header
      className={cn(
        "sticky top-0 z-40 h-15 backdrop-blur-2xl border-b transition-colors",
        headerClass
      )}
    >
      <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between md:grid md:grid-cols-[1fr_auto_1fr] gap-3">
        {/* Left: Brand Identity */}
        <div className="justify-self-start flex items-center">
          <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
            <BrandLogo className="transition-transform duration-300 group-hover:scale-105" />
            <span
              className={cn(
                "text-[15px] font-semibold tracking-[-0.02em]",
                isLight ? "text-slate-950" : "text-white"
              )}
            >
              瓜皮发卡
            </span>
          </Link>
        </div>

        {/* Center: Floating Apple-Style Pill Navigation */}
        <nav
          className={cn(
            "justify-self-center hidden md:inline-flex items-center gap-1 rounded-full p-1 border",
            isLight
              ? "bg-slate-900/[0.04] border-slate-900/[0.06]"
              : "bg-white/[0.04] border-white/[0.07]"
          )}
        >
          {navLinks.map((item) => {
            const active = item.exact
              ? pathname === "/" || pathname.startsWith("/products")
              : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative h-8 px-4 rounded-full inline-flex items-center text-[13px] transition-colors whitespace-nowrap",
                  active
                    ? isLight
                      ? "text-slate-950 font-medium"
                      : "text-white font-medium"
                    : isLight
                      ? "text-slate-500 hover:text-slate-900"
                      : "text-zinc-400 hover:text-zinc-100"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="store-nav-pill"
                    transition={SPRING_SNAPPY}
                    className={cn(
                      "absolute inset-0 rounded-full",
                      isLight
                        ? "bg-white shadow-[0_2px_10px_-2px_rgba(15,23,42,0.14)] ring-1 ring-slate-900/[0.06]"
                        : "bg-white/[0.12] shadow-[0_2px_12px_-2px_rgba(0,0,0,0.5)] ring-1 ring-white/[0.12]"
                    )}
                  />
                )}
                <span className="relative z-10">{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Right: Quiet Search + Mobile Links + Theme Picker + Admin */}
        <div className="justify-self-end flex items-center gap-1.5">
          {showSearch && onSearchChange && (
            <div className="relative w-40 lg:w-52 hidden sm:block mr-1">
              <Search
                className={cn(
                  "pointer-events-none size-3.5 absolute left-3 top-2.5",
                  isLight ? "text-slate-400" : "text-zinc-500"
                )}
              />
              <Input
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="搜索套餐..."
                className={cn(
                  "h-8 pl-8 pr-7 text-xs rounded-full shadow-none transition-all focus-visible:ring-0",
                  isLight
                    ? "bg-white border-slate-900/[0.09] text-slate-900 placeholder:text-slate-400 focus-visible:border-slate-900/25"
                    : "bg-white/[0.05] border-white/[0.09] text-zinc-100 placeholder:text-zinc-500 focus-visible:border-white/25"
                )}
              />
              {search && (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  aria-label="清空搜索"
                  className={cn(
                    "absolute right-2.5 top-2 cursor-pointer",
                    isLight ? "text-slate-400 hover:text-slate-900" : "text-zinc-500 hover:text-zinc-200"
                  )}
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          )}

          <Link
            href="/redeem"
            className={cn(
              "md:hidden text-xs font-medium px-2.5 py-1.5 rounded-full border",
              isLight
                ? "text-slate-900 bg-white border-slate-900/10"
                : "text-white bg-white/[0.08] border-white/[0.1]"
            )}
          >
            激活
          </Link>
          <Link
            href="/orders"
            className={cn(
              "md:hidden text-xs px-2 py-1.5",
              isLight ? "text-slate-600" : "text-zinc-400"
            )}
          >
            订单
          </Link>

          <ShopThemePicker />

          <Button
            asChild
            variant="ghost"
            size="icon"
            className={cn(
              "size-8 rounded-full",
              isLight
                ? "text-slate-500 hover:text-slate-950 hover:bg-slate-900/[0.06]"
                : "text-zinc-400 hover:text-white hover:bg-white/[0.08]"
            )}
            title="管理后台"
            aria-label="进入管理后台"
          >
            <Link href="/admin">
              <Shield className="size-4" />
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

const GUARANTEES = [
  {
    icon: Zap,
    title: "即时自动发卡",
    desc: "支付回调毫秒触发，付款页自动弹出高熵卡密并同步邮件送达。",
  },
  {
    icon: CreditCard,
    title: "独立虚拟卡直充",
    desc: "正规卡池直充本人账号，非共享成品号，长期稳定可控。",
  },
  {
    icon: RefreshCw,
    title: "异常自动退码",
    desc: "充值遇上游风控或波动未成功时，原卡密自动释放支持重试。",
  },
  {
    icon: ShieldCheck,
    title: "免注册随时查单",
    desc: "凭邮箱与查单密码随时提取历史卡密，购买记录长期保留。",
  },
];

export function StorefrontGuaranteeStrip({ className }: { className?: string }) {
  const { isLight } = useShopTheme();

  return (
    <RevealSection
      className={cn(
        "mt-14 pt-10 border-t grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6",
        isLight ? "border-slate-900/[0.07]" : "border-white/[0.07]",
        className
      )}
    >
      {GUARANTEES.map((item) => {
        const Icon = item.icon;
        return (
          <div key={item.title} className="space-y-2.5">
            <div className="flex items-center gap-2.5">
              <span
                className={cn(
                  "inline-flex size-8 items-center justify-center rounded-xl border",
                  isLight
                    ? "border-slate-900/[0.08] bg-white text-slate-800 shadow-xs"
                    : "border-white/[0.1] bg-white/[0.04] text-zinc-200"
                )}
              >
                <Icon className="size-4" />
              </span>
              <h3
                className={cn(
                  "text-[13px] font-semibold tracking-tight",
                  isLight ? "text-slate-950" : "text-zinc-100"
                )}
              >
                {item.title}
              </h3>
            </div>
            <p
              className={cn(
                "text-xs leading-relaxed",
                isLight ? "text-slate-500" : "text-zinc-400"
              )}
            >
              {item.desc}
            </p>
          </div>
        );
      })}
    </RevealSection>
  );
}

export function StorefrontFooter() {
  const { theme, isLight } = useShopTheme();
  const footerClass =
    theme === "porcelain"
      ? "border-slate-900/[0.07] bg-white/80 text-slate-500"
      : theme === "linen"
        ? "border-stone-900/[0.08] bg-[#faf6ee]/85 text-stone-500"
        : theme === "aurora"
          ? "border-indigo-200/[0.08] bg-[#080b18]/85 text-zinc-500"
          : "border-white/[0.07] bg-[#09090b]/85 text-zinc-500";

  return (
    <footer className={cn("relative z-10 border-t backdrop-blur-md py-7 transition-colors", footerClass)}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-4 text-xs">
        <div className="flex items-center gap-2.5">
          <BrandLogo className="size-5 rounded-[6px]" />
          <span className={cn("font-medium", isLight ? "text-slate-700" : "text-zinc-300")}>
            © {new Date().getFullYear()} 瓜皮发卡
          </span>
          <span className="opacity-35">·</span>
          <span className="text-[11px] opacity-80">24h 自动发卡 · 官方自助直充</span>
        </div>
        <div className="flex flex-wrap items-center gap-5">
          <Link
            href="/"
            className={cn(
              "transition-colors",
              isLight ? "hover:text-slate-950" : "hover:text-zinc-200"
            )}
          >
            商店首页
          </Link>
          <Link
            href="/redeem"
            className={cn(
              "transition-colors",
              isLight ? "hover:text-slate-950" : "hover:text-zinc-200"
            )}
          >
            CDK 激活
          </Link>
          <Link
            href="/orders"
            className={cn(
              "transition-colors",
              isLight ? "hover:text-slate-950" : "hover:text-zinc-200"
            )}
          >
            订单查询
          </Link>
          <LegalPolicyTriggers />
          <Link
            href="/admin"
            className={cn(
              "transition-colors",
              isLight ? "hover:text-slate-950" : "hover:text-zinc-200"
            )}
          >
            管理后台
          </Link>
        </div>
      </div>
    </footer>
  );
}
