"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { motion } from "motion/react";
import { useTheme } from "next-themes";
import {
  LayoutDashboard,
  CreditCard,
  ArrowLeftRight,
  Zap,
  Package,
  KeyRound,
  ShoppingBag,
  Settings,
  LogOut,
  Store,
  Sparkles,
  ShieldCheck,
  Maximize2,
  Minimize2,
  Sun,
  Moon,
  ChevronDown,
  ArrowUpRight,
  Globe,
  TrendingDown,
  Tag,
  Users,
  BarChart3,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
  useSidebar,
} from "@/components/ui/sidebar";
import { AnimateIcon } from "@/components/animate-ui/icons/icon";
import { ChevronLeft } from "@/components/animate-ui/icons/chevron-left";
import { ChevronRight } from "@/components/animate-ui/icons/chevron-right";

interface AdminUser {
  id: number;
  username: string;
  role: string;
}

interface NavItem {
  href: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  exact?: boolean;
}

const navFinance: NavItem[] = [
  { href: "/admin", label: "总览与余额", icon: LayoutDashboard, exact: true },
  { href: "/admin/zovocard", label: "ZovoCard 中台", icon: Globe },
  { href: "/admin/pricing", label: "全球低价与汇率", icon: TrendingDown },
  { href: "/admin/cards", label: "Orbitcard 卡池", icon: CreditCard },
  { href: "/admin/transactions", label: "交易明细与流水", icon: ArrowLeftRight },
  { href: "/admin/redemptions", label: "订阅与兑换任务", icon: Zap },
];

const navCommerce: NavItem[] = [
  { href: "/admin/products", label: "商品与套餐配置", icon: Package },
  { href: "/admin/cdks", label: "CDK 库存管理", icon: KeyRound },
  { href: "/admin/coupons", label: "优惠券与促销", icon: Tag },
  { href: "/admin/agents", label: "代理与渠道管理", icon: Users },
  { href: "/admin/orders", label: "商城收款订单", icon: ShoppingBag },
  { href: "/admin/analytics", label: "访客与浏览统计", icon: BarChart3 },
  { href: "/admin/settings", label: "站点与支付设置", icon: Settings },
];

const navExternal: NavItem[] = [
  { href: "/", label: "客户端发卡商城", icon: Store },
  { href: "/redeem", label: "CDK 激活控制台", icon: Sparkles },
];

const allNav: NavItem[] = [...navFinance, ...navCommerce];

function AdminSidebar({
  user,
  onLogout,
}: {
  user: AdminUser | null;
  onLogout: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const { toggleSidebar, state, isMobile, setOpenMobile } = useSidebar();

  const closeMobile = () => {
    if (isMobile) setOpenMobile(false);
  };

  return (
    <Sidebar collapsible="icon" className="px-2 relative border-r border-border/50">
      <Button
        aria-label="展开或收起侧栏"
        onClick={toggleSidebar}
        variant="ghost"
        size="icon"
        className="absolute top-1/2 -right-6 w-2 h-4 text-muted-foreground hover:bg-background hidden md:flex"
      >
        {state === "expanded" ? (
          <AnimateIcon animateOnHover>
            <ChevronLeft className="size-6" />
          </AnimateIcon>
        ) : (
          <AnimateIcon animateOnHover>
            <ChevronRight className="size-6" />
          </AnimateIcon>
        )}
      </Button>

      <SidebarHeader className="py-3.5">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              variant="ghost"
              className="flex h-11 w-full justify-start px-2 hover:bg-accent"
            >
              <Avatar className="size-7 rounded-lg shrink-0">
                <AvatarFallback className="rounded-lg bg-primary text-primary-foreground text-xs font-semibold">
                  {(user?.username || "A").slice(0, 1).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <div className="flex flex-col items-start flex-1 min-w-0 text-left ml-2 group-data-[collapsible=icon]:hidden">
                <span className="text-xs font-semibold truncate w-full">
                  {user?.username || "admin"}
                </span>
                <span className="text-[11px] text-muted-foreground truncate w-full">
                  瓜皮发卡 · 管理员
                </span>
              </div>
              <ChevronDown className="size-3.5 text-muted-foreground ml-auto group-data-[collapsible=icon]:hidden" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-56" align="start" side="right" sideOffset={8}>
            <DropdownMenuLabel className="font-normal">
              <div className="flex flex-col gap-0.5">
                <span className="text-sm font-semibold">{user?.username || "admin"}</span>
                <span className="text-xs text-muted-foreground uppercase">{user?.role || "SUPERADMIN"}</span>
              </div>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={() => {
                router.push("/admin/settings");
                closeMobile();
              }}
            >
              <Settings className="mr-2 size-4" />
              支付与安全设置
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem className="text-destructive focus:text-destructive" onClick={onLogout}>
              <LogOut className="mr-2 size-4" />
              安全退出登录
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup className="py-0">
          <SidebarGroupLabel className="text-[11px] font-medium text-muted-foreground">
            卡务与资金
          </SidebarGroupLabel>
          <SidebarGroupContent className="py-1">
            <SidebarMenu className="gap-0.5">
              {navFinance.map((item) => {
                const active = item.exact
                  ? pathname === item.href
                  : pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton tooltip={item.label} isActive={active} asChild>
                      <Link href={item.href} onClick={closeMobile}>
                        <item.icon className="size-4" />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup className="py-0 pt-3">
          <SidebarGroupLabel className="text-[11px] font-medium text-muted-foreground">
            发卡与经营
          </SidebarGroupLabel>
          <SidebarGroupContent className="py-1">
            <SidebarMenu className="gap-0.5">
              {navCommerce.map((item) => {
                const active = pathname === item.href || pathname.startsWith(item.href + "/");
                return (
                  <SidebarMenuItem key={item.href}>
                    <SidebarMenuButton tooltip={item.label} isActive={active} asChild>
                      <Link href={item.href} onClick={closeMobile}>
                        <item.icon className="size-4" />
                        <span>{item.label}</span>
                      </Link>
                    </SidebarMenuButton>
                  </SidebarMenuItem>
                );
              })}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup className="py-0 pt-3">
          <SidebarGroupLabel className="text-[11px] font-medium text-muted-foreground">
            前台入口
          </SidebarGroupLabel>
          <SidebarGroupContent className="py-1">
            <SidebarMenu className="gap-0.5">
              {navExternal.map((item) => (
                <SidebarMenuItem key={item.href}>
                  <SidebarMenuButton tooltip={item.label} asChild>
                    <Link href={item.href} target="_blank" rel="noopener noreferrer" onClick={closeMobile}>
                      <item.icon className="size-4" />
                      <span className="flex-1">{item.label}</span>
                      <ArrowUpRight className="size-3 text-muted-foreground" />
                    </Link>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="mt-auto px-3 py-3 group-data-[collapsible=icon]:hidden">
        <div className="border-t border-border/50 pt-3 flex items-center gap-2 text-[11px] text-muted-foreground">
          <ShieldCheck className="size-3.5 text-emerald-500 shrink-0" />
          <span className="truncate">Orbitcard V1 安全中台</span>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { setTheme, resolvedTheme } = useTheme();
  const [user, setUser] = useState<AdminUser | null>(null);
  const [checking, setChecking] = useState(true);
  const [isFullWidth, setIsFullWidth] = useState(false);
  const [mounted, setMounted] = useState(false);

  const isLoginPage = pathname === "/admin/login";

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (isLoginPage) {
      setChecking(false);
      return;
    }
    let active = true;
    apiRequest<{ user: AdminUser }>("/api/v1/admin/auth/me")
      .then((data) => {
        if (active) {
          setUser(data.user);
          setChecking(false);
        }
      })
      .catch(() => {
        if (active) {
          setChecking(false);
          router.replace("/admin/login");
        }
      });
    return () => {
      active = false;
    };
  }, [isLoginPage, router]);

  if (isLoginPage) {
    return <>{children}</>;
  }

  if (checking) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background text-xs text-muted-foreground">
        正在验证管理员会话...
      </div>
    );
  }

  async function handleLogout() {
    try {
      await apiRequest("/api/v1/admin/auth/logout", { method: "POST" });
      toast.success("已安全退出");
      router.replace("/admin/login");
    } catch {
      router.replace("/admin/login");
    }
  }

  const currentLabel =
    allNav.find((n) => (n.exact ? pathname === n.href : pathname.startsWith(n.href)))?.label ||
    "后台管理系统";

  return (
    <SidebarProvider
      className="h-screen"
      style={{ "--header-height": "56px" } as React.CSSProperties}
    >
      <AdminSidebar user={user} onLogout={handleLogout} />
      <SidebarInset className="flex flex-col min-w-0 h-screen bg-background overflow-hidden">
        <div className="flex flex-1 flex-col bg-background overflow-y-auto overflow-x-hidden min-w-0 [scrollbar-gutter:stable]">
          <header className="flex h-(--header-height) shrink-0 items-center bg-background/95 backdrop-blur border-b border-border/50 px-4 md:px-0 sticky top-0 z-30">
            <div
              className={`flex w-full items-center justify-between gap-4 transition-all duration-300 ease-in-out ${
                !isFullWidth ? "max-w-[1320px]" : "max-w-full"
              } mx-auto md:px-8 lg:px-12`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <SidebarTrigger className="md:hidden" />
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <img
                    src="/brand-logo.png?v=3"
                    alt=""
                    aria-hidden="true"
                    className="hidden sm:block size-5 rounded-md object-cover ring-1 ring-border/70 shrink-0"
                  />
                  <span className="hidden sm:inline">瓜皮发卡</span>
                  <span className="hidden sm:inline text-border">/</span>
                  <span className="text-sm font-medium text-foreground truncate">{currentLabel}</span>
                </div>
              </div>

              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 text-muted-foreground hover:text-foreground hidden md:inline-flex"
                  onClick={() => setIsFullWidth(!isFullWidth)}
                  title={isFullWidth ? "收窄内容区" : "切换全宽视图"}
                  aria-label="切换全宽视图"
                >
                  {isFullWidth ? <Minimize2 className="size-4" /> : <Maximize2 className="size-4" />}
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="size-8 text-muted-foreground hover:text-foreground"
                  onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
                  title="切换明暗主题"
                  aria-label="切换明暗主题"
                >
                  {mounted && resolvedTheme === "dark" ? (
                    <Sun className="size-4" />
                  ) : (
                    <Moon className="size-4" />
                  )}
                </Button>
              </div>
            </div>
          </header>

          <div
            className={`w-full mx-auto px-4 sm:px-6 md:px-8 lg:px-12 py-6 min-w-0 transition-all duration-300 ease-in-out ${
              !isFullWidth ? "max-w-[1320px]" : "max-w-full"
            }`}
          >
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.2, ease: "easeOut" }}
              className="w-full"
            >
              {children}
            </motion.div>
          </div>
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
