"use client";

import { useEffect, useState, useCallback, useMemo, Suspense } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ArrowLeft,
  ArrowUpRight,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  ExternalLink,
  Flame,
  Lock,
  Mail,
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  Tag,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest, Product, ProxyOrderItem, ShopOrder } from "@/lib/api";
import {
  StorefrontFooter,
  StorefrontHeader,
} from "@/components/shop/storefront-header";
import { ProductCardArt } from "@/components/shop/product-card-art";
import {
  SpotlightCard,
  TechBackdrop,
  TechFieldError,
  TECH_INPUT_CLASS,
  TECH_INPUT_ERROR_CLASS,
  isValidEmail,
} from "@/components/shop/tech-primitives";
import { ShopShell } from "@/components/shop/shop-theme";
import { PromoEligibilityModal } from "@/components/shop/promo-checker";
import { RollingPrice, SheenButton, APPLE_EASE } from "@/components/shop/motion-primitives";
import { formatMoney } from "@/components/admin/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";

interface PaymentChannelGroup {
  provider: string;
  display_name: string;
  channels: string[];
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

const STORE_TABS_LIST =
  "w-full justify-start rounded-none border-b border-white/[0.08] bg-transparent p-0 h-auto gap-7";
const STORE_TAB_TRIGGER =
  "relative flex-none rounded-none border-0 border-b-2 border-transparent bg-transparent px-0 pb-3 pt-1 text-xs font-medium text-zinc-400 shadow-none transition-colors hover:text-zinc-100 data-[state=active]:border-b-white data-[state=active]:text-white data-[state=active]:bg-transparent data-[state=active]:shadow-none cursor-pointer";

function formatPaymentOption(provider: string, channel: string, displayName: string): string {
  if (channel === "alipay") {
    return provider === "alipay_f2f" ? "支付宝官方直连 · 即时发卡" : "支付宝 · 即时自动发卡";
  }
  if (channel === "wxpay") {
    return "微信支付 · 即时自动发卡";
  }
  if (channel === "mock") {
    return "测试 / 人工确认模式";
  }
  return displayName;
}

function resolveBrandKey(p: Product): string {
  if (p.fulfillment_type === "proxy_ip" || (p.service_code || "").toLowerCase() === "proxy") {
    return "proxy";
  }
  const svc = (p.service_code || "chatgpt").toLowerCase().trim();
  if (svc === "gpt" || svc === "chatgpt" || svc === "") return "chatgpt";
  return svc;
}

function getTierShortLabel(p: Product): string {
  if (p.fulfillment_type === "proxy_ip") {
    return p.title.replace(/静态家宽\s*IP/i, "").trim() || p.plan_badge || p.plan_type;
  }
  const raw = (p.plan_badge || p.plan_type || p.title).trim();
  return (
    raw
      .replace(/^Google\s+AI\s+/i, "")
      .replace(/^ChatGPT\s+/i, "")
      .replace(/^GPT\s+/i, "")
      .replace(/^Claude\s+/i, "")
      .replace(/^Grok\s+/i, "")
      .replace(/^Hermes\s+/i, "")
      .replace(/^opencode\s+/i, "")
      .trim() || raw
  );
}

function ProductDetailInner() {
  const params = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const slug = params?.slug || "";

  const [product, setProduct] = useState<Product | null>(null);
  const [allCatalog, setAllCatalog] = useState<Product[]>([]);
  const [otherProducts, setOtherProducts] = useState<Product[]>([]);
  const [channels, setChannels] = useState<PaymentChannelGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [checkoutMode, setCheckoutMode] = useState(searchParams.get("buy") === "1");
  const [quantity, setQuantity] = useState(1);
  const [buyerEmail, setBuyerEmail] = useState("");
  const [queryPassword, setQueryPassword] = useState("");
  const [formErrors, setFormErrors] = useState<{
    buyerEmail?: string;
    queryPassword?: string;
    channel?: string;
  }>({});
  const [selectedProvider, setSelectedProvider] = useState("");
  const [selectedChannel, setSelectedChannel] = useState("");
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    title?: string;
    discount_amount: string;
    final_amount: string;
  } | null>(null);
  const [validatingCoupon, setValidatingCoupon] = useState(false);
  const [couponError, setCouponError] = useState("");
  const [remainingSecs, setRemainingSecs] = useState<number | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<CreatedOrderResp | null>(null);
  const [deliveredCDKs, setDeliveredCDKs] = useState<string[]>([]);
  const [deliveredProxies, setDeliveredProxies] = useState<ProxyOrderItem[]>([]);
  const [promoOpen, setPromoOpen] = useState(false);

  useEffect(() => {
    try {
      const savedEmail = window.localStorage.getItem("guapi_last_email");
      if (savedEmail && !buyerEmail) {
        setBuyerEmail(savedEmail);
      }
    } catch {
      // ignore storage errors
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const loadProduct = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setNotFound(false);
    try {
      const [prod, payRes, allProds] = await Promise.all([
        apiRequest<Product>(`/api/v1/shop/products/${encodeURIComponent(slug)}`),
        apiRequest<{ list: PaymentChannelGroup[] }>("/api/v1/shop/payment-channels"),
        apiRequest<{ list: Product[] }>("/api/v1/shop/products").catch(() => ({ list: [] as Product[] })),
      ]);
      const catalogList = allProds.list || [];
      setProduct(prod);
      setAllCatalog(catalogList);
      setOtherProducts(catalogList.filter((item) => item.slug !== prod.slug).slice(0, 3));
      const chList = payRes.list || [];
      setChannels(chList);
      if (chList.length > 0) {
        const firstProvider = chList[0].provider;
        const firstChannel = chList[0].channels[0] || "";
        setSelectedProvider((prev) =>
          prev && chList.some((g) => g.provider === prev) ? prev : firstProvider
        );
        setSelectedChannel((prev) => {
          const valid = chList.some((g) => g.channels.includes(prev));
          return prev && valid ? prev : firstChannel;
        });
      }
    } catch {
      setNotFound(true);
    } finally {
      setLoading(false);
    }
  }, [slug]);

  const initialBuy = searchParams.get("buy") === "1";

  useEffect(() => {
    setCreatedOrder(null);
    setDeliveredCDKs([]);
    setDeliveredProxies([]);
    setQuantity(1);
    setCheckoutMode(initialBuy);
    loadProduct();
  }, [loadProduct, initialBuy]);

  async function handleApplyCoupon() {
    if (!product) return;
    const code = couponInput.trim().toUpperCase();
    if (!code) {
      setAppliedCoupon(null);
      setCouponError("");
      return;
    }
    setValidatingCoupon(true);
    setCouponError("");
    try {
      const res = await apiRequest<{
        valid: boolean;
        code: string;
        title?: string;
        discount_amount: string;
        final_amount: string;
        message?: string;
      }>("/api/v1/shop/coupons/validate", {
        method: "POST",
        body: JSON.stringify({ code, product_id: product.id, quantity }),
      });
      if (!res.valid) {
        setAppliedCoupon(null);
        setCouponError(res.message || "优惠码无效");
        return;
      }
      setAppliedCoupon({
        code: res.code,
        title: res.title,
        discount_amount: res.discount_amount,
        final_amount: res.final_amount,
      });
      toast.success(`已应用优惠码 ${res.code}，立减 ¥${res.discount_amount}`);
    } catch (err) {
      setAppliedCoupon(null);
      setCouponError(err instanceof Error ? err.message : "优惠码校验失败");
    } finally {
      setValidatingCoupon(false);
    }
  }

  // Sibling tiers / specs of the same brand for in-place switching right on the checkout page!
  const sameBrandSpecs = useMemo(() => {
    if (!product || allCatalog.length === 0) return [];
    const bk = resolveBrandKey(product);
    return allCatalog
      .filter((item) => resolveBrandKey(item) === bk)
      .sort(
        (a, b) =>
          (a.sort_order ?? 100) - (b.sort_order ?? 100) ||
          Number(a.price_cny) - Number(b.price_cny)
      );
  }, [product, allCatalog]);

  function handleSwitchSpec(next: Product) {
    if (!product || next.id === product.id) return;
    setProduct(next);
    setOtherProducts(allCatalog.filter((item) => item.slug !== next.slug).slice(0, 3));
    setFormErrors({});
    setCouponError("");
  }

  // Re-validate coupon cleanly when quantity or selected spec changes
  useEffect(() => {
    if (!appliedCoupon || !product) return;
    let cancelled = false;
    apiRequest<{
      valid: boolean;
      code: string;
      title?: string;
      discount_amount: string;
      final_amount: string;
      message?: string;
    }>("/api/v1/shop/coupons/validate", {
      method: "POST",
      body: JSON.stringify({ code: appliedCoupon.code, product_id: product.id, quantity }),
    })
      .then((res) => {
        if (cancelled) return;
        if (res.valid) {
          setAppliedCoupon({
            code: res.code,
            title: res.title,
            discount_amount: res.discount_amount,
            final_amount: res.final_amount,
          });
        } else {
          setAppliedCoupon(null);
          setCouponError(res.message || "当前规格/数量不再满足优惠码条件");
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quantity, product?.id]);

  // Live 15-minute payment countdown timer
  useEffect(() => {
    if (!createdOrder?.order.expires_at || deliveredCDKs.length > 0 || deliveredProxies.length > 0) {
      setRemainingSecs(null);
      return;
    }
    const tick = () => {
      const diff = Math.max(0, Math.floor((new Date(createdOrder.order.expires_at).getTime() - Date.now()) / 1000));
      setRemainingSecs(diff);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [createdOrder, deliveredCDKs.length, deliveredProxies.length]);

  async function submitOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!product) return;
    const trimmedEmail = buyerEmail.trim();
    const trimmedPwd = queryPassword.trim();
    const nextErrors: typeof formErrors = {};

    if (!trimmedEmail) {
      nextErrors.buyerEmail = "请填写接收邮箱";
    } else if (!isValidEmail(trimmedEmail)) {
      nextErrors.buyerEmail = "请输入正确的邮箱格式（如 name@example.com）";
    }
    if (!trimmedPwd) {
      nextErrors.queryPassword = "请设置查单密码（至少 4 位）";
    } else if (trimmedPwd.length < 4) {
      nextErrors.queryPassword = "查单密码长度至少需要 4 位";
    }
    if (!selectedProvider) {
      nextErrors.channel = "当前暂无已启用的支付渠道，请联系管理员开启";
    }
    if (Object.keys(nextErrors).length > 0) {
      setFormErrors(nextErrors);
      return;
    }

    setFormErrors({});
    setSubmitting(true);
    try {
      const res = await apiRequest<CreatedOrderResp>("/api/v1/shop/orders", {
        method: "POST",
        body: JSON.stringify({
          product_id: product.id,
          quantity,
          buyer_email: trimmedEmail,
          query_password: trimmedPwd,
          payment_provider: selectedProvider,
          payment_channel: selectedChannel,
          coupon_code: appliedCoupon?.code || "",
        }),
      });
      setCreatedOrder(res);
      try {
        window.localStorage.setItem("guapi_last_email", trimmedEmail);
        const raw = window.localStorage.getItem("guapi_recent_orders");
        const list = raw ? (JSON.parse(raw) as { orderNo: string; email: string; title: string }[]) : [];
        const nextList = [
          { orderNo: res.order.order_no, email: trimmedEmail, title: product.title },
          ...list.filter((item) => item.orderNo !== res.order.order_no),
        ].slice(0, 6);
        window.localStorage.setItem("guapi_recent_orders", JSON.stringify(nextList));
      } catch {
        // ignore storage errors
      }
      toast.success(`订单 ${res.order.order_no} 创建成功`);
      if (res.payment.mode === "redirect" && res.payment.pay_url) {
        const isMobile = /Android|iPhone|iPad|iPod|MicroMessenger/i.test(navigator.userAgent);
        if (isMobile) {
          window.location.href = res.payment.pay_url;
        } else {
          const popup = window.open(res.payment.pay_url, "_blank", "noopener,noreferrer");
          if (!popup) {
            toast.info("浏览器拦截了弹窗，请点击下方「打开收银台支付」按钮");
          }
        }
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "创建订单失败");
    } finally {
      setSubmitting(false);
    }
  }

  async function triggerMockPayAndFetch() {
    if (!createdOrder?.payment.pay_url) return;
    try {
      const urlObj = new URL(createdOrder.payment.pay_url);
      const notifyResp = await fetch(urlObj.pathname + urlObj.search);
      if (!notifyResp.ok) {
        throw new Error("模拟支付回调校验失败");
      }
      await checkPaidStatus(false);
      toast.success("模拟支付成功，CDK 已自动发放！");
      loadProduct();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "模拟支付失败");
    }
  }

  async function checkPaidStatus(silent = false) {
    if (!createdOrder) return;
    try {
      const res = await apiRequest<{ orders: { order: ShopOrder; cdks: string[]; proxy_items?: ProxyOrderItem[] }[] }>(
        "/api/v1/shop/orders/query",
        {
          method: "POST",
          body: JSON.stringify({
            order_no: createdOrder.order.order_no,
            access_token: createdOrder.access_token,
          }),
        }
      );
      const first = res.orders?.[0];
      if (first?.order.status === "delivered" && (first.cdks?.length || first.proxy_items?.length)) {
        if (first.cdks?.length) setDeliveredCDKs(first.cdks);
        if (first.proxy_items?.length) setDeliveredProxies(first.proxy_items);
        toast.success(
          first.proxy_items?.length
            ? "已收到付款确认，静态住宅家宽 IP 已自动交付！"
            : "已收到付款确认，CDK 卡密已自动发放！"
        );
        loadProduct();
      } else if (!silent) {
        toast.info("暂未收到付款确认，请完成支付后稍候或再次点击检查");
      }
    } catch (err) {
      if (!silent) {
        toast.error(err instanceof Error ? err.message : "查询状态失败");
      }
    }
  }

  useEffect(() => {
    if (
      !createdOrder ||
      deliveredCDKs.length > 0 ||
      deliveredProxies.length > 0 ||
      createdOrder.payment.mode === "mock"
    ) {
      return;
    }
    const timer = window.setInterval(() => {
      void checkPaidStatus(true);
    }, 3000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createdOrder, deliveredCDKs.length, deliveredProxies.length]);

  const stock = product?.stock ?? 0;
  const outOfStock = stock <= 0 && product?.stock_mode !== "auto_generate";
  const priceNum = Number(product?.price_cny || 0);
  const origNum = Number(product?.original_price_cny || 0);
  const saveAmount = origNum > priceNum ? Math.round(origNum - priceNum) : 0;

  return (
    <ShopShell>
      <TechBackdrop />
      <StorefrontHeader />

      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-6 pb-16">
        {/* Clean Single-Row Breadcrumb */}
        <div className="flex items-center justify-between gap-3 pb-4">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white transition-colors"
          >
            <ArrowLeft className="size-3.5" />
            <span>返回全部商品</span>
          </Link>
          {product && (
            <div className="font-mono text-[11px] uppercase tracking-wider text-zinc-500 hidden sm:flex items-center gap-1.5">
              <span>{product.category}</span>
              <span className="text-zinc-700">/</span>
              <span className="text-zinc-200">{product.plan_badge || product.plan_type}</span>
            </div>
          )}
        </div>

        <div className="space-y-6">
          {loading ? (
            <div className="space-y-6">
              <div className="h-96 rounded-[20px] bg-white/[0.03] border border-white/[0.08] animate-pulse" />
              <div className="h-56 rounded-[20px] bg-white/[0.03] border border-white/[0.08] animate-pulse" />
            </div>
          ) : notFound || !product ? (
            <SpotlightCard innerClassName="py-20 px-6 text-center space-y-4">
              <div className="text-base font-semibold text-white">未找到该商品或商品已下架</div>
              <Button
                asChild
                className="rounded-full px-6 h-9 text-xs bg-white text-[#050608] hover:bg-zinc-200"
              >
                <Link href="/">返回瓜皮发卡商店</Link>
              </Button>
            </SpotlightCard>
          ) : (
            <>
              {/* Focused Two-Column Obsidian Spotlight Stage */}
              <SpotlightCard
                accent={product.accent_color || "emerald"}
                innerClassName="p-6 sm:p-8"
              >
                <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-10 items-start">
                  {/* Left Column: 3D Tilt Card Art + Precision Tiles */}
                  <div className="md:col-span-5 max-w-[420px] w-full mx-auto md:max-w-none space-y-4">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div
                        key={product.id}
                        initial={{ opacity: 0.4, y: 8, scale: 0.98 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0.4, y: -6, scale: 0.98 }}
                        transition={{ duration: 0.24, ease: APPLE_EASE }}
                      >
                        <ProductCardArt
                          serviceCode={product.service_code}
                          planBadge={product.plan_badge}
                          planType={product.plan_type}
                          paymentRegion={product.payment_region}
                          accentColor={product.accent_color}
                          badgeText={product.badge_text}
                          size="lg"
                          className="shadow-[0_24px_60px_-20px_rgba(0,0,0,0.45)]"
                        />
                      </motion.div>
                    </AnimatePresence>

                    <div className="grid grid-cols-3 gap-2.5 text-center">
                      <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-2.5 py-3 space-y-1">
                        <Zap className="size-3.5 mx-auto text-sky-300" />
                        <div className="text-[11px] font-medium text-zinc-100">自动发卡</div>
                        <div className="text-[10px] text-zinc-500">付款即得 CDK</div>
                      </div>
                      <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-2.5 py-3 space-y-1">
                        <CreditCard className="size-3.5 mx-auto text-emerald-300" />
                        <div className="text-[11px] font-medium text-zinc-100">一卡一充</div>
                        <div className="text-[10px] text-zinc-500">直充个人账号</div>
                      </div>
                      <div className="rounded-xl border border-white/[0.07] bg-white/[0.025] px-2.5 py-3 space-y-1">
                        <RefreshCw className="size-3.5 mx-auto text-amber-300" />
                        <div className="text-[11px] font-medium text-zinc-100">失败解锁</div>
                        <div className="text-[10px] text-zinc-500">异常自动释放</div>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Title, Price, and Smooth Checkout Flow */}
                  <div className="md:col-span-7 space-y-5">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-[11px] font-medium text-zinc-400">
                        <span className="inline-flex items-center rounded-full border border-white/[0.1] bg-white/[0.04] px-2.5 py-0.5 text-zinc-200">
                          {product.category || "AI 订阅"}
                        </span>
                        <span className="font-mono text-zinc-500">
                          {product.plan_badge || product.plan_type}
                        </span>
                      </div>
                      <h1 className="text-2xl sm:text-[30px] font-semibold tracking-[-0.03em] leading-tight text-white">
                        {product.title}
                      </h1>
                      <p className="text-[13px] text-zinc-400 leading-relaxed">
                        {product.subtitle || "正规独立虚拟卡直充本人账号，支付成功后即时发放高熵 CDK 卡密。"}
                      </p>
                    </div>

                    {/* In-Place Brand Spec / Tier Switcher (Apple Store Configurator) */}
                    {sameBrandSpecs.length > 1 && !createdOrder && deliveredCDKs.length === 0 && deliveredProxies.length === 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-zinc-300">切换套餐规格</span>
                          <span className="text-[11px] text-zinc-500 font-mono">
                            共 {sameBrandSpecs.length} 档可选
                          </span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {sameBrandSpecs.map((specItem) => {
                            const active = specItem.id === product.id;
                            const specOos =
                              (specItem.stock ?? 0) <= 0 &&
                              specItem.stock_mode !== "auto_generate" &&
                              specItem.fulfillment_type !== "proxy_ip";
                            return (
                              <motion.button
                                key={specItem.id}
                                type="button"
                                whileTap={{ scale: 0.97 }}
                                onClick={() => handleSwitchSpec(specItem)}
                                className={cn(
                                  "shop-tier-chip relative inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs transition-all cursor-pointer",
                                  active
                                    ? "shop-tier-chip-active border-emerald-500/60 bg-emerald-500/12 text-white font-semibold shadow-2xs"
                                    : "border-white/[0.1] bg-white/[0.03] text-zinc-300 hover:border-white/25 hover:text-white",
                                  specOos && !active && "opacity-55"
                                )}
                              >
                                {active && <Check className="size-3.5 text-emerald-500 shrink-0" />}
                                <span className="whitespace-nowrap">{getTierShortLabel(specItem)}</span>
                                {specItem.is_hot && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-rose-500/15 px-1 py-0.5 text-[9px] font-semibold text-rose-500">
                                    <Flame className="size-2.5" />热
                                  </span>
                                )}
                                <span
                                  className={cn(
                                    "font-mono text-[11px] tabular-nums",
                                    active ? "text-emerald-400" : "text-zinc-500"
                                  )}
                                >
                                  ¥{Math.round(Number(specItem.price_cny))}
                                </span>
                              </motion.button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    {/* Clean Retail Price & Availability Strip */}
                    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-baseline gap-2.5 flex-wrap">
                        <RollingPrice
                          value={product.price_cny}
                          className="text-3xl font-semibold text-white"
                        />
                        {product.original_price_cny && origNum > priceNum && (
                          <span className="text-sm text-zinc-500 line-through tabular-nums">
                            ¥{formatMoney(product.original_price_cny)}
                          </span>
                        )}
                        {saveAmount > 0 && (
                          <span className="rounded-full border border-emerald-400/25 bg-emerald-400/[0.1] px-2.5 py-0.5 font-mono text-[10px] font-medium text-emerald-300">
                            立省 ¥{saveAmount}
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-5 text-xs tabular-nums">
                        <div>
                          <div className="text-[10px] text-zinc-500">库存状态</div>
                          <div className="mt-0.5 font-medium text-white flex items-center gap-1.5">
                            <span
                              className={cn(
                                "size-1.5 rounded-full",
                                outOfStock ? "bg-zinc-600" : "bg-emerald-500"
                              )}
                            />
                            {product.stock_mode === "auto_generate"
                              ? "现货充足"
                              : stock > 0
                              ? `剩余 ${stock} 枚`
                              : "暂时缺货"}
                          </div>
                        </div>
                        <div className="h-7 w-px bg-white/[0.08]" />
                        <div>
                          <div className="text-[10px] text-zinc-500">交付方式</div>
                          <div className="mt-0.5 font-medium text-white">付款秒发</div>
                        </div>
                      </div>
                    </div>

                    {/* Animated Checkout / Status Area */}
                    <AnimatePresence mode="wait">
                      {deliveredProxies.length > 0 ? (
                        <motion.div
                          key="delivered-proxy"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.2 }}
                          className="rounded-2xl border border-sky-400/30 bg-sky-400/[0.07] p-5 space-y-4"
                        >
                          <div className="flex items-center gap-2 text-sky-300 font-semibold text-sm">
                            <CheckCircle2 className="size-4 shrink-0" />
                            <span>支付成功，已交付 {deliveredProxies.length} 条静态住宅家宽 IP</span>
                          </div>
                          <div className="space-y-3">
                            {deliveredProxies.map((px) => (
                              <div
                                key={px.id}
                                className="rounded-xl bg-[#070a0e] border border-sky-400/25 p-3.5 space-y-2 text-xs"
                              >
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                  <span className="font-semibold text-white">
                                    {px.isp_location_cn || px.isp_location}
                                  </span>
                                  <span className="font-mono text-[11px] text-zinc-400">
                                    到期：{px.expire_time}
                                  </span>
                                </div>
                                {px.direct_ip && (
                                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-400/25 bg-emerald-400/[0.06] px-3 py-2">
                                    <div className="min-w-0">
                                      <div className="text-[10px] text-emerald-300">推荐中转线路 (HTTP/SOCKS5)</div>
                                      <code className="font-mono text-xs text-emerald-100 break-all select-all">
                                        {px.direct_ip}
                                      </code>
                                    </div>
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      className="h-7 rounded-full px-3 text-[11px] border-white/15 bg-white/[0.04] text-zinc-100 cursor-pointer"
                                      onClick={() => {
                                        navigator.clipboard.writeText(px.direct_ip);
                                        toast.success("已复制中转代理");
                                      }}
                                    >
                                      <Copy className="size-3 mr-1" />
                                      复制中转
                                    </Button>
                                  </div>
                                )}
                                <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-white/[0.08] bg-white/[0.03] px-3 py-2">
                                  <div className="min-w-0">
                                    <div className="text-[10px] text-zinc-400">原始代理地址</div>
                                    <code className="font-mono text-xs text-zinc-200 break-all select-all">
                                      {px.ip}
                                    </code>
                                  </div>
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 rounded-full px-3 text-[11px] border-white/15 bg-white/[0.04] text-zinc-100 cursor-pointer"
                                    onClick={() => {
                                      navigator.clipboard.writeText(px.ip);
                                      toast.success("已复制原始代理");
                                    }}
                                  >
                                    <Copy className="size-3 mr-1" />
                                    复制原始
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </motion.div>
                      ) : deliveredCDKs.length > 0 ? (
                        <motion.div
                          key="delivered"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.2 }}
                          className="rounded-2xl border border-emerald-400/30 bg-emerald-400/[0.07] p-5 space-y-4"
                        >
                          <div className="flex items-center gap-2 text-emerald-300 font-semibold text-sm">
                            <CheckCircle2 className="size-4 shrink-0" />
                            <span>支付成功，已发放 {deliveredCDKs.length} 枚 CDK 卡密</span>
                          </div>
                          <div className="space-y-2">
                            {deliveredCDKs.map((cdk) => (
                              <div
                                key={cdk}
                                className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#070a0e] border border-emerald-400/25 px-3.5 py-2.5"
                              >
                                <code className="font-mono text-xs sm:text-sm font-semibold text-emerald-200 select-all">
                                  {cdk}
                                </code>
                                <div className="flex items-center gap-1.5">
                                  <Button
                                    size="sm"
                                    variant="outline"
                                    className="h-7 rounded-full px-3 text-xs border-white/15 bg-white/[0.04] text-zinc-100 hover:bg-white/[0.1] cursor-pointer shadow-none"
                                    onClick={() => {
                                      navigator.clipboard.writeText(cdk);
                                      toast.success("已复制 CDK");
                                    }}
                                  >
                                    <Copy className="size-3 mr-1" />
                                    复制
                                  </Button>
                                  <Button
                                    size="sm"
                                    className="h-7 rounded-full px-3 text-xs cursor-pointer shadow-none bg-white text-[#050608] hover:bg-zinc-200"
                                    onClick={() => router.push(`/redeem?cdk=${encodeURIComponent(cdk)}`)}
                                  >
                                    立即激活 →
                                  </Button>
                                </div>
                              </div>
                            ))}
                          </div>
                        </motion.div>
                      ) : createdOrder ? (
                        <motion.div
                          key="waiting"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.2 }}
                          className="rounded-2xl border border-amber-400/30 bg-amber-400/[0.06] p-5 space-y-4"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="relative flex size-2">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                                <span className="relative inline-flex rounded-full size-2 bg-amber-400" />
                              </span>
                              <span className="text-sm font-semibold text-white">等待支付确认</span>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                navigator.clipboard.writeText(createdOrder.order.order_no);
                                toast.success("已复制订单号");
                              }}
                              className="inline-flex items-center gap-1 font-mono text-xs text-zinc-400 hover:text-white cursor-pointer"
                            >
                              <span>{createdOrder.order.order_no}</span>
                              <Copy className="size-3" />
                            </button>
                          </div>

                          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-zinc-400">
                            <div>
                              应付总额：
                              <strong className="ml-1.5 text-xl font-semibold text-white font-mono tabular-nums">
                                ¥{formatMoney(createdOrder.order.total_amount)}
                              </strong>
                              {createdOrder.order.coupon_code && (
                                <span className="ml-2 text-[11px] text-emerald-400 font-mono">
                                  已用码 {createdOrder.order.coupon_code} (-¥{createdOrder.order.discount_amount})
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-3">
                              {remainingSecs !== null && (
                                <span className={cn("inline-flex items-center gap-1 font-mono text-[11px]", remainingSecs === 0 ? "text-rose-400" : "text-amber-300")}>
                                  <Clock className="size-3" />
                                  {remainingSecs === 0
                                    ? "订单已超时"
                                    : `剩余 ${String(Math.floor(remainingSecs / 60)).padStart(2, "0")}:${String(remainingSecs % 60).padStart(2, "0")}`}
                                </span>
                              )}
                              {createdOrder.payment.mode !== "mock" && (
                                <span className="font-mono text-[11px] text-zinc-400">每 3 秒自动核账</span>
                              )}
                            </div>
                          </div>

                          {createdOrder.payment.qr_code && (
                            <div className="rounded-xl bg-[#070a0e] p-3.5 border border-white/10 text-xs break-all font-mono text-zinc-300">
                              支付宝当面付二维码链接：{createdOrder.payment.qr_code}
                            </div>
                          )}

                          <div className="flex flex-wrap gap-2.5">
                            {createdOrder.payment.mode === "mock" ? (
                              <Button
                                className="h-9 rounded-full px-5 text-xs font-medium bg-white text-[#050608] hover:bg-zinc-200 gap-1.5 cursor-pointer shadow-none"
                                onClick={triggerMockPayAndFetch}
                              >
                                <CheckCircle2 className="size-3.5" />
                                模拟支付成功并立即发卡
                              </Button>
                            ) : (
                              createdOrder.payment.pay_url && (
                                <Button
                                  asChild
                                  className="h-9 rounded-full px-5 text-xs font-medium bg-white text-[#050608] hover:bg-zinc-200 gap-1.5 shadow-none"
                                >
                                  <a
                                    href={createdOrder.payment.pay_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                  >
                                    打开收银台支付 <ExternalLink className="size-3.5" />
                                  </a>
                                </Button>
                              )
                            )}
                            <Button
                              variant="outline"
                              className="h-9 rounded-full px-5 text-xs border-white/15 bg-white/[0.04] text-zinc-100 hover:bg-white/[0.1] cursor-pointer shadow-none"
                              onClick={() => void checkPaidStatus(false)}
                            >
                              我已完成支付，检查状态
                            </Button>
                            <Button
                              variant="ghost"
                              className="h-9 rounded-full px-4 text-xs text-zinc-400 hover:text-white cursor-pointer"
                              onClick={() => {
                                setCreatedOrder(null);
                                setCheckoutMode(true);
                              }}
                            >
                              更换支付方式 / 重新下单
                            </Button>
                          </div>
                        </motion.div>
                      ) : !checkoutMode ? (
                        <motion.div
                          key="overview"
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -6 }}
                          transition={{ duration: 0.24, ease: APPLE_EASE }}
                          className="space-y-5"
                        >
                          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5 space-y-1">
                              <div className="font-mono text-[10px] text-zinc-500">STEP 01</div>
                              <div className="font-semibold text-zinc-100">免注册下单</div>
                              <div className="text-[11px] text-zinc-400 leading-relaxed">
                                填写邮箱与查单密码完成付款
                              </div>
                            </div>
                            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5 space-y-1">
                              <div className="font-mono text-[10px] text-zinc-500">STEP 02</div>
                              <div className="font-semibold text-zinc-100">即时发卡</div>
                              <div className="text-[11px] text-zinc-400 leading-relaxed">
                                自动核账发卡并同步邮件送达
                              </div>
                            </div>
                            <div className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-3.5 space-y-1">
                              <div className="font-mono text-[10px] text-zinc-500">STEP 03</div>
                              <div className="font-semibold text-zinc-100">自助激活</div>
                              <div className="text-[11px] text-zinc-400 leading-relaxed">
                                前往激活控制台一键完成直充
                              </div>
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-3 pt-1">
                            <SheenButton
                              disabled={outOfStock}
                              onClick={() => setCheckoutMode(true)}
                              className="h-10.5 px-8 text-xs font-semibold bg-white text-[#050608] hover:bg-zinc-200 shadow-[0_12px_28px_-10px_rgba(255,255,255,0.28)]"
                            >
                              {outOfStock ? "暂时缺货" : "立即购买"}
                            </SheenButton>
                            <Button
                              type="button"
                              variant="outline"
                              onClick={() => router.push("/redeem")}
                              className="h-10.5 rounded-full px-5 text-xs font-medium border-white/[0.14] bg-white/[0.03] text-zinc-100 hover:bg-white/[0.08] shadow-none gap-1.5 cursor-pointer"
                            >
                              <span>已有卡密，前往激活</span>
                              <ArrowUpRight className="size-3.5" />
                            </Button>
                            {(resolveBrandKey(product) === "chatgpt" || resolveBrandKey(product) === "grok") && (
                              <Button
                                type="button"
                                variant="ghost"
                                onClick={() => setPromoOpen(true)}
                                className="h-10.5 rounded-full px-4 text-xs font-medium text-emerald-400 hover:text-emerald-300 hover:bg-emerald-500/10 gap-1.5 cursor-pointer"
                              >
                                <Zap className="size-3.5" />
                                <span>免费查半价资格</span>
                              </Button>
                            )}
                          </div>
                        </motion.div>
                      ) : (
                        <motion.form
                          key="form"
                          noValidate
                          autoComplete="off"
                          initial={{ opacity: 0, y: 6 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: -4 }}
                          transition={{ duration: 0.2 }}
                          onSubmit={submitOrder}
                          className="rounded-2xl border border-white/[0.09] bg-white/[0.025] p-5 space-y-4"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <h2 className="text-sm font-semibold text-white">填写订单信息</h2>
                              <p className="text-xs text-zinc-400 mt-0.5">
                                邮箱与查单密码仅用于订单查询与卡密找回
                              </p>
                            </div>
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="h-7 rounded-full px-3 text-xs text-zinc-400 hover:text-white hover:bg-white/[0.08] cursor-pointer"
                              onClick={() => setCheckoutMode(false)}
                            >
                              取消
                            </Button>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div className="space-y-1.5">
                              <Label htmlFor="checkout-email" className="text-xs text-zinc-300">
                                接收邮箱 *
                              </Label>
                              <div className="relative">
                                <Mail className="pointer-events-none size-3.5 text-zinc-500 absolute left-3 top-3" />
                                <Input
                                  id="checkout-email"
                                  name="checkout_buyer_email"
                                  type="text"
                                  inputMode="email"
                                  autoComplete="off"
                                  spellCheck={false}
                                  value={buyerEmail}
                                  onChange={(e) => {
                                    setBuyerEmail(e.target.value);
                                    if (formErrors.buyerEmail) {
                                      setFormErrors((prev) => ({ ...prev, buyerEmail: undefined }));
                                    }
                                  }}
                                  placeholder="name@example.com"
                                  className={cn(
                                    TECH_INPUT_CLASS,
                                    "pl-9",
                                    formErrors.buyerEmail && TECH_INPUT_ERROR_CLASS
                                  )}
                                />
                              </div>
                              <TechFieldError message={formErrors.buyerEmail} />
                            </div>
                            <div className="space-y-1.5">
                              <Label htmlFor="checkout-secret" className="text-xs text-zinc-300">
                                查单密码（至少 4 位）*
                              </Label>
                              <div className="relative">
                                <Lock className="pointer-events-none size-3.5 text-zinc-500 absolute left-3 top-3" />
                                <Input
                                  id="checkout-secret"
                                  name="checkout_query_secret"
                                  type="text"
                                  autoComplete="off"
                                  value={queryPassword}
                                  onChange={(e) => {
                                    setQueryPassword(e.target.value);
                                    if (formErrors.queryPassword) {
                                      setFormErrors((prev) => ({ ...prev, queryPassword: undefined }));
                                    }
                                  }}
                                  placeholder="牢记以便随时找回卡密"
                                  className={cn(
                                    TECH_INPUT_CLASS,
                                    "pl-9",
                                    formErrors.queryPassword && TECH_INPUT_ERROR_CLASS
                                  )}
                                />
                              </div>
                              <TechFieldError message={formErrors.queryPassword} />
                            </div>
                          </div>

                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                            <div className="space-y-1.5">
                              <Label className="text-xs text-zinc-300">购买数量 (1–20)</Label>
                              <div className="flex items-center gap-1.5">
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="icon"
                                  className="size-10 rounded-xl shrink-0 border-white/[0.1] bg-[#07090d] text-zinc-200 hover:bg-white/[0.08] shadow-none cursor-pointer"
                                  onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                                >
                                  <Minus className="size-3.5" />
                                </Button>
                                <Input
                                  type="number"
                                  min={1}
                                  max={20}
                                  value={quantity}
                                  onChange={(e) =>
                                    setQuantity(Math.max(1, Math.min(20, Number(e.target.value) || 1)))
                                  }
                                  className={cn(TECH_INPUT_CLASS, "text-center font-mono tabular-nums")}
                                />
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="icon"
                                  className="size-10 rounded-xl shrink-0 border-white/[0.1] bg-[#07090d] text-zinc-200 hover:bg-white/[0.08] shadow-none cursor-pointer"
                                  onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                                >
                                  <Plus className="size-3.5" />
                                </Button>
                              </div>
                            </div>
                            <div className="space-y-1.5">
                              <Label className="text-xs text-zinc-300">优惠码（选填）</Label>
                              <div className="flex items-center gap-1.5">
                                <div className="relative flex-1">
                                  <Tag className="pointer-events-none size-3.5 text-zinc-500 absolute left-3 top-3" />
                                  <Input
                                    value={couponInput}
                                    onChange={(e) => {
                                      setCouponInput(e.target.value.toUpperCase());
                                      setCouponError("");
                                    }}
                                    placeholder="输入优惠码"
                                    className={cn(TECH_INPUT_CLASS, "pl-9 font-mono uppercase")}
                                  />
                                </div>
                                <Button
                                  type="button"
                                  variant="outline"
                                  disabled={validatingCoupon}
                                  onClick={handleApplyCoupon}
                                  className="h-10 rounded-xl px-3.5 text-xs border-white/[0.12] bg-white/[0.04] text-zinc-100 hover:bg-white/[0.1] cursor-pointer shrink-0"
                                >
                                  {validatingCoupon ? "校验中" : appliedCoupon ? "重新应用" : "使用"}
                                </Button>
                              </div>
                              {appliedCoupon && (
                                <div className="text-[11px] text-emerald-400 flex items-center justify-between">
                                  <span>
                                    ✓ {appliedCoupon.code}
                                    {appliedCoupon.title ? ` (${appliedCoupon.title})` : ""} 立减 ¥{appliedCoupon.discount_amount}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setAppliedCoupon(null);
                                      setCouponInput("");
                                    }}
                                    className="text-zinc-400 hover:text-white underline cursor-pointer"
                                  >
                                    取消
                                  </button>
                                </div>
                              )}
                              {couponError && <TechFieldError message={couponError} />}
                            </div>
                          </div>

                          {/* Visual Payment Channel Cards (Alipay / WeChat / Mock) */}
                          <div className="space-y-1.5">
                            <Label className="text-xs text-zinc-300">选择支付方式</Label>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                              {channels.flatMap((g) =>
                                g.channels.map((ch) => {
                                  const isSelected = selectedProvider === g.provider && selectedChannel === ch;
                                  const isAlipay = ch === "alipay" || g.provider === "alipay_f2f";
                                  const isWxpay = ch === "wxpay";
                                  return (
                                    <button
                                      key={`${g.provider}:${ch}`}
                                      type="button"
                                      onClick={() => {
                                        setSelectedProvider(g.provider);
                                        setSelectedChannel(ch);
                                        if (formErrors.channel) {
                                          setFormErrors((prev) => ({ ...prev, channel: undefined }));
                                        }
                                      }}
                                      className={cn(
                                        "flex items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-left text-xs transition-all cursor-pointer",
                                        isSelected
                                          ? isAlipay
                                            ? "border-sky-400/70 bg-sky-500/12 text-white"
                                            : isWxpay
                                              ? "border-emerald-400/70 bg-emerald-500/12 text-white"
                                              : "border-white/40 bg-white/10 text-white"
                                          : "border-white/[0.1] bg-[#07090d] text-zinc-300 hover:border-white/25"
                                      )}
                                    >
                                      <div className="flex items-center gap-2.5 min-w-0">
                                        <span
                                          className={cn(
                                            "size-6 rounded-lg flex items-center justify-center text-[11px] font-bold shrink-0",
                                            isAlipay
                                              ? "bg-[#1677ff] text-white"
                                              : isWxpay
                                                ? "bg-[#07c160] text-white"
                                                : "bg-zinc-600 text-white"
                                          )}
                                        >
                                          {isAlipay ? "支" : isWxpay ? "微" : "测"}
                                        </span>
                                        <span className="font-medium truncate">
                                          {formatPaymentOption(g.provider, ch, g.display_name)}
                                        </span>
                                      </div>
                                      {isSelected && <CheckCircle2 className="size-4 text-emerald-400 shrink-0" />}
                                    </button>
                                  );
                                })
                              )}
                            </div>
                            <TechFieldError message={formErrors.channel} />
                          </div>

                          {/* Pre-checkout Trust Micro-Badges */}
                          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-400">
                            <span className="inline-flex items-center gap-1">
                              <ShieldCheck className="size-3.5 text-emerald-400" />
                              不改密码 · 独立虚拟卡
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Zap className="size-3.5 text-sky-400" />
                              付款秒发 · 邮件同步备份
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <RefreshCw className="size-3.5 text-amber-400" />
                              激活失败自动退码
                            </span>
                          </div>

                          <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-white/[0.08]">
                            <div className="flex items-baseline gap-2 text-xs text-zinc-400">
                              <span>应付总额</span>
                              <RollingPrice
                                value={
                                  appliedCoupon
                                    ? appliedCoupon.final_amount
                                    : (Number(product.price_cny) * quantity).toFixed(2)
                                }
                                className="text-2xl font-semibold text-white"
                              />
                              {appliedCoupon && (
                                <span className="text-[11px] text-zinc-500 line-through font-mono">
                                  ¥{(Number(product.price_cny) * quantity).toFixed(2)}
                                </span>
                              )}
                            </div>
                            <SheenButton
                              type="submit"
                              disabled={submitting}
                              className="h-10.5 px-7 text-xs font-semibold bg-white text-[#050608] hover:bg-zinc-200 shadow-[0_12px_28px_-10px_rgba(255,255,255,0.28)]"
                            >
                              {submitting ? "正在创建订单..." : "确认下单并支付"}
                            </SheenButton>
                          </div>
                        </motion.form>
                      )}
                    </AnimatePresence>
                  </div>
                </div>
              </SpotlightCard>

              {/* Specifications & Markdown Documentation */}
              <SpotlightCard innerClassName="p-6 sm:p-8">
                <Tabs defaultValue="detail" className="space-y-6">
                  <TabsList className={STORE_TABS_LIST}>
                    <TabsTrigger value="detail" className={STORE_TAB_TRIGGER}>
                      商品详情与兑换说明
                    </TabsTrigger>
                    <TabsTrigger value="notice" className={STORE_TAB_TRIGGER}>
                      购买须知
                    </TabsTrigger>
                    <TabsTrigger value="support" className={STORE_TAB_TRIGGER}>
                      售后质保
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="detail" className="space-y-5">
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] px-5 py-4 text-xs">
                      <div className="space-y-0.5">
                        <div className="font-semibold text-white">专属激活兑换控制台</div>
                        <div className="text-zinc-400">
                          购买卡密后前往激活控制台提交卡密与 Session JSON，系统自动完成订阅充值。
                        </div>
                      </div>
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="rounded-full h-8 px-4 text-xs border-white/[0.14] bg-white/[0.04] text-zinc-100 hover:bg-white/[0.1] shadow-none gap-1.5"
                      >
                        <Link href="/redeem">
                          <span>打开 /redeem</span>
                          <ArrowUpRight className="size-3.5" />
                        </Link>
                      </Button>
                    </div>

                    <div className="prose prose-sm prose-invert max-w-none prose-headings:text-sm prose-headings:font-semibold prose-p:text-xs prose-p:leading-relaxed prose-li:text-xs prose-li:leading-relaxed text-zinc-300">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {product.detail_markdown || "购买后自动发放卡密，前往兑换控制台一键激活。"}
                      </ReactMarkdown>
                    </div>
                  </TabsContent>

                  <TabsContent value="notice">
                    <div className="prose prose-sm prose-invert max-w-none prose-headings:text-sm prose-p:text-xs prose-p:leading-relaxed prose-li:text-xs text-zinc-300">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {product.notice_markdown || "数字卡密商品，请确认目标账号状态正常后购买。"}
                      </ReactMarkdown>
                    </div>
                  </TabsContent>

                  <TabsContent value="support">
                    <div className="rounded-xl border border-white/[0.08] bg-white/[0.03] p-5 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-white">
                        <ShieldCheck className="size-4 text-emerald-400" />
                        <span>质保声明与售后说明</span>
                      </div>
                      <div className="prose prose-sm prose-invert max-w-none prose-p:text-xs prose-p:leading-relaxed prose-li:text-xs text-zinc-400">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {product.support_markdown || "若充值失败，系统自动释放卡密支持重新提交。"}
                        </ReactMarkdown>
                      </div>
                    </div>
                  </TabsContent>
                </Tabs>
              </SpotlightCard>

              {/* Other Tiers Quick Switcher */}
              {otherProducts.length > 0 && (
                <section className="space-y-3">
                  <div className="flex items-center justify-between">
                    <h2 className="font-mono text-[11px] uppercase tracking-[0.12em] text-zinc-500">
                      OTHER TIERS // 其他可选档位
                    </h2>
                    <Link
                      href="/"
                      className="text-xs text-zinc-400 hover:text-white transition-colors"
                    >
                      查看全部 →
                    </Link>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    {otherProducts.map((item) => (
                      <Link key={item.id} href={`/products/${encodeURIComponent(item.slug)}`}>
                        <SpotlightCard
                          accent={item.accent_color || "neutral"}
                          className="hover:-translate-y-0.5 transition-transform"
                          innerClassName="px-4 py-3.5"
                        >
                          <div className="flex items-center justify-between gap-3">
                            <div className="min-w-0">
                              <div className="text-xs font-semibold text-white truncate">
                                {item.title}
                              </div>
                              <div className="font-mono text-[10px] text-zinc-500 mt-0.5 truncate uppercase">
                                {item.plan_badge || item.plan_type}
                                {item.payment_region ? ` · ${item.payment_region}` : ""}
                              </div>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <span className="text-sm font-semibold tabular-nums text-white">
                                ¥{formatMoney(item.price_cny)}
                              </span>
                              <ArrowUpRight className="size-3.5 text-zinc-500 group-hover:text-white transition-colors" />
                            </div>
                          </div>
                        </SpotlightCard>
                      </Link>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </main>

      <PromoEligibilityModal
        open={promoOpen}
        onClose={() => setPromoOpen(false)}
        defaultProduct={product && resolveBrandKey(product) === "grok" ? "grok" : "gpt"}
      />
      <StorefrontFooter />
    </ShopShell>
  );
}

export default function ProductDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="dark min-h-screen flex items-center justify-center bg-[#050608] text-xs text-zinc-400">
          加载商品详情...
        </div>
      }
    >
      <ProductDetailInner />
    </Suspense>
  );
}
