"use client";

import { useEffect, useState, useCallback, Suspense } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Minus,
  Plus,
  Receipt,
  RefreshCw,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest, Product, ShopOrder } from "@/lib/api";
import {
  StorefrontFooter,
  StorefrontGuaranteeStrip,
  StorefrontHeader,
} from "@/components/shop/storefront-header";
import { ProductCardArt } from "@/components/shop/product-card-art";
import { formatMoney } from "@/components/admin/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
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
  "w-full justify-start rounded-none border-b border-black/[0.06] dark:border-white/[0.08] bg-transparent p-0 h-auto gap-7";
const STORE_TAB_TRIGGER =
  "relative flex-none rounded-none border-0 border-b-2 border-transparent bg-transparent px-0 pb-3 pt-1 text-xs font-medium text-muted-foreground shadow-none transition-colors hover:text-foreground data-[state=active]:border-b-foreground data-[state=active]:text-foreground data-[state=active]:bg-transparent data-[state=active]:shadow-none cursor-pointer";

function ProductDetailInner() {
  const params = useParams<{ slug: string }>();
  const searchParams = useSearchParams();
  const router = useRouter();
  const slug = params?.slug || "";

  const [product, setProduct] = useState<Product | null>(null);
  const [channels, setChannels] = useState<PaymentChannelGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  const [checkoutMode, setCheckoutMode] = useState(searchParams.get("buy") === "1");
  const [quantity, setQuantity] = useState(1);
  const [buyerEmail, setBuyerEmail] = useState("");
  const [queryPassword, setQueryPassword] = useState("");
  const [selectedProvider, setSelectedProvider] = useState("");
  const [selectedChannel, setSelectedChannel] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [createdOrder, setCreatedOrder] = useState<CreatedOrderResp | null>(null);
  const [deliveredCDKs, setDeliveredCDKs] = useState<string[]>([]);

  const loadProduct = useCallback(async () => {
    if (!slug) return;
    setLoading(true);
    setNotFound(false);
    try {
      const [prod, payRes] = await Promise.all([
        apiRequest<Product>(`/api/v1/shop/products/${encodeURIComponent(slug)}`),
        apiRequest<{ list: PaymentChannelGroup[] }>("/api/v1/shop/payment-channels"),
      ]);
      setProduct(prod);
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

  useEffect(() => {
    loadProduct();
  }, [loadProduct]);

  async function submitOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!product) return;
    if (!selectedProvider) {
      toast.error("当前暂无已启用的支付渠道，请联系管理员在后台开启");
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiRequest<CreatedOrderResp>("/api/v1/shop/orders", {
        method: "POST",
        body: JSON.stringify({
          product_id: product.id,
          quantity,
          buyer_email: buyerEmail.trim(),
          query_password: queryPassword.trim(),
          payment_provider: selectedProvider,
          payment_channel: selectedChannel,
        }),
      });
      setCreatedOrder(res);
      toast.success(`订单 ${res.order.order_no} 创建成功`);
      if (res.payment.mode === "redirect" && res.payment.pay_url) {
        window.open(res.payment.pay_url, "_blank", "noopener,noreferrer");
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
      await checkPaidStatus();
      toast.success("模拟支付成功，CDK 已自动发放！");
      loadProduct();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "模拟支付失败");
    }
  }

  async function checkPaidStatus(silent = false) {
    if (!createdOrder) return;
    try {
      const res = await apiRequest<{ orders: { order: ShopOrder; cdks: string[] }[] }>(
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
      if (first?.order.status === "delivered" && first.cdks?.length) {
        setDeliveredCDKs(first.cdks);
        toast.success("已收到付款确认，CDK 卡密已自动发放！");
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
    if (!createdOrder || deliveredCDKs.length > 0 || createdOrder.payment.mode === "mock") {
      return;
    }
    const timer = window.setInterval(() => {
      void checkPaidStatus(true);
    }, 3000);
    return () => window.clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [createdOrder, deliveredCDKs.length]);

  const stock = product?.stock ?? 0;
  const outOfStock = stock <= 0 && product?.stock_mode !== "auto_generate";

  return (
    <div className="min-h-screen flex flex-col bg-[#f5f5f7] dark:bg-[#09090b] text-foreground">
      <StorefrontHeader />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-11 pb-16">
        {/* Consistent Editorial Sub-Header matching Homepage */}
        <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between pb-6 border-b border-black/[0.06] dark:border-white/[0.08]">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <Link
                href="/"
                className="inline-flex items-center gap-1 hover:text-foreground transition-colors"
              >
                <ArrowLeft className="size-3.5" />
                <span>返回商店</span>
              </Link>
              {product && (
                <>
                  <span className="text-black/20 dark:text-white/20">/</span>
                  <span>{product.category}</span>
                  <span className="text-black/20 dark:text-white/20">/</span>
                  <span className="text-foreground font-medium">{product.plan_badge || product.plan_type}</span>
                </>
              )}
            </div>
            <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-foreground">
              {loading ? "加载商品..." : product ? product.title : "商品不存在"}
            </h1>
            {product && (
              <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
                {product.subtitle || "正规虚拟卡渠道自助发卡，支付成功后自动发放高熵 CDK 卡密。"}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <Button
              asChild
              className="h-9 rounded-full px-4 text-xs font-medium bg-[#111113] text-white hover:bg-[#27272a] dark:bg-white dark:text-[#111113] dark:hover:bg-zinc-200 shadow-none gap-1.5"
            >
              <Link href="/redeem">
                <span>CDK 激活控制台</span>
                <ArrowUpRight className="size-3.5" />
              </Link>
            </Button>
            <Button
              asChild
              variant="outline"
              className="h-9 rounded-full px-4 text-xs font-medium bg-white dark:bg-white/[0.04] border-black/[0.1] dark:border-white/[0.12] hover:bg-black/[0.03] dark:hover:bg-white/[0.08] shadow-none gap-1.5"
            >
              <Link href="/orders">
                <Receipt className="size-3.5" />
                <span>订单查询</span>
              </Link>
            </Button>
          </div>
        </section>

        <div className="mt-6 space-y-6">
          {loading ? (
            <div className="space-y-6">
              <div className="h-80 rounded-[20px] bg-white dark:bg-[#131316] border border-black/[0.06] dark:border-white/[0.08] animate-pulse" />
              <div className="h-56 rounded-[20px] bg-white dark:bg-[#131316] border border-black/[0.06] dark:border-white/[0.08] animate-pulse" />
            </div>
          ) : notFound || !product ? (
            <div className="rounded-[20px] bg-white dark:bg-[#131316] border border-black/[0.06] dark:border-white/[0.08] py-20 px-6 text-center space-y-4">
              <div className="text-base font-semibold text-foreground">未找到该商品或商品已下架</div>
              <Button
                asChild
                className="rounded-full px-6 h-9 text-xs bg-[#111113] text-white hover:bg-[#27272a] dark:bg-white dark:text-[#111113]"
              >
                <Link href="/">返回瓜皮发卡商店</Link>
              </Button>
            </div>
          ) : (
            <>
              {/* Hero Product & Checkout Stage */}
              <section className="rounded-[20px] bg-white dark:bg-[#131316] border border-black/[0.06] dark:border-white/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-7">
                <div className="grid grid-cols-1 md:grid-cols-12 gap-7 lg:gap-9 items-start">
                  {/* Left Column: Physical Card Art + Quiet Specs */}
                  <div className="md:col-span-5 max-w-[420px] w-full mx-auto md:max-w-none space-y-4">
                    <ProductCardArt
                      serviceCode={product.service_code}
                      planBadge={product.plan_badge}
                      planType={product.plan_type}
                      paymentRegion={product.payment_region}
                      accentColor={product.accent_color}
                      badgeText={product.badge_text}
                      size="lg"
                      className="shadow-[0_18px_38px_-22px_rgba(0,0,0,0.3)]"
                    />

                    <div className="grid grid-cols-3 gap-2.5 text-center">
                      <div className="rounded-xl bg-[#f5f5f7] dark:bg-white/[0.04] px-2.5 py-3 space-y-1">
                        <Zap className="size-3.5 mx-auto text-foreground/75" />
                        <div className="text-[11px] font-medium text-foreground">自动发卡</div>
                        <div className="text-[10px] text-muted-foreground">付款即得 CDK</div>
                      </div>
                      <div className="rounded-xl bg-[#f5f5f7] dark:bg-white/[0.04] px-2.5 py-3 space-y-1">
                        <CreditCard className="size-3.5 mx-auto text-foreground/75" />
                        <div className="text-[11px] font-medium text-foreground">一卡一充</div>
                        <div className="text-[10px] text-muted-foreground">直充个人账号</div>
                      </div>
                      <div className="rounded-xl bg-[#f5f5f7] dark:bg-white/[0.04] px-2.5 py-3 space-y-1">
                        <RefreshCw className="size-3.5 mx-auto text-foreground/75" />
                        <div className="text-[11px] font-medium text-foreground">失败解锁</div>
                        <div className="text-[10px] text-muted-foreground">异常自动释放</div>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Price Strip + Action / Checkout Flow */}
                  <div className="md:col-span-7 space-y-5">
                    {/* Crisp Price & Stock Strip */}
                    <div className="rounded-2xl bg-[#f5f5f7] dark:bg-white/[0.04] px-5 py-4 flex flex-wrap items-center justify-between gap-4">
                      <div className="flex items-baseline gap-2.5">
                        <span className="text-3xl font-semibold tracking-tight tabular-nums text-foreground">
                          ¥{formatMoney(product.price_cny)}
                        </span>
                        {product.original_price_cny && (
                          <span className="text-sm text-muted-foreground line-through tabular-nums">
                            ¥{formatMoney(product.original_price_cny)}
                          </span>
                        )}
                        <span className="text-xs text-muted-foreground">/ 枚</span>
                      </div>

                      <div className="flex items-center gap-5 text-xs tabular-nums">
                        <div>
                          <div className="text-[11px] text-muted-foreground">可用库存</div>
                          <div className="mt-0.5 font-medium text-foreground flex items-center gap-1.5">
                            <span
                              className={cn(
                                "size-1.5 rounded-full",
                                outOfStock ? "bg-zinc-400" : "bg-emerald-500"
                              )}
                            />
                            {product.stock_mode === "auto_generate"
                              ? "充足"
                              : stock > 0
                              ? `${stock} 枚`
                              : "缺货"}
                          </div>
                        </div>
                        <div className="h-7 w-px bg-black/[0.08] dark:bg-white/[0.1]" />
                        <div>
                          <div className="text-[11px] text-muted-foreground">累计已售</div>
                          <div className="mt-0.5 font-medium text-foreground">{product.sold_count} 笔</div>
                        </div>
                      </div>
                    </div>

                    {/* Dynamic Checkout / Status Area */}
                    {deliveredCDKs.length > 0 ? (
                      <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-5 space-y-4">
                        <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-semibold text-sm">
                          <CheckCircle2 className="size-4 shrink-0" />
                          <span>支付成功，已发放 {deliveredCDKs.length} 枚 CDK 卡密</span>
                        </div>
                        <div className="space-y-2">
                          {deliveredCDKs.map((cdk) => (
                            <div
                              key={cdk}
                              className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white dark:bg-[#131316] border border-emerald-500/25 px-3.5 py-2.5"
                            >
                              <code className="font-mono text-xs sm:text-sm font-semibold text-foreground select-all">
                                {cdk}
                              </code>
                              <div className="flex items-center gap-1.5">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 rounded-full px-3 text-xs cursor-pointer shadow-none"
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
                                  className="h-7 rounded-full px-3 text-xs cursor-pointer shadow-none bg-[#111113] text-white hover:bg-[#27272a] dark:bg-white dark:text-[#111113]"
                                  onClick={() => router.push(`/redeem?cdk=${encodeURIComponent(cdk)}`)}
                                >
                                  立即激活 →
                                </Button>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>
                    ) : createdOrder ? (
                      <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.06] p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-sm font-semibold text-foreground">等待支付确认</span>
                          <code className="font-mono text-xs text-muted-foreground">
                            {createdOrder.order.order_no}
                          </code>
                        </div>
                        <div className="text-xs text-muted-foreground">
                          应付总额：
                          <strong className="ml-1.5 text-xl font-semibold text-foreground font-mono tabular-nums">
                            ¥{formatMoney(createdOrder.order.total_amount)}
                          </strong>
                        </div>
                        {createdOrder.payment.qr_code && (
                          <div className="rounded-xl bg-white dark:bg-[#131316] p-3.5 border border-black/[0.08] dark:border-white/[0.1] text-xs break-all font-mono">
                            支付宝当面付二维码链接：{createdOrder.payment.qr_code}
                          </div>
                        )}
                        <div className="flex flex-wrap gap-2.5">
                          {createdOrder.payment.mode === "mock" ? (
                            <Button
                              className="h-9 rounded-full px-5 text-xs font-medium bg-[#111113] text-white hover:bg-[#27272a] dark:bg-white dark:text-[#111113] gap-1.5 cursor-pointer shadow-none"
                              onClick={triggerMockPayAndFetch}
                            >
                              <CheckCircle2 className="size-3.5" />
                              模拟支付成功并立即发卡
                            </Button>
                          ) : (
                            createdOrder.payment.pay_url && (
                              <Button
                                asChild
                                className="h-9 rounded-full px-5 text-xs font-medium bg-[#111113] text-white hover:bg-[#27272a] dark:bg-white dark:text-[#111113] gap-1.5 shadow-none"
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
                            className="h-9 rounded-full px-5 text-xs cursor-pointer shadow-none"
                            onClick={() => void checkPaidStatus(false)}
                          >
                            我已完成支付，获取 CDK
                          </Button>
                        </div>
                      </div>
                    ) : !checkoutMode ? (
                      <div className="space-y-5">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                          <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] p-3.5 space-y-1">
                            <div className="font-mono text-[11px] text-muted-foreground">01</div>
                            <div className="font-medium text-foreground">免注册下单</div>
                            <div className="text-[11px] text-muted-foreground leading-relaxed">
                              填写邮箱与查单密码完成付款
                            </div>
                          </div>
                          <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] p-3.5 space-y-1">
                            <div className="font-mono text-[11px] text-muted-foreground">02</div>
                            <div className="font-medium text-foreground">即时发卡</div>
                            <div className="text-[11px] text-muted-foreground leading-relaxed">
                              系统自动校验回执发放高熵 CDK
                            </div>
                          </div>
                          <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] p-3.5 space-y-1">
                            <div className="font-mono text-[11px] text-muted-foreground">03</div>
                            <div className="font-medium text-foreground">自助激活</div>
                            <div className="text-[11px] text-muted-foreground leading-relaxed">
                              前往激活控制台提交 Session 充值
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-3 pt-1">
                          <Button
                            type="button"
                            disabled={outOfStock}
                            onClick={() => setCheckoutMode(true)}
                            className="h-10 rounded-full px-7 text-xs font-medium bg-[#111113] text-white hover:bg-[#27272a] dark:bg-white dark:text-[#111113] dark:hover:bg-zinc-200 shadow-none cursor-pointer"
                          >
                            {outOfStock ? "暂时缺货" : "立即购买"}
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            onClick={() => router.push("/redeem")}
                            className="h-10 rounded-full px-5 text-xs font-medium border-black/[0.1] dark:border-white/[0.12] shadow-none gap-1.5 cursor-pointer"
                          >
                            <span>已有卡密，前往激活</span>
                            <ArrowUpRight className="size-3.5" />
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <form
                        onSubmit={submitOrder}
                        className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] p-5 space-y-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <h2 className="text-sm font-semibold text-foreground">填写订单信息</h2>
                            <p className="text-xs text-muted-foreground mt-0.5">
                              邮箱与查单密码仅用于订单查询与卡密找回
                            </p>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            className="h-7 rounded-full px-3 text-xs text-muted-foreground"
                            onClick={() => setCheckoutMode(false)}
                          >
                            取消
                          </Button>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div className="space-y-1.5">
                            <Label className="text-xs">接收邮箱 *</Label>
                            <Input
                              type="email"
                              required
                              value={buyerEmail}
                              onChange={(e) => setBuyerEmail(e.target.value)}
                              placeholder="name@example.com"
                              className="h-9 text-xs shadow-none"
                            />
                          </div>
                          <div className="space-y-1.5">
                            <Label className="text-xs">查单密码（至少 4 位）*</Label>
                            <Input
                              required
                              minLength={4}
                              value={queryPassword}
                              onChange={(e) => setQueryPassword(e.target.value)}
                              placeholder="牢记以便随时找回卡密"
                              className="h-9 text-xs shadow-none"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                          <div className="space-y-1.5">
                            <Label className="text-xs">购买数量 (1–20)</Label>
                            <div className="flex items-center gap-1.5">
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="size-9 shrink-0 shadow-none cursor-pointer"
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
                                className="h-9 text-center font-mono text-xs shadow-none tabular-nums"
                              />
                              <Button
                                type="button"
                                variant="outline"
                                size="icon"
                                className="size-9 shrink-0 shadow-none cursor-pointer"
                                onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                              >
                                <Plus className="size-3.5" />
                              </Button>
                            </div>
                          </div>
                          <div className="space-y-1.5">
                            <Label className="text-xs">支付方式</Label>
                            <Select
                              value={
                                selectedProvider && selectedChannel
                                  ? `${selectedProvider}:${selectedChannel}`
                                  : undefined
                              }
                              onValueChange={(v) => {
                                const [p, ch] = v.split(":");
                                setSelectedProvider(p);
                                setSelectedChannel(ch);
                              }}
                            >
                              <SelectTrigger className="w-full h-9 text-xs shadow-none">
                                <SelectValue placeholder="选择支付方式" />
                              </SelectTrigger>
                              <SelectContent>
                                {channels.flatMap((g) =>
                                  g.channels.map((ch) => (
                                    <SelectItem key={`${g.provider}:${ch}`} value={`${g.provider}:${ch}`}>
                                      {g.display_name}（{ch === "alipay" ? "支付宝" : ch === "wxpay" ? "微信" : "测试"}）
                                    </SelectItem>
                                  ))
                                )}
                              </SelectContent>
                            </Select>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-black/[0.06] dark:border-white/[0.08]">
                          <div className="text-xs text-muted-foreground">
                            应付总额
                            <span className="ml-2 text-2xl font-semibold text-foreground font-mono tabular-nums">
                              ¥{(Number(product.price_cny) * quantity).toFixed(2)}
                            </span>
                          </div>
                          <Button
                            type="submit"
                            disabled={submitting}
                            className="h-10 rounded-full px-7 text-xs font-medium bg-[#111113] text-white hover:bg-[#27272a] dark:bg-white dark:text-[#111113] dark:hover:bg-zinc-200 shadow-none cursor-pointer"
                          >
                            {submitting ? "正在创建订单..." : "确认下单并支付"}
                          </Button>
                        </div>
                      </form>
                    )}
                  </div>
                </div>
              </section>

              {/* Specifications & Markdown Documentation (Monochrome Apple Tabs) */}
              <section className="rounded-[20px] bg-white dark:bg-[#131316] border border-black/[0.06] dark:border-white/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-7">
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
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#f5f5f7] dark:bg-white/[0.04] px-5 py-4 text-xs">
                      <div className="space-y-0.5">
                        <div className="font-semibold text-foreground">专属激活兑换控制台</div>
                        <div className="text-muted-foreground">
                          购买卡密后前往激活控制台提交卡密与 Session JSON，系统自动完成订阅充值。
                        </div>
                      </div>
                      <Button
                        asChild
                        size="sm"
                        variant="outline"
                        className="rounded-full h-8 px-4 text-xs bg-white dark:bg-transparent shadow-none gap-1.5"
                      >
                        <Link href="/redeem">
                          <span>打开 /redeem</span>
                          <ArrowUpRight className="size-3.5" />
                        </Link>
                      </Button>
                    </div>

                    <div className="prose prose-sm dark:prose-invert max-w-none prose-headings:text-sm prose-headings:font-semibold prose-p:text-xs prose-p:leading-relaxed prose-li:text-xs prose-li:leading-relaxed text-foreground/90">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {product.detail_markdown || "购买后自动发放卡密，前往兑换控制台一键激活。"}
                      </ReactMarkdown>
                    </div>
                  </TabsContent>

                  <TabsContent value="notice">
                    <div className="prose prose-sm dark:prose-invert max-w-none prose-headings:text-sm prose-p:text-xs prose-p:leading-relaxed prose-li:text-xs text-foreground/90">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>
                        {product.notice_markdown || "数字卡密商品，请确认目标账号状态正常后购买。"}
                      </ReactMarkdown>
                    </div>
                  </TabsContent>

                  <TabsContent value="support">
                    <div className="rounded-2xl border border-black/[0.06] dark:border-white/[0.08] bg-[#f5f5f7] dark:bg-white/[0.04] p-5 space-y-2">
                      <div className="flex items-center gap-2 text-xs font-semibold text-foreground">
                        <ShieldCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
                        <span>质保声明与售后说明</span>
                      </div>
                      <div className="prose prose-sm dark:prose-invert max-w-none prose-p:text-xs prose-p:leading-relaxed prose-li:text-xs text-muted-foreground">
                        <ReactMarkdown remarkPlugins={[remarkGfm]}>
                          {product.support_markdown || "若充值失败，系统自动释放卡密支持重新提交。"}
                        </ReactMarkdown>
                      </div>
                    </div>
                  </TabsContent>
                </Tabs>
              </section>
            </>
          )}
        </div>

        <StorefrontGuaranteeStrip />
      </main>

      <StorefrontFooter />
    </div>
  );
}

export default function ProductDetailPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f5f5f7] dark:bg-[#09090b] text-xs text-muted-foreground">
          加载商品详情...
        </div>
      }
    >
      <ProductDetailInner />
    </Suspense>
  );
}
