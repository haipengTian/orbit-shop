"use client";

import { useEffect, useState, useMemo, useCallback, Suspense } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowUpRight,
  BadgePercent,
  CheckCircle2,
  ClipboardCopy,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Flame,
  KeyRound,
  Lock,
  LogOut,
  Mail,
  Minus,
  Package,
  Plus,
  RefreshCw,
  Search,
  ShoppingBag,
  Sparkles,
  Store,
  TrendingUp,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  AgentProduct,
  AgentProfile,
  ProxyOrderItem,
  ShopOrder,
  apiRequest,
} from "@/lib/api";
import { BrandLogo } from "@/components/shop/storefront-header";
import { ShopShell, ShopThemePicker, useShopTheme } from "@/components/shop/shop-theme";
import { PromoEligibilityModal } from "@/components/shop/promo-checker";
import {
  SpotlightCard,
  TechBackdrop,
  TechFieldError,
  isValidEmail,
} from "@/components/shop/tech-primitives";
import {
  APPLE_EASE,
  RollingPrice,
  SPRING_SNAPPY,
  SheenButton,
} from "@/components/shop/motion-primitives";
import {
  ClaudeMark,
  CodeMark,
  CrestMark,
  GeminiMark,
  GrokMark,
  OpenAIMark,
  ProxyMark,
} from "@/components/shop/product-card-art";
import { StatusBadge, formatMoney } from "@/components/admin/ui-kit";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface PaymentChannelGroup {
  provider: string;
  display_name: string;
  channels: string[];
}

interface AgentOrderRow {
  order: ShopOrder;
  cdks: string[];
  proxy_items?: ProxyOrderItem[];
}

interface CreatedOrderResp {
  order: ShopOrder;
  payment: {
    pay_url?: string;
    qr_code?: string;
    mode: string;
  };
  access_token: string;
}

const BRAND_META: Record<
  string,
  { name: string; order: number; Mark: React.ComponentType<{ className?: string }> }
> = {
  chatgpt: { name: "ChatGPT", order: 10, Mark: OpenAIMark },
  gemini: { name: "Gemini", order: 20, Mark: GeminiMark },
  claude: { name: "Claude", order: 30, Mark: ClaudeMark },
  grok: { name: "Grok", order: 40, Mark: GrokMark },
  nous: { name: "Hermes", order: 50, Mark: CrestMark },
  opencode: { name: "opencode", order: 60, Mark: CodeMark },
  devin: { name: "Devin", order: 70, Mark: CodeMark },
  x: { name: "X Premium", order: 80, Mark: CrestMark },
  proxy: { name: "静态家宽 IP", order: 90, Mark: ProxyMark },
};

function resolveBrandKey(p: AgentProduct): string {
  if (p.fulfillment_type === "proxy_ip" || (p.service_code || "").toLowerCase() === "proxy") {
    return "proxy";
  }
  const svc = (p.service_code || "chatgpt").toLowerCase().trim();
  if (svc === "gpt" || svc === "chatgpt" || svc === "") return "chatgpt";
  if (BRAND_META[svc]) return svc;
  return "chatgpt";
}

function discountText(pct: string): string {
  const n = Number(pct);
  if (Number.isNaN(n) || n >= 100) return "原价";
  return `${(n / 10).toFixed(1).replace(/\.0$/, "")} 折`;
}

function formatPaymentOption(provider: string, channel: string, displayName: string): string {
  if (channel === "alipay") {
    return provider === "alipay_f2f" ? "支付宝官方直连" : "支付宝自动发卡";
  }
  if (channel === "wxpay") return "微信支付自动发卡";
  if (channel === "mock") return "测试 / 人工确认";
  return displayName;
}

function AgentPortalInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { isLight, theme } = useShopTheme();

  const [checkingAuth, setCheckingAuth] = useState(true);
  const [agent, setAgent] = useState<AgentProfile | null>(null);
  const [passcode, setPasscode] = useState(searchParams.get("code") || "");
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState("");

  const [activeTab, setActiveTab] = useState<"prices" | "orders">("prices");
  const [products, setProducts] = useState<AgentProduct[]>([]);
  const [orders, setOrders] = useState<AgentOrderRow[]>([]);
  const [channels, setChannels] = useState<PaymentChannelGroup[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [selectedBrand, setSelectedBrand] = useState("all");
  const [search, setSearch] = useState("");

  // Copy Sales Script Modal
  const [copyModalOpen, setCopyModalOpen] = useState(false);
  const [copyMode, setCopyMode] = useState<"retail" | "wholesale">("retail");
  const [promoModalOpen, setPromoModalOpen] = useState(false);

  // Direct Wholesale Order Modal
  const [buyProduct, setBuyProduct] = useState<AgentProduct | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [buyerEmail, setBuyerEmail] = useState("");
  const [queryPassword, setQueryPassword] = useState("");
  const [selectedProvider, setSelectedProvider] = useState("");
  const [selectedChannel, setSelectedChannel] = useState("");
  const [orderErrors, setOrderErrors] = useState<{ email?: string; pwd?: string; channel?: string }>({});
  const [submittingOrder, setSubmittingOrder] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<CreatedOrderResp | null>(null);
  const [deliveredCDKs, setDeliveredCDKs] = useState<string[]>([]);
  const [deliveredProxies, setDeliveredProxies] = useState<ProxyOrderItem[]>([]);
  const [remainingSecs, setRemainingSecs] = useState<number | null>(null);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem("guapi_agent_email");
      if (saved && !buyerEmail) setBuyerEmail(saved);
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadWorkspace = useCallback(async () => {
    setLoadingData(true);
    try {
      const [prodRes, ordRes, chRes] = await Promise.all([
        apiRequest<{ agent: AgentProfile; list: AgentProduct[] }>("/api/v1/agent/products"),
        apiRequest<{ list: AgentOrderRow[] }>("/api/v1/agent/orders"),
        apiRequest<{ list: PaymentChannelGroup[] }>("/api/v1/agent/payment-channels"),
      ]);
      setAgent(prodRes.agent);
      setProducts(prodRes.list || []);
      setOrders(ordRes.list || []);
      const chList = chRes.list || [];
      setChannels(chList);
      if (chList.length > 0) {
        setSelectedProvider((prev) => prev || chList[0].provider);
        setSelectedChannel((prev) => prev || chList[0].channels[0] || "");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载代理数据失败");
    } finally {
      setLoadingData(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    apiRequest<{ agent: AgentProfile }>("/api/v1/agent/auth/me")
      .then((res) => {
        if (!active) return;
        setAgent(res.agent);
        setCheckingAuth(false);
        void loadWorkspace();
      })
      .catch(() => {
        if (active) {
          setAgent(null);
          setCheckingAuth(false);
        }
      });
    return () => {
      active = false;
    };
  }, [loadWorkspace]);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = passcode.trim();
    if (!trimmed) {
      setLoginError("请输入管理员分配的专属代理口令");
      return;
    }
    setLoginError("");
    setLoggingIn(true);
    try {
      const res = await apiRequest<{ agent: AgentProfile }>("/api/v1/agent/auth/login", {
        method: "POST",
        body: JSON.stringify({ code: trimmed }),
      });
      setAgent(res.agent);
      toast.success(`欢迎回来，${res.agent.name}`);
      void loadWorkspace();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "口令验证失败";
      setLoginError(msg);
      toast.error(msg);
    } finally {
      setLoggingIn(false);
    }
  }

  async function handleLogout() {
    try {
      await apiRequest("/api/v1/agent/auth/logout", { method: "POST" });
    } catch {
      // ignore
    }
    setAgent(null);
    setProducts([]);
    setOrders([]);
    toast.success("已退出代理中心");
  }

  const brandTabs = useMemo(() => {
    const counts = new Map<string, number>();
    products.forEach((p) => {
      const k = resolveBrandKey(p);
      counts.set(k, (counts.get(k) || 0) + 1);
    });
    return Array.from(counts.entries())
      .map(([key, count]) => ({
        key,
        meta: BRAND_META[key] || BRAND_META.chatgpt,
        count,
      }))
      .sort((a, b) => a.meta.order - b.meta.order);
  }, [products]);

  const filteredProducts = useMemo(() => {
    const kw = search.trim().toLowerCase();
    return products.filter((p) => {
      const bk = resolveBrandKey(p);
      if (selectedBrand !== "all" && bk !== selectedBrand) return false;
      if (kw) {
        const meta = BRAND_META[bk];
        return (
          p.title.toLowerCase().includes(kw) ||
          (p.plan_badge || "").toLowerCase().includes(kw) ||
          p.category.toLowerCase().includes(kw) ||
          (meta?.name.toLowerCase().includes(kw) ?? false)
        );
      }
      return true;
    });
  }, [products, selectedBrand, search]);

  const avgProfit = useMemo(() => {
    if (products.length === 0) return 0;
    const sum = products.reduce((acc, p) => acc + Math.max(0, Number(p.profit_cny || 0)), 0);
    return sum / products.length;
  }, [products]);

  const salesCopyText = useMemo(() => {
    const groups = new Map<string, AgentProduct[]>();
    filteredProducts.forEach((p) => {
      const k = resolveBrandKey(p);
      const list = groups.get(k) || [];
      list.push(p);
      groups.set(k, list);
    });

    const lines: string[] = [];
    if (copyMode === "retail") {
      lines.push("【AI 会员官方自助直充 · 最新价目表】");
      lines.push("独立虚拟卡直充本人账号 · 付款秒发 · 失败自动退码");
      lines.push("");
    } else {
      lines.push(`【内部渠道拿货报价 · ${agent?.tier_name || "代理"}专享】`);
      lines.push("");
    }

    Array.from(groups.entries())
      .sort((a, b) => (BRAND_META[a[0]]?.order ?? 99) - (BRAND_META[b[0]]?.order ?? 99))
      .forEach(([key, items]) => {
        const brandName = BRAND_META[key]?.name || key.toUpperCase();
        lines.push(`▸ ${brandName}`);
        items.forEach((p) => {
          if (copyMode === "retail") {
            lines.push(`  • ${p.title}：¥${formatMoney(p.retail_price_cny)}`);
          } else {
            lines.push(
              `  • ${p.title}｜拿货 ¥${formatMoney(p.agent_price_cny)} / 零售 ¥${formatMoney(p.retail_price_cny)}（毛利 +¥${formatMoney(p.profit_cny)}）`
            );
          }
        });
        lines.push("");
      });

    if (copyMode === "retail") {
      lines.push("下单即发卡密，全程自助激活，欢迎随时咨询下单！");
    }
    return lines.join("\n").trim();
  }, [filteredProducts, copyMode, agent]);

  // Live countdown & polling inside wholesale checkout modal
  const checkPaidStatus = useCallback(
    async (silent = false) => {
      if (!createdOrder) return false;
      try {
        const res = await apiRequest<{ orders: AgentOrderRow[] }>("/api/v1/shop/orders/query", {
          method: "POST",
          body: JSON.stringify({
            order_no: createdOrder.order.order_no,
            access_token: createdOrder.access_token,
          }),
        });
        const first = res.orders?.[0];
        if (!first) return false;
        if (first.proxy_items && first.proxy_items.length > 0) {
          setDeliveredProxies(first.proxy_items);
          toast.success(`付款成功！已交付 ${first.proxy_items.length} 条静态住宅家宽 IP`);
          void loadWorkspace();
          return true;
        }
        if (first.cdks && first.cdks.length > 0) {
          setDeliveredCDKs(first.cdks);
          toast.success(`付款成功！已自动发放 ${first.cdks.length} 枚 CDK 卡密`);
          void loadWorkspace();
          return true;
        }
        if (!silent) {
          toast.info("尚未检测到付款回执，请扫码付款后稍等几秒");
        }
        return false;
      } catch {
        return false;
      }
    },
    [createdOrder, loadWorkspace]
  );

  useEffect(() => {
    if (!createdOrder || deliveredCDKs.length > 0 || deliveredProxies.length > 0) {
      setRemainingSecs(null);
      return;
    }
    const tick = () => {
      const diff = Math.max(
        0,
        Math.floor((new Date(createdOrder.order.expires_at).getTime() - Date.now()) / 1000)
      );
      setRemainingSecs(diff);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    const poll = window.setInterval(() => {
      if (createdOrder.payment.mode !== "mock") {
        void checkPaidStatus(true);
      }
    }, 3000);
    return () => {
      window.clearInterval(timer);
      window.clearInterval(poll);
    };
  }, [createdOrder, deliveredCDKs.length, deliveredProxies.length, checkPaidStatus]);

  function openBuyModal(p: AgentProduct) {
    setBuyProduct(p);
    setQuantity(1);
    setOrderErrors({});
    setCreatedOrder(null);
    setDeliveredCDKs([]);
    setDeliveredProxies([]);
  }

  async function submitWholesaleOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!buyProduct) return;
    const email = buyerEmail.trim();
    const pwd = queryPassword.trim();
    const errs: typeof orderErrors = {};
    if (!email || !isValidEmail(email)) errs.email = "请填写有效的接收邮箱";
    if (!pwd || pwd.length < 4) errs.pwd = "请设置查单密码（至少 4 位）";
    if (!selectedProvider) errs.channel = "当前暂无已启用的支付通道";
    if (Object.keys(errs).length > 0) {
      setOrderErrors(errs);
      return;
    }
    setOrderErrors({});
    setSubmittingOrder(true);
    try {
      const res = await apiRequest<CreatedOrderResp>("/api/v1/agent/orders", {
        method: "POST",
        body: JSON.stringify({
          product_id: buyProduct.id,
          quantity,
          buyer_email: email,
          query_password: pwd,
          payment_provider: selectedProvider,
          payment_channel: selectedChannel,
        }),
      });
      setCreatedOrder(res);
      try {
        window.localStorage.setItem("guapi_agent_email", email);
      } catch {
        // ignore
      }
      toast.success("拿货订单已创建，请扫码完成支付");
      void loadWorkspace();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "创建拿货订单失败");
    } finally {
      setSubmittingOrder(false);
    }
  }

  async function triggerMockPay() {
    if (!createdOrder) return;
    try {
      await fetch(
        `/api/v1/webhooks/payment/manual_mock?out_trade_no=${encodeURIComponent(createdOrder.order.order_no)}&trade_no=MOCK-${Date.now()}`,
        { credentials: "include" }
      );
      await checkPaidStatus(false);
    } catch {
      toast.error("模拟支付失败");
    }
  }

  const headerClass =
    theme === "porcelain"
      ? "bg-[#fafafb]/84 border-slate-900/[0.07]"
      : theme === "linen"
        ? "bg-[#f5f1e8]/84 border-stone-900/[0.08]"
        : theme === "aurora"
          ? "bg-[#080b18]/80 border-indigo-200/[0.1]"
          : "bg-[#09090b]/80 border-white/[0.07]";

  return (
    <>
      <TechBackdrop />

      {/* Dedicated Reseller Portal Header */}
      <header
        className={cn(
          "sticky top-0 z-40 h-15 backdrop-blur-2xl border-b transition-colors",
          headerClass
        )}
      >
        <div className="max-w-6xl mx-auto h-full px-4 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Link href="/agent" className="flex items-center gap-2.5 shrink-0">
              <BrandLogo />
              <span
                className={cn(
                  "text-[15px] font-semibold tracking-[-0.02em]",
                  isLight ? "text-slate-950" : "text-white"
                )}
              >
                瓜皮发卡
              </span>
            </Link>
            <span
              className={cn(
                "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-medium shrink-0",
                isLight
                  ? "border-emerald-600/25 bg-emerald-50 text-emerald-800"
                  : "border-emerald-400/30 bg-emerald-400/10 text-emerald-300"
              )}
            >
              <BadgePercent className="size-3" />
              渠道代理中心
            </span>
          </div>

          {agent && (
            <div
              className={cn(
                "hidden md:inline-flex items-center gap-1 rounded-full p-1 border",
                isLight
                  ? "bg-slate-900/[0.04] border-slate-900/[0.06]"
                  : "bg-white/[0.04] border-white/[0.07]"
              )}
            >
              {(
                [
                  { id: "prices", label: "实时拿货报价" },
                  { id: "orders", label: `我的拿货单 (${orders.length})` },
                ] as const
              ).map((t) => {
                const active = activeTab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setActiveTab(t.id)}
                    className={cn(
                      "relative h-8 px-4 rounded-full text-xs transition-colors cursor-pointer",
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
                        layoutId="agent-nav-pill"
                        transition={SPRING_SNAPPY}
                        className={cn(
                          "absolute inset-0 rounded-full",
                          isLight
                            ? "bg-white shadow-xs ring-1 ring-slate-900/[0.06]"
                            : "bg-white/[0.12] ring-1 ring-white/[0.12]"
                        )}
                      />
                    )}
                    <span className="relative z-10">{t.label}</span>
                  </button>
                );
              })}
            </div>
          )}

          <div className="flex items-center gap-2 shrink-0">
            <Link
              href="/"
              className={cn(
                "hidden sm:inline-flex items-center gap-1.5 h-8 px-3 rounded-full border text-xs transition-colors",
                isLight
                  ? "border-slate-900/[0.09] bg-white text-slate-600 hover:text-slate-950"
                  : "border-white/[0.1] bg-white/[0.04] text-zinc-300 hover:text-white"
              )}
            >
              <Store className="size-3.5" />
              <span>客户端商城</span>
            </Link>
            <ShopThemePicker compact />
            {agent && (
              <button
                type="button"
                onClick={handleLogout}
                title="安全退出代理端"
                className={cn(
                  "inline-flex items-center gap-1 h-8 px-3 rounded-full border text-xs transition-colors cursor-pointer",
                  isLight
                    ? "border-slate-900/[0.09] bg-white text-slate-600 hover:text-rose-600"
                    : "border-white/[0.1] bg-white/[0.04] text-zinc-300 hover:text-rose-300"
                )}
              >
                <LogOut className="size-3.5" />
                <span className="hidden sm:inline">退出</span>
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        {checkingAuth ? (
          <div className="py-24 text-center text-xs text-zinc-500">正在校验渠道代理会话...</div>
        ) : !agent ? (
          /* ============================================================
             UNAUTHENTICATED: Flagship Apple Passcode Verification Card
             ============================================================ */
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.42, ease: APPLE_EASE }}
            className="max-w-md mx-auto py-8 sm:py-14"
          >
            <SpotlightCard accent="emerald" innerClassName="p-7 sm:p-8 space-y-6">
              <div className="space-y-2.5 text-center">
                <div className="mx-auto size-12 rounded-2xl bg-emerald-500/12 border border-emerald-500/25 flex items-center justify-center text-emerald-600 dark:text-emerald-400">
                  <KeyRound className="size-5" />
                </div>
                <h1
                  className={cn(
                    "text-2xl font-semibold tracking-[-0.03em]",
                    isLight ? "text-slate-950" : "text-white"
                  )}
                >
                  渠道代理报价中心
                </h1>
                <p className={cn("text-xs leading-relaxed", isLight ? "text-slate-500" : "text-zinc-400")}>
                  请输入管理员分配的专属代理口令，查看实时渠道拿货价、建议零售毛利并自助批量提卡。
                </p>
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                <div className="space-y-1.5">
                  <Label
                    htmlFor="agent-code"
                    className={cn("text-xs", isLight ? "text-slate-700" : "text-zinc-300")}
                  >
                    专属代理口令
                  </Label>
                  <div className="relative">
                    <Lock
                      className={cn(
                        "pointer-events-none size-4 absolute left-3.5 top-3.5",
                        isLight ? "text-slate-400" : "text-zinc-500"
                      )}
                    />
                    <Input
                      id="agent-code"
                      value={passcode}
                      onChange={(e) => {
                        setPasscode(e.target.value.toUpperCase());
                        setLoginError("");
                      }}
                      placeholder="例如：AG-XXXX-XXXX"
                      className={cn(
                        "h-11 pl-10 rounded-2xl font-mono uppercase tracking-wider text-sm shadow-none",
                        isLight
                          ? "bg-[#fafafb] border-slate-900/12 text-slate-950"
                          : "bg-[#0b0c10] border-white/[0.12] text-white"
                      )}
                    />
                  </div>
                  <TechFieldError message={loginError} />
                </div>

                <SheenButton
                  type="submit"
                  disabled={loggingIn}
                  className={cn(
                    "w-full h-11 text-[13px]",
                    isLight
                      ? "shop-on-dark bg-[#111113] text-white hover:bg-[#232328] shadow-[0_14px_30px_-12px_rgba(15,23,42,0.45)]"
                      : "bg-white text-[#09090b] hover:bg-zinc-200"
                  )}
                >
                  <span>{loggingIn ? "正在验证..." : "验证进入代理报价中心"}</span>
                </SheenButton>
              </form>

              <div
                className={cn(
                  "pt-4 border-t text-center text-[11px]",
                  isLight
                    ? "border-slate-900/[0.06] text-slate-500"
                    : "border-white/[0.07] text-zinc-500"
                )}
              >
                普通零售用户请访问{" "}
                <Link
                  href="/"
                  className={cn(
                    "font-medium underline underline-offset-2",
                    isLight ? "text-slate-900" : "text-zinc-200"
                  )}
                >
                  瓜皮发卡客户端商城
                </Link>
              </div>
            </SpotlightCard>
          </motion.div>
        ) : (
          /* ============================================================
             AUTHENTICATED: Flagship B2B Wholesale Dashboard
             ============================================================ */
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: APPLE_EASE }}
            className="space-y-6"
          >
            {/* Agent Identity Hero + KPI Row */}
            <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-3 py-0.5 text-xs font-medium",
                      isLight
                        ? "border-slate-900/[0.08] bg-white text-slate-700"
                        : "border-white/[0.1] bg-white/[0.04] text-zinc-200"
                    )}
                  >
                    <Sparkles className="size-3 text-emerald-500" />
                    {agent.tier_name} · 默认 {discountText(agent.discount_percent)}
                  </span>
                </div>
                <h1
                  className={cn(
                    "text-2xl sm:text-[32px] font-semibold tracking-[-0.03em]",
                    isLight ? "text-slate-950" : "text-white"
                  )}
                >
                  {agent.name}，欢迎查看实时渠道报价
                </h1>
                <p className={cn("text-xs", isLight ? "text-slate-500" : "text-zinc-400")}>
                  单品专享固定价优先于等级折扣；下方拿货价为您的实时结算价，支持直接扫码提卡与一键生成对外销售报价文案。
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPromoModalOpen(true)}
                  className={cn(
                    "inline-flex items-center gap-1.5 h-9 px-4 rounded-full border text-xs font-medium transition-colors cursor-pointer",
                    isLight
                      ? "border-emerald-600/25 bg-emerald-50 text-emerald-800 hover:bg-emerald-100/80 shadow-2xs"
                      : "border-emerald-400/30 bg-emerald-400/10 text-emerald-300 hover:bg-emerald-400/15"
                  )}
                >
                  <BadgePercent className="size-3.5" />
                  <span>免费查半价资格</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCopyModalOpen(true)}
                  className={cn(
                    "inline-flex items-center gap-1.5 h-9 px-4 rounded-full border text-xs font-medium transition-colors cursor-pointer",
                    isLight
                      ? "border-slate-900/[0.1] bg-white text-slate-800 hover:bg-slate-50 shadow-2xs"
                      : "border-white/[0.12] bg-white/[0.04] text-zinc-100 hover:bg-white/[0.09]"
                  )}
                >
                  <ClipboardCopy className="size-3.5 text-emerald-500" />
                  <span>复制群发报价文案</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.open("/api/v1/agent/products/export", "_blank")}
                  className={cn(
                    "inline-flex items-center gap-1.5 h-9 px-4 rounded-full border text-xs font-medium transition-colors cursor-pointer",
                    isLight
                      ? "border-slate-900/[0.1] bg-white text-slate-800 hover:bg-slate-50 shadow-2xs"
                      : "border-white/[0.12] bg-white/[0.04] text-zinc-100 hover:bg-white/[0.09]"
                  )}
                >
                  <Download className="size-3.5" />
                  <span>导出 CSV 报价表</span>
                </button>
              </div>
            </section>

            {/* Mobile Tab Switcher */}
            <div className="flex md:hidden items-center gap-2">
              <button
                type="button"
                onClick={() => setActiveTab("prices")}
                className={cn(
                  "flex-1 h-9 rounded-full text-xs font-medium border cursor-pointer",
                  activeTab === "prices"
                    ? isLight
                      ? "shop-on-dark bg-[#111113] text-white border-transparent"
                      : "bg-white text-[#09090b] border-transparent"
                    : isLight
                      ? "bg-white border-slate-900/10 text-slate-600"
                      : "bg-white/[0.04] border-white/10 text-zinc-400"
                )}
              >
                实时拿货报价
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("orders")}
                className={cn(
                  "flex-1 h-9 rounded-full text-xs font-medium border cursor-pointer",
                  activeTab === "orders"
                    ? isLight
                      ? "shop-on-dark bg-[#111113] text-white border-transparent"
                      : "bg-white text-[#09090b] border-transparent"
                    : isLight
                      ? "bg-white border-slate-900/10 text-slate-600"
                      : "bg-white/[0.04] border-white/10 text-zinc-400"
                )}
              >
                我的拿货单 ({orders.length})
              </button>
            </div>

            {/* 4 Clean KPI Cards */}
            <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
              {[
                {
                  label: "当前可售 SKU",
                  value: `${products.length} 款`,
                  sub: "全线现货 / 秒发通道",
                  icon: Package,
                },
                {
                  label: "我的渠道默认折扣",
                  value: discountText(agent.discount_percent),
                  sub: "单品固定价更优优先",
                  icon: BadgePercent,
                },
                {
                  label: "平均单笔建议毛利",
                  value: `+¥${avgProfit.toFixed(0)}`,
                  sub: "按官方建议零售价测算",
                  icon: TrendingUp,
                },
                {
                  label: "我的累计拿货单",
                  value: `${orders.length} 笔`,
                  sub: "随时查看历史卡密",
                  icon: ShoppingBag,
                },
              ].map((card) => {
                const Icon = card.icon;
                return (
                  <div
                    key={card.label}
                    className={cn(
                      "rounded-2xl border p-4 sm:p-5 space-y-2 transition-colors",
                      isLight
                        ? "bg-white border-slate-900/[0.07] shadow-[0_6px_24px_-14px_rgba(15,23,42,0.12)]"
                        : "bg-[#121316] border-white/[0.08]"
                    )}
                  >
                    <div className="flex items-center justify-between text-xs">
                      <span className={cn(isLight ? "text-slate-500" : "text-zinc-400")}>{card.label}</span>
                      <Icon className="size-4 text-emerald-500 opacity-85" />
                    </div>
                    <div
                      className={cn(
                        "text-xl sm:text-2xl font-semibold tracking-tight tabular-nums",
                        isLight ? "text-slate-950" : "text-white"
                      )}
                    >
                      {card.value}
                    </div>
                    <div className={cn("text-[11px]", isLight ? "text-slate-400" : "text-zinc-500")}>
                      {card.sub}
                    </div>
                  </div>
                );
              })}
            </section>

            <AnimatePresence mode="wait">
              {activeTab === "prices" ? (
                <motion.section
                  key="tab-prices"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-4"
                >
                  {/* Filter Bar */}
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSelectedBrand("all")}
                        className={cn(
                          "relative h-8 px-3.5 rounded-full text-xs font-medium border transition-colors cursor-pointer",
                          selectedBrand === "all"
                            ? isLight
                              ? "shop-on-dark border-transparent text-white"
                              : "border-transparent text-[#09090b]"
                            : isLight
                              ? "border-slate-900/[0.08] bg-white text-slate-600 hover:text-slate-950"
                              : "border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-white"
                        )}
                      >
                        {selectedBrand === "all" && (
                          <motion.span
                            layoutId="agent-brand-pill"
                            transition={SPRING_SNAPPY}
                            className={cn(
                              "absolute inset-0 rounded-full",
                              isLight ? "bg-[#111113]" : "bg-white"
                            )}
                          />
                        )}
                        <span className="relative z-10">全部 ({products.length})</span>
                      </button>
                      {brandTabs.map(({ key, meta, count }) => {
                        const active = selectedBrand === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setSelectedBrand(key)}
                            className={cn(
                              "relative h-8 px-3.5 rounded-full text-xs font-medium border transition-colors cursor-pointer inline-flex items-center gap-1.5",
                              active
                                ? isLight
                                  ? "shop-on-dark border-transparent text-white"
                                  : "border-transparent text-[#09090b]"
                                : isLight
                                  ? "border-slate-900/[0.08] bg-white text-slate-600 hover:text-slate-950"
                                  : "border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-white"
                            )}
                          >
                            {active && (
                              <motion.span
                                layoutId="agent-brand-pill"
                                transition={SPRING_SNAPPY}
                                className={cn(
                                  "absolute inset-0 rounded-full",
                                  isLight ? "bg-[#111113]" : "bg-white"
                                )}
                              />
                            )}
                            <meta.Mark className="relative z-10 size-3.5" />
                            <span className="relative z-10">
                              {meta.name} ({count})
                            </span>
                          </button>
                        );
                      })}
                    </div>

                    <div className="flex items-center gap-2">
                      <div className="relative flex-1 sm:w-56">
                        <Search
                          className={cn(
                            "pointer-events-none size-3.5 absolute left-3 top-2.5",
                            isLight ? "text-slate-400" : "text-zinc-500"
                          )}
                        />
                        <Input
                          value={search}
                          onChange={(e) => setSearch(e.target.value)}
                          placeholder="搜索商品或档位..."
                          className={cn(
                            "h-8 pl-8 text-xs rounded-full shadow-none",
                            isLight
                              ? "bg-white border-slate-900/10 text-slate-900"
                              : "bg-white/[0.04] border-white/[0.09] text-zinc-100"
                          )}
                        />
                      </div>
                      <button
                        type="button"
                        onClick={loadWorkspace}
                        disabled={loadingData}
                        className={cn(
                          "h-8 px-3 rounded-full border text-xs inline-flex items-center gap-1 cursor-pointer",
                          isLight
                            ? "bg-white border-slate-900/10 text-slate-600 hover:text-slate-950"
                            : "bg-white/[0.04] border-white/[0.09] text-zinc-300 hover:text-white"
                        )}
                      >
                        <RefreshCw className={cn("size-3.5", loadingData && "animate-spin")} />
                        <span>刷新</span>
                      </button>
                    </div>
                  </div>

                  {/* Clean Apple Wholesale Price Table */}
                  <div
                    className={cn(
                      "rounded-3xl border overflow-hidden",
                      isLight
                        ? "bg-white border-slate-900/[0.08] shadow-[0_14px_40px_-24px_rgba(15,23,42,0.14)]"
                        : "bg-[#121316] border-white/[0.08]"
                    )}
                  >
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[780px] text-left border-collapse">
                        <thead>
                          <tr
                            className={cn(
                              "border-b text-[11px] font-medium",
                              isLight
                                ? "border-slate-900/[0.06] bg-[#fafafb] text-slate-500"
                                : "border-white/[0.07] bg-white/[0.02] text-zinc-400"
                            )}
                          >
                            <th className="py-3.5 px-5">商品与档位</th>
                            <th className="py-3.5 px-4">代理拿货价</th>
                            <th className="py-3.5 px-4">官方建议零售价</th>
                            <th className="py-3.5 px-4">单笔建议毛利</th>
                            <th className="py-3.5 px-4">实时库存</th>
                            <th className="py-3.5 px-5 text-right">自助提卡</th>
                          </tr>
                        </thead>
                        <tbody
                          className={cn(
                            "divide-y",
                            isLight ? "divide-slate-900/[0.05]" : "divide-white/[0.06]"
                          )}
                        >
                          {filteredProducts.length === 0 ? (
                            <tr>
                              <td colSpan={6} className="py-14 text-center text-xs text-zinc-500">
                                暂无匹配商品，请尝试切换品牌或清空关键词
                              </td>
                            </tr>
                          ) : (
                            filteredProducts.map((p) => {
                              const bk = resolveBrandKey(p);
                              const meta = BRAND_META[bk] || BRAND_META.chatgpt;
                              const outOfStock = p.stock <= 0 && p.stock_mode !== "auto_generate";
                              const profitNum = Number(p.profit_cny);
                              return (
                                <tr
                                  key={p.id}
                                  className={cn(
                                    "transition-colors",
                                    isLight ? "hover:bg-slate-50/80" : "hover:bg-white/[0.025]"
                                  )}
                                >
                                  <td className="py-3.5 px-5">
                                    <div className="flex items-center gap-3">
                                      <span
                                        className={cn(
                                          "size-9 rounded-xl border flex items-center justify-center shrink-0",
                                          isLight
                                            ? "bg-slate-50 border-slate-900/[0.08] text-slate-800"
                                            : "bg-white/[0.05] border-white/[0.1] text-zinc-200"
                                        )}
                                      >
                                        <meta.Mark className="size-4" />
                                      </span>
                                      <div className="min-w-0">
                                        <div className="flex items-center gap-1.5">
                                          <span
                                            className={cn(
                                              "text-[13px] font-semibold truncate",
                                              isLight ? "text-slate-950" : "text-white"
                                            )}
                                          >
                                            {p.title}
                                          </span>
                                          {p.is_hot && (
                                            <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-500/12 px-1.5 py-0.5 text-[9px] font-semibold text-rose-600 dark:text-rose-400">
                                              <Flame className="size-2.5" />热销
                                            </span>
                                          )}
                                        </div>
                                        <div
                                          className={cn(
                                            "text-[11px] mt-0.5",
                                            isLight ? "text-slate-500" : "text-zinc-400"
                                          )}
                                        >
                                          {meta.name} · {p.plan_badge || p.plan_type}
                                        </div>
                                      </div>
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-4">
                                    <div className="flex items-baseline gap-1.5">
                                      <span
                                        className={cn(
                                          "text-[17px] font-semibold font-mono tabular-nums",
                                          isLight ? "text-slate-950" : "text-white"
                                        )}
                                      >
                                        ¥{formatMoney(p.agent_price_cny)}
                                      </span>
                                      <span
                                        className={cn(
                                          "rounded-md px-1.5 py-0.5 text-[10px] font-medium",
                                          p.pricing_mode === "fixed"
                                            ? isLight
                                              ? "bg-sky-50 text-sky-700 border border-sky-200/80"
                                              : "bg-sky-500/15 text-sky-300 border border-sky-400/25"
                                            : isLight
                                              ? "bg-slate-100 text-slate-600"
                                              : "bg-white/[0.06] text-zinc-300"
                                        )}
                                      >
                                        {p.pricing_mode === "fixed"
                                          ? "专享价"
                                          : discountText(agent.discount_percent)}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-4 font-mono text-xs tabular-nums">
                                    <span className={cn(isLight ? "text-slate-600" : "text-zinc-300")}>
                                      ¥{formatMoney(p.retail_price_cny)}
                                    </span>
                                  </td>
                                  <td className="py-3.5 px-4 font-mono text-xs tabular-nums">
                                    <span
                                      className={cn(
                                        "font-semibold",
                                        profitNum >= 0
                                          ? "text-emerald-600 dark:text-emerald-400"
                                          : "text-rose-500"
                                      )}
                                    >
                                      {profitNum >= 0 ? "+" : ""}¥{formatMoney(p.profit_cny)}
                                    </span>
                                    <span
                                      className={cn(
                                        "ml-1.5 text-[11px]",
                                        isLight ? "text-slate-400" : "text-zinc-500"
                                      )}
                                    >
                                      ({p.margin_percent}%)
                                    </span>
                                  </td>
                                  <td className="py-3.5 px-4 text-xs">
                                    <div className="inline-flex items-center gap-1.5">
                                      <span
                                        className={cn(
                                          "size-1.5 rounded-full",
                                          outOfStock ? "bg-zinc-400" : "bg-emerald-500"
                                        )}
                                      />
                                      <span className={cn(isLight ? "text-slate-700" : "text-zinc-300")}>
                                        {p.stock_mode === "auto_generate" || p.fulfillment_type === "proxy_ip"
                                          ? "现货充足"
                                          : p.stock > 0
                                            ? `余 ${p.stock} 枚`
                                            : "缺货"}
                                      </span>
                                    </div>
                                  </td>
                                  <td className="py-3.5 px-5 text-right">
                                    <SheenButton
                                      disabled={outOfStock}
                                      onClick={() => openBuyModal(p)}
                                      className={cn(
                                        "h-8 px-4 text-xs",
                                        isLight
                                          ? "shop-on-dark bg-[#111113] text-white hover:bg-[#27272a]"
                                          : "bg-white text-[#09090b] hover:bg-zinc-200"
                                      )}
                                    >
                                      {outOfStock ? "缺货" : "立即拿货"}
                                    </SheenButton>
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </motion.section>
              ) : (
                /* MY WHOLESALE ORDERS TAB */
                <motion.section
                  key="tab-orders"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -4 }}
                  transition={{ duration: 0.2 }}
                  className="space-y-4"
                >
                  {orders.length === 0 ? (
                    <SpotlightCard innerClassName="py-16 px-6 text-center space-y-2">
                      <div className={cn("text-sm font-semibold", isLight ? "text-slate-900" : "text-white")}>
                        暂无渠道拿货订单
                      </div>
                      <p className={cn("text-xs", isLight ? "text-slate-500" : "text-zinc-400")}>
                        在「实时拿货报价」中点击「立即拿货」，即可按代理价扫码结算并自动秒发卡密。
                      </p>
                    </SpotlightCard>
                  ) : (
                    orders.map((row) => (
                      <SpotlightCard
                        key={row.order.order_no}
                        accent="emerald"
                        innerClassName="p-5 space-y-4"
                      >
                        <div
                          className={cn(
                            "flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b",
                            isLight ? "border-slate-900/[0.06]" : "border-white/[0.08]"
                          )}
                        >
                          <div className="space-y-0.5">
                            <div
                              className={cn(
                                "font-mono text-sm font-semibold",
                                isLight ? "text-slate-950" : "text-white"
                              )}
                            >
                              {row.order.order_no}
                            </div>
                            <div className={cn("text-xs", isLight ? "text-slate-500" : "text-zinc-400")}>
                              {row.order.product_title} × {row.order.quantity} · 拿货单价 ¥
                              {formatMoney(row.order.unit_price)} · 实付{" "}
                              <strong className={cn("font-mono", isLight ? "text-slate-950" : "text-white")}>
                                ¥{formatMoney(row.order.total_amount)}
                              </strong>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <StatusBadge status={row.order.status} />
                            {row.order.status === "pending_payment" && row.order.pay_url && (
                              <a
                                href={row.order.pay_url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className={cn(
                                  "inline-flex items-center gap-1 h-7 px-3 rounded-full text-[11px] font-medium",
                                  isLight
                                    ? "shop-on-dark bg-[#111113] text-white"
                                    : "bg-white text-[#09090b]"
                                )}
                              >
                                继续支付 <ExternalLink className="size-3" />
                              </a>
                            )}
                          </div>
                        </div>

                        {row.cdks.length > 0 && (
                          <div className="space-y-2">
                            <div className="flex items-center justify-between">
                              <span className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                已发放 {row.cdks.length} 枚卡密
                              </span>
                              {row.cdks.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(row.cdks.join("\n"));
                                    toast.success(`已复制全部 ${row.cdks.length} 枚卡密`);
                                  }}
                                  className="text-xs font-medium text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
                                >
                                  一键复制全部
                                </button>
                              )}
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {row.cdks.map((code) => (
                                <div
                                  key={code}
                                  className={cn(
                                    "flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs",
                                    isLight
                                      ? "border-emerald-200 bg-emerald-50/70 text-emerald-950"
                                      : "border-emerald-400/25 bg-emerald-400/[0.06] text-emerald-100"
                                  )}
                                >
                                  <code className="font-mono font-semibold truncate select-all">{code}</code>
                                  <div className="flex items-center gap-1.5 shrink-0">
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard.writeText(code);
                                        toast.success("已复制卡密");
                                      }}
                                      className="p-1 rounded hover:bg-black/10 cursor-pointer"
                                      title="复制"
                                    >
                                      <Copy className="size-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => router.push(`/redeem?cdk=${encodeURIComponent(code)}`)}
                                      className="p-1 rounded hover:bg-black/10 cursor-pointer"
                                      title="去激活台"
                                    >
                                      <ArrowUpRight className="size-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {row.proxy_items && row.proxy_items.length > 0 && (
                          <div className="space-y-2">
                            {row.proxy_items.map((px) => (
                              <div
                                key={px.id}
                                className={cn(
                                  "rounded-xl border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2",
                                  isLight
                                    ? "border-sky-200 bg-sky-50/70 text-slate-900"
                                    : "border-sky-400/25 bg-sky-400/[0.06] text-zinc-100"
                                )}
                              >
                                <div className="min-w-0">
                                  <div className="font-medium">{px.isp_location_cn || px.isp_location}</div>
                                  <code className="font-mono text-[11px] break-all select-all">
                                    {px.direct_ip || px.ip}
                                  </code>
                                </div>
                                <button
                                  type="button"
                                  onClick={() => {
                                    navigator.clipboard.writeText(px.direct_ip || px.ip);
                                    toast.success("已复制代理线路");
                                  }}
                                  className="inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] cursor-pointer"
                                >
                                  <Copy className="size-3" /> 复制
                                </button>
                              </div>
                            ))}
                          </div>
                        )}
                      </SpotlightCard>
                    ))
                  )}
                </motion.section>
              )}
            </AnimatePresence>
          </motion.div>
        )}
      </main>

      {/* ============================================================
          COPY SALES SCRIPT MODAL (Retail Copy vs Wholesale Memo)
         ============================================================ */}
      <AnimatePresence>
        {copyModalOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setCopyModalOpen(false)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 10 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={SPRING_SNAPPY}
              onClick={(e) => e.stopPropagation()}
              className={cn(
                "shop-theme-menu w-full max-w-lg rounded-3xl border p-6 space-y-4 shadow-2xl",
                isLight ? "bg-white border-slate-200 text-slate-900" : "bg-[#121318] border-white/[0.12] text-zinc-100"
              )}
            >
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold">一键生成报价文案</h3>
                <button
                  type="button"
                  onClick={() => setCopyModalOpen(false)}
                  className="p-1 rounded-full opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="size-4" />
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCopyMode("retail")}
                  className={cn(
                    "rounded-2xl border p-3 text-left text-xs transition-all cursor-pointer",
                    copyMode === "retail"
                      ? isLight
                        ? "border-slate-900 bg-slate-900/[0.04] font-semibold"
                        : "border-emerald-400/60 bg-emerald-400/10 font-semibold"
                      : isLight
                        ? "border-slate-200 text-slate-600"
                        : "border-white/10 text-zinc-400"
                  )}
                >
                  <div>给客户群发（推荐）</div>
                  <div className="text-[10px] font-normal opacity-75 mt-0.5">仅含零售价，自动隐藏拿货价</div>
                </button>
                <button
                  type="button"
                  onClick={() => setCopyMode("wholesale")}
                  className={cn(
                    "rounded-2xl border p-3 text-left text-xs transition-all cursor-pointer",
                    copyMode === "wholesale"
                      ? isLight
                        ? "border-slate-900 bg-slate-900/[0.04] font-semibold"
                        : "border-emerald-400/60 bg-emerald-400/10 font-semibold"
                      : isLight
                        ? "border-slate-200 text-slate-600"
                        : "border-white/10 text-zinc-400"
                  )}
                >
                  <div>代理自存备忘</div>
                  <div className="text-[10px] font-normal opacity-75 mt-0.5">含拿货价、零售价与单笔毛利</div>
                </button>
              </div>

              <textarea
                readOnly
                rows={11}
                value={salesCopyText}
                className={cn(
                  "w-full rounded-2xl border p-3.5 text-xs font-mono leading-relaxed focus:outline-none",
                  isLight
                    ? "bg-slate-50 border-slate-200 text-slate-800"
                    : "bg-[#0a0b0f] border-white/10 text-zinc-200"
                )}
              />

              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setCopyModalOpen(false)}
                  className="h-9 px-4 rounded-full border text-xs cursor-pointer"
                >
                  关闭
                </button>
                <SheenButton
                  onClick={() => {
                    navigator.clipboard.writeText(salesCopyText);
                    toast.success("报价文案已复制，可直接粘贴发送！");
                    setCopyModalOpen(false);
                  }}
                  className={cn(
                    "h-9 px-5 text-xs",
                    isLight
                      ? "shop-on-dark bg-[#111113] text-white"
                      : "bg-white text-[#09090b]"
                  )}
                >
                  <Copy className="size-3.5" />
                  <span>一键复制文案</span>
                </SheenButton>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ============================================================
          WHOLESALE QUICK-ORDER MODAL (Live RollingPrice + Auto Polling)
         ============================================================ */}
      <AnimatePresence>
        {buyProduct && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setBuyProduct(null)}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 8 }}
              transition={SPRING_SNAPPY}
              onClick={(e) => e.stopPropagation()}
              className={cn(
                "shop-theme-menu w-full max-w-lg max-h-[88vh] overflow-y-auto rounded-3xl border p-6 space-y-5 shadow-2xl",
                isLight ? "bg-white border-slate-200 text-slate-900" : "bg-[#121318] border-white/[0.12] text-zinc-100"
              )}
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="text-[11px] font-medium text-emerald-600 dark:text-emerald-400">
                    渠道代理直采 · 付款秒发
                  </div>
                  <h3 className="text-base font-semibold mt-0.5">{buyProduct.title}</h3>
                  <div className={cn("text-xs mt-0.5", isLight ? "text-slate-500" : "text-zinc-400")}>
                    代理单价 ¥{formatMoney(buyProduct.agent_price_cny)} · 建议零售 ¥
                    {formatMoney(buyProduct.retail_price_cny)}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setBuyProduct(null)}
                  className="p-1.5 rounded-full opacity-70 hover:opacity-100 cursor-pointer"
                >
                  <X className="size-4" />
                </button>
              </div>

              {deliveredCDKs.length > 0 ? (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-emerald-600 dark:text-emerald-400 font-semibold text-sm">
                    <CheckCircle2 className="size-4.5" />
                    <span>拿货成功，已发放 {deliveredCDKs.length} 枚卡密！</span>
                  </div>
                  <div className="space-y-2 max-h-56 overflow-y-auto">
                    {deliveredCDKs.map((code) => (
                      <div
                        key={code}
                        className={cn(
                          "flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-mono",
                          isLight ? "border-emerald-200 bg-emerald-50" : "border-emerald-400/25 bg-emerald-400/10"
                        )}
                      >
                        <span className="truncate select-all font-semibold">{code}</span>
                        <button
                          type="button"
                          onClick={() => {
                            navigator.clipboard.writeText(code);
                            toast.success("已复制卡密");
                          }}
                          className="shrink-0 text-[11px] underline cursor-pointer"
                        >
                          复制
                        </button>
                      </div>
                    ))}
                  </div>
                  <div className="flex justify-end gap-2">
                    <SheenButton
                      onClick={() => {
                        navigator.clipboard.writeText(deliveredCDKs.join("\n"));
                        toast.success("已复制全部卡密");
                      }}
                      className={cn(
                        "h-9 px-5 text-xs",
                        isLight ? "shop-on-dark bg-[#111113] text-white" : "bg-white text-[#09090b]"
                      )}
                    >
                      <Copy className="size-3.5" />
                      <span>一键复制全部卡密</span>
                    </SheenButton>
                  </div>
                </div>
              ) : deliveredProxies.length > 0 ? (
                <div className="space-y-3">
                  <div className="flex items-center gap-2 text-sky-600 dark:text-sky-400 font-semibold text-sm">
                    <CheckCircle2 className="size-4.5" />
                    <span>已交付 {deliveredProxies.length} 条静态住宅线路</span>
                  </div>
                  {deliveredProxies.map((px) => (
                    <div key={px.id} className="rounded-xl border p-3 text-xs space-y-1">
                      <div className="font-semibold">{px.isp_location_cn || px.isp_location}</div>
                      <code className="font-mono break-all select-all">{px.direct_ip || px.ip}</code>
                    </div>
                  ))}
                </div>
              ) : createdOrder ? (
                <div className="space-y-4">
                  <div
                    className={cn(
                      "rounded-2xl border p-4 space-y-2 text-xs",
                      isLight ? "bg-slate-50 border-slate-200" : "bg-white/[0.03] border-white/[0.08]"
                    )}
                  >
                    <div className="flex items-center justify-between">
                      <span className="opacity-70">拿货单号</span>
                      <code className="font-mono font-semibold">{createdOrder.order.order_no}</code>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="opacity-70">代理应付金额</span>
                      <span className="text-lg font-semibold font-mono">
                        ¥{formatMoney(createdOrder.order.total_amount)}
                      </span>
                    </div>
                    {remainingSecs !== null && (
                      <div className="flex items-center justify-between text-amber-600 dark:text-amber-300">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="size-3.5" /> 支付有效期
                        </span>
                        <span className="font-mono">
                          {String(Math.floor(remainingSecs / 60)).padStart(2, "0")}:
                          {String(remainingSecs % 60).padStart(2, "0")}
                        </span>
                      </div>
                    )}
                  </div>

                  {createdOrder.payment.qr_code && (
                    <div className="rounded-xl border p-3 font-mono text-xs break-all opacity-85">
                      支付二维码链接：{createdOrder.payment.qr_code}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2">
                    {createdOrder.payment.mode === "mock" ? (
                      <SheenButton
                        onClick={triggerMockPay}
                        className={cn(
                          "h-9 px-5 text-xs",
                          isLight ? "shop-on-dark bg-[#111113] text-white" : "bg-white text-[#09090b]"
                        )}
                      >
                        模拟支付并立即发卡
                      </SheenButton>
                    ) : (
                      createdOrder.payment.pay_url && (
                        <a
                          href={createdOrder.payment.pay_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className={cn(
                            "inline-flex items-center gap-1.5 h-9 px-5 rounded-full text-xs font-semibold",
                            isLight ? "shop-on-dark bg-[#111113] text-white" : "bg-white text-[#09090b]"
                          )}
                        >
                          打开收银台支付 <ExternalLink className="size-3.5" />
                        </a>
                      )
                    )}
                    <button
                      type="button"
                      onClick={() => void checkPaidStatus(false)}
                      className="h-9 px-4 rounded-full border text-xs cursor-pointer"
                    >
                      检查支付状态
                    </button>
                  </div>
                </div>
              ) : (
                <form noValidate onSubmit={submitWholesaleOrder} className="space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <Label className="text-xs">接收邮箱 *</Label>
                      <div className="relative">
                        <Mail className="pointer-events-none size-3.5 opacity-50 absolute left-3 top-3" />
                        <Input
                          value={buyerEmail}
                          onChange={(e) => setBuyerEmail(e.target.value)}
                          placeholder="agent@example.com"
                          className="h-10 pl-9 rounded-xl text-xs"
                        />
                      </div>
                      <TechFieldError message={orderErrors.email} />
                    </div>
                    <div className="space-y-1.5">
                      <Label className="text-xs">查单密码（≥4 位）*</Label>
                      <div className="relative">
                        <Lock className="pointer-events-none size-3.5 opacity-50 absolute left-3 top-3" />
                        <Input
                          value={queryPassword}
                          onChange={(e) => setQueryPassword(e.target.value)}
                          placeholder="用于凭单查卡密"
                          className="h-10 pl-9 rounded-xl text-xs"
                        />
                      </div>
                      <TechFieldError message={orderErrors.pwd} />
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">拿货数量 (1–50)</Label>
                    <div className="flex items-center gap-2 max-w-[200px]">
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                        className="size-9 rounded-xl border flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="size-3.5" />
                      </button>
                      <Input
                        type="number"
                        min={1}
                        max={50}
                        value={quantity}
                        onChange={(e) =>
                          setQuantity(Math.max(1, Math.min(50, Number(e.target.value) || 1)))
                        }
                        className="h-9 text-center font-mono text-xs rounded-xl"
                      />
                      <button
                        type="button"
                        onClick={() => setQuantity((q) => Math.min(50, q + 1))}
                        className="size-9 rounded-xl border flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="size-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <Label className="text-xs">支付方式</Label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {channels.flatMap((g) =>
                        g.channels.map((ch) => {
                          const selected = selectedProvider === g.provider && selectedChannel === ch;
                          const isAli = ch === "alipay" || g.provider === "alipay_f2f";
                          const isWx = ch === "wxpay";
                          return (
                            <button
                              key={`${g.provider}:${ch}`}
                              type="button"
                              onClick={() => {
                                setSelectedProvider(g.provider);
                                setSelectedChannel(ch);
                              }}
                              className={cn(
                                "flex items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-xs transition-all cursor-pointer",
                                selected
                                  ? isAli
                                    ? "border-sky-500 bg-sky-500/10 font-semibold"
                                    : isWx
                                      ? "border-emerald-500 bg-emerald-500/10 font-semibold"
                                      : "border-current bg-current/5 font-semibold"
                                  : "opacity-80 hover:opacity-100"
                              )}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <span
                                  className={cn(
                                    "size-6 rounded-lg flex items-center justify-center text-[11px] font-bold text-white shrink-0",
                                    isAli ? "bg-[#1677ff]" : isWx ? "bg-[#07c160]" : "bg-zinc-600"
                                  )}
                                >
                                  {isAli ? "支" : isWx ? "微" : "测"}
                                </span>
                                <span className="truncate">
                                  {formatPaymentOption(g.provider, ch, g.display_name)}
                                </span>
                              </div>
                              {selected && <CheckCircle2 className="size-4 text-emerald-500 shrink-0" />}
                            </button>
                          );
                        })
                      )}
                    </div>
                    <TechFieldError message={orderErrors.channel} />
                  </div>

                  <div className="pt-4 border-t border-current/10 flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[11px] opacity-65">代理应付总额</div>
                      <div className="flex items-baseline gap-2">
                        <RollingPrice
                          value={(Number(buyProduct.agent_price_cny) * quantity).toFixed(2)}
                          className="text-2xl font-semibold"
                        />
                        <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-mono">
                          预计毛利 +¥{(Number(buyProduct.profit_cny) * quantity).toFixed(2)}
                        </span>
                      </div>
                    </div>
                    <SheenButton
                      type="submit"
                      disabled={submittingOrder}
                      className={cn(
                        "h-10 px-6 text-xs",
                        isLight ? "shop-on-dark bg-[#111113] text-white" : "bg-white text-[#09090b]"
                      )}
                    >
                      {submittingOrder ? "下单中..." : "立即结算拿货"}
                    </SheenButton>
                  </div>
                </form>
              )}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <PromoEligibilityModal
        open={promoModalOpen}
        onClose={() => setPromoModalOpen(false)}
        endpoint="/api/v1/agent/check-promo"
      />
    </>
  );
}

export default function AgentPortalPage() {
  return (
    <ShopShell>
      <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-xs text-zinc-500">加载代理中心...</div>}>
        <AgentPortalInner />
      </Suspense>
    </ShopShell>
  );
}
