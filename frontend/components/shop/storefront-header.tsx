"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import { motion } from "motion/react";
import {
  CreditCard,
  Moon,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Sun,
  Zap,
} from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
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
      src="/brand-logo.png"
      alt=""
      aria-hidden="true"
      width={28}
      height={28}
      className={cn(
        "size-7 rounded-[8px] object-cover ring-1 ring-black/10 dark:ring-white/15 shadow-[0_1px_2px_rgba(0,0,0,0.14)] shrink-0",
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
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted && (resolvedTheme === "dark" || theme === "dark");

  return (
    <header className="sticky top-0 z-40 h-14 bg-white/80 dark:bg-[#0b0b0c]/80 backdrop-blur-xl border-b border-black/[0.06] dark:border-white/[0.08]">
      {/* Fixed 3-column grid guarantees center navigation stays pixel-locked across every page */}
      <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 grid grid-cols-[1fr_auto_1fr] items-center gap-3">
        {/* Left: Brand Logo */}
        <div className="justify-self-start flex items-center">
          <Link href="/" className="flex items-center gap-2.5 shrink-0 group">
            <BrandLogo className="transition-transform duration-200 group-hover:scale-105" />
            <span className="text-sm font-semibold tracking-tight text-foreground">
              瓜皮发卡
            </span>
          </Link>
        </div>

        {/* Center: Pixel-Locked Underline Nav */}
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
                    ? "text-foreground font-medium"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                <span>{item.label}</span>
                {active && (
                  <motion.span
                    layoutId="store-nav-underline"
                    transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    className="absolute inset-x-0 bottom-0 h-[2px] bg-foreground rounded-full"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        {/* Right: Quiet Search (optional) + Mobile Links + Theme + Admin */}
        <div className="justify-self-end flex items-center gap-1.5">
          {showSearch && onSearchChange && (
            <div className="relative w-40 lg:w-52 hidden sm:block mr-1">
              <Search className="pointer-events-none size-3.5 text-muted-foreground absolute left-2.5 top-2.5" />
              <Input
                value={search}
                onChange={(e) => onSearchChange(e.target.value)}
                placeholder="搜索商品..."
                className="h-8 pl-8 text-xs rounded-lg bg-black/[0.04] dark:bg-white/[0.06] border-transparent focus:bg-background focus:border-border shadow-none"
              />
            </div>
          )}

          <Link
            href="/redeem"
            className="md:hidden text-xs font-medium text-foreground px-2.5 py-1.5 rounded-lg bg-black/[0.05] dark:bg-white/[0.08]"
          >
            激活
          </Link>
          <Link
            href="/orders"
            className="md:hidden text-xs text-muted-foreground px-2 py-1.5"
          >
            订单
          </Link>

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="size-8 text-muted-foreground hover:text-foreground cursor-pointer"
            onClick={() => setTheme(isDark ? "light" : "dark")}
            title={isDark ? "切换浅色" : "切换深色"}
            aria-label="切换明暗主题"
          >
            {isDark ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </Button>

          <Button
            asChild
            variant="ghost"
            size="icon"
            className="size-8 text-muted-foreground hover:text-foreground"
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
    desc: "支付确认后页面立即发放高熵 CDK，无需等待人工审核。",
  },
  {
    icon: CreditCard,
    title: "正规一卡一充",
    desc: "独立虚拟银行卡直充个人账号，非成品共享号，稳定可控。",
  },
  {
    icon: RefreshCw,
    title: "失败自动解锁",
    desc: "充值过程若遇上游风控或网络异常，卡密自动释放可重试。",
  },
  {
    icon: ShieldCheck,
    title: "随时自助找回",
    desc: "免注册购买，凭邮箱与查单密码随时在订单页提取卡密。",
  },
];

export function StorefrontGuaranteeStrip({ className }: { className?: string }) {
  return (
    <section
      className={cn(
        "mt-14 pt-8 border-t border-black/[0.06] dark:border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6",
        className
      )}
    >
      {GUARANTEES.map((item) => {
        const Icon = item.icon;
        return (
          <div key={item.title} className="space-y-1.5">
            <div className="flex items-center gap-2 text-foreground">
              <Icon className="size-4 text-foreground/75 shrink-0" />
              <h3 className="text-[13px] font-semibold tracking-tight">{item.title}</h3>
            </div>
            <p className="text-xs text-muted-foreground leading-relaxed">{item.desc}</p>
          </div>
        );
      })}
    </section>
  );
}

export function StorefrontFooter() {
  return (
    <footer className="border-t border-black/[0.05] dark:border-white/[0.06] py-6">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-wrap items-center justify-between gap-3 text-xs text-muted-foreground">
        <div className="flex items-center gap-2">
          <BrandLogo className="size-5 rounded-[5px]" />
          <span>© {new Date().getFullYear()} 瓜皮发卡 · 自助卡密商城与订阅分发</span>
        </div>
        <div className="flex items-center gap-5">
          <Link href="/" className="hover:text-foreground transition-colors">
            商店首页
          </Link>
          <Link href="/redeem" className="hover:text-foreground transition-colors">
            CDK 激活
          </Link>
          <Link href="/orders" className="hover:text-foreground transition-colors">
            订单查询
          </Link>
          <Link href="/admin" className="hover:text-foreground transition-colors">
            管理后台
          </Link>
        </div>
      </div>
    </footer>
  );
}
