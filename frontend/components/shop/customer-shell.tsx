"use client";

import * as React from "react";
import { usePathname } from "next/navigation";
import { useTheme } from "next-themes";
import {
  ShoppingBag,
  Ticket,
  Receipt,
  Sun,
  Moon,
  Shield,
} from "lucide-react";
import { FloatingDock, type FloatingDockItem } from "@/components/cdk/floating-dock";
import { MotionEffect } from "@/components/cdk/motion-effect";
import { cn } from "@/lib/utils";

export function CdkCard({
  children,
  className,
  wrapperClassName,
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  wrapperClassName?: string;
  delay?: number;
}) {
  return (
    <MotionEffect
      slide={{ direction: "down", offset: 18 }}
      fade
      inView
      delay={delay}
      className={cn("w-full", wrapperClassName)}
    >
      <div
        className={cn(
          "rounded-[22px] bg-muted/75 p-4 sm:p-5 border border-border/50 transition-colors",
          className
        )}
      >
        {children}
      </div>
    </MotionEffect>
  );
}

function isRouteActive(pathname: string, href: string) {
  if (href === "/") return pathname === "/" || pathname.startsWith("/products");
  return pathname === href || pathname.startsWith(`${href}/`);
}

/**
 * 瓜皮发卡 客户端全画布 + 底部悬浮 FloatingDock 壳层（完全对标 v.thpvip.com 体系）
 */
export function CustomerDockShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const { theme, resolvedTheme, setTheme } = useTheme();
  const [mounted, setMounted] = React.useState(false);

  React.useEffect(() => {
    setMounted(true);
  }, []);

  const isDark = mounted && (resolvedTheme === "dark" || theme === "dark");

  const dockItems: FloatingDockItem[] = [
    {
      title: "商品选购",
      href: "/",
      active: isRouteActive(pathname, "/"),
      icon: <ShoppingBag className="h-4 w-4" />,
    },
    {
      title: "CDK 激活",
      href: "/redeem",
      active: isRouteActive(pathname, "/redeem"),
      icon: <Ticket className="h-4 w-4" />,
    },
    {
      title: "订单查询",
      href: "/orders",
      active: isRouteActive(pathname, "/orders"),
      icon: <Receipt className="h-4 w-4" />,
    },
    { title: "divider", icon: null },
    {
      title: "切换主题",
      tooltip: isDark ? "切换浅色模式" : "切换深色模式",
      onClick: () => setTheme(isDark ? "light" : "dark"),
      icon: isDark ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />,
    },
    {
      title: "管理后台",
      tooltip: "进入管理后台",
      href: "/admin",
      icon: <Shield className="h-4 w-4" />,
    },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground">
      {/* 极简全画布主区域：无顶栏、无侧栏、充裕呼吸留白 */}
      <main className="flex min-h-0 flex-1 flex-col px-4 pt-8 pb-28 sm:px-6 sm:pt-10 md:px-8 lg:px-12">
        <div className="mx-auto flex min-h-0 w-full max-w-6xl flex-1 flex-col gap-6">
          {children}
        </div>
      </main>

      {/* 底部悬浮 FloatingDock（桌面居中毛玻璃，移动端右下角悬浮球） */}
      <div className="fixed bottom-5 right-5 z-50 md:right-auto md:left-1/2 md:-translate-x-1/2 select-none">
        <FloatingDock
          items={dockItems}
          desktopClassName="bg-background/75 backdrop-blur-xl border border-border/50 shadow-[0_18px_45px_rgba(15,23,42,0.12)] dark:bg-card/80 dark:shadow-[0_18px_45px_rgba(0,0,0,0.45)] h-16 pb-3 px-4 gap-2 rounded-2xl"
          mobileButtonClassName="bg-background/85 backdrop-blur-xl border border-border/50 shadow-lg shadow-black/15 h-11 w-11"
        />
      </div>
    </div>
  );
}
