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
        "size-8 rounded-[9px] object-cover ring-1 ring-[#ebb975]/35 shadow-[0_0_16px_rgba(235,185,117,0.28)] shrink-0",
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
  const { theme } = useShopTheme();

  const headerClass =
    theme === "porcelain"
      ? "bg-white/85 border-slate-900/[0.08]"
      : theme === "linen"
        ? "bg-[#fbf8f2]/85 border-stone-900/[0.08]"
        : theme === "aurora"
          ? "bg-[#06091a]/80 border-indigo-300/[0.12]"
          : "bg-[#050608]/80 border-white/[0.08]";

  return (
    <header className={cn("sticky top-0 z-40 h-14 backdrop-blur-xl border-b transition-colors", headerClass)}>
      {/* Mobile uses flex justify-between; desktop (md+) uses fixed 3-column grid for pixel-locked nav */}
      <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between md:grid md:grid-cols-[1fr_auto_1fr] gap-3">
        {/* Left: Brand Logo */}
        <div className="justify-self-start flex items-center">
          <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
            <BrandLogo className="transition-transform duration-200 group-hover:scale-105" />
            <span className="text-sm font-semibold tracking-tight text-white">
              瓜皮发卡
            </span>
            <span className="hidden sm:inline-flex items-center rounded border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[9px] uppercase tracking-wider text-zinc-400">
              V1
            </span>
          </Link>
        </div>

        {/* Center: Pixel-Locked Glowing Underline Nav */}
        <nav className="justify-self-center hidden md:flex items-center gap-8 h-full">
          {navLinks.map((item) => {
            const active = item.exact
              ? pathname === "/" || pathname.startsWith("/products")
              : pathname.startsWith(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "relative h-full inline-flex items-center text-[13px] transition-colors whitespace-nowrap",
                  active
                    ? "text-white font-medium"
                    : "text-zinc-400 hover:text-zinc-100"
                )}
              >
                <span>{item.label}</span>
                {active && (
                  <motion.span
                    layoutId="store-nav-underline"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-white rounded-full shadow-[0_0_12px_rgba(255,255,255,0.75)]"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Right: Quiet Obsidian Search + Mobile Links + Admin */}
        <div className="justify-self-end flex items-center gap-1.5">
          {showSearch && onSearchChange && (
            <div className="relative w-40 lg:w-52 hidden sm:block mr-1">
              <Search className="pointer-events-none size-3.5 text-zinc-500 absolute left-2.5 top-2.5" />
              <Input
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="搜索套餐..."
                className="h-8 pl-8 pr-7 text-xs rounded-full bg-white/[0.04] border-white/[0.08] text-zinc-100 placeholder:text-zinc-500 focus-visible:border-white/25 focus-visible:ring-0 shadow-none transition-colors"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => onSearchChange("")}
                  aria-label="清空搜索"
                  className="absolute right-2 top-2 text-zinc-500 hover:text-zinc-200 cursor-pointer"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          )}

          <Link
            href="/redeem"
            className="md:hidden text-xs font-medium text-white px-2.5 py-1.5 rounded-full bg-white/[0.08] border border-white/[0.1]"
          >
            激活
          </Link>
          <Link
            href="/orders"
            className="md:hidden text-xs text-zinc-400 px-2 py-1.5"
          >
            订单
          </Link>

          <ShopThemePicker />

          <Button
            asChild
            variant="ghost"
            size="icon"
            className="size-8 rounded-full text-zinc-400 hover:text-white hover:bg-white/[0.08]"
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
    code: "01",
    title: "即时自动发卡",
    desc: "支付回调毫秒级触发，页面自动弹出高熵 CDK，无需人工审核。",
  },
  {
    icon: CreditCard,
    code: "02",
    title: "独立一卡一充",
    desc: "正规虚拟银行卡直充本人账号，非共享成品号，安全可控。",
  },
  {
    icon: RefreshCw,
    code: "03",
    title: "异常自动解锁",
    desc: "充值遇上游风控或网络中断时，系统自动释放卡密支持重试。",
  },
  {
    icon: ShieldCheck,
    code: "04",
    title: "免注册随时查单",
    desc: "凭邮箱与查单密码长期保留提取记录，卡密永不丢失。",
  },
];

export function StorefrontGuaranteeStrip({ className }: { className?: string }) {
  return (
    <section
      className={cn(
        "mt-12 pt-8 border-t border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6",
        className
      )}
    >
      {GUARANTEES.map((item) => {
        const Icon = item.icon;
        return (
          <div key={item.title} className="space-y-2">
            <div className="flex items-center gap-2 text-zinc-100">
              <span className="inline-flex size-6 items-center justify-center rounded-md border border-white/[0.1] bg-white/[0.04] text-zinc-300">
                <Icon className="size-3.5" />
              </span>
              <h3 className="text-[13px] font-medium tracking-tight">{item.title}</h3>
            </div>
            <p className="text-xs text-zinc-400 leading-relaxed">{item.desc}</p>
          </div>
        );
      })}
    </section>
  );
}

export function StorefrontFooter() {
  const { theme } = useShopTheme();
  const footerClass =
    theme === "porcelain"
      ? "border-slate-900/[0.08] bg-white/80"
      : theme === "linen"
        ? "border-stone-900/[0.08] bg-[#fbf8f2]/80"
        : theme === "aurora"
          ? "border-indigo-300/[0.1] bg-[#06091a]/80"
          : "border-white/[0.07] bg-[#050608]/80";

  return (
    <footer className={cn("relative z-10 border-t backdrop-blur-md py-6 transition-colors", footerClass)}>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-xs text-zinc-500">
        <div className="flex items-center gap-2.5">
          <BrandLogo className="size-5 rounded-[5px]" />
          <span className="text-zinc-400">© {new Date().getFullYear()} 瓜皮发卡</span>
          <span className="text-zinc-700">·</span>
          <span className="text-[11px] text-zinc-500">24h 自动发卡 · 即时交付</span>
        </div>
        <div className="flex flex-wrap items-center gap-5">
          <Link href="/" className="hover:text-zinc-200 transition-colors">
            商店首页
          </Link>
          <Link href="/redeem" className="hover:text-zinc-200 transition-colors">
            CDK 激活
          </Link>
          <Link href="/orders" className="hover:text-zinc-200 transition-colors">
            订单查询
          </Link>
          <LegalPolicyTriggers />
          <Link href="/admin" className="hover:text-zinc-200 transition-colors">
            管理后台
          </Link>
        </div>
      </div>
    </footer>
  );
}
