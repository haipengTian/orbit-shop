"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  ArrowUpRight,
  CheckCircle2,
  Copy,
  Eye,
  EyeOff,
  Hash,
  KeyRound,
  Lock,
  Mail,
  Search,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest, ProxyOrderItem, ShopOrder } from "@/lib/api";
import {
  StorefrontFooter,
  StorefrontHeader,
} from "@/components/shop/storefront-header";
import {
  SpotlightCard,
  TechBackdrop,
  TechFieldError,
  TECH_INPUT_CLASS,
  TECH_INPUT_ERROR_CLASS,
  isValidEmail,
} from "@/components/shop/tech-primitives";
import { ShopShell } from "@/components/shop/shop-theme";
import { SheenButton, APPLE_EASE } from "@/components/shop/motion-primitives";
import { motion } from "motion/react";
import { StatusBadge, formatMoney } from "@/components/admin/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface OrderResult {
  order: ShopOrder;
  cdks: string[];
  proxy_items?: ProxyOrderItem[];
}

function OrdersLookupContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [orderNo, setOrderNo] = useState(searchParams.get("order_no") || "");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [queryPassword, setQueryPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [fieldErrors, setFieldErrors] = useState<{
    orderNo?: string;
    buyerEmail?: string;
    queryPassword?: string;
    form?: string;
  }>({});
  const [results, setResults] = useState<OrderResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [autoPolling, setAutoPolling] = useState(false);
  const [recentOrders, setRecentOrders] = useState<{ orderNo: string; email: string; title: string }[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem("guapi_recent_orders");
      if (raw) {
        const parsed = JSON.parse(raw) as { orderNo: string; email: string; title: string }[];
        if (Array.isArray(parsed)) setRecentOrders(parsed.slice(0, 5));
      }
      const savedEmail = window.localStorage.getItem("guapi_last_email");
      if (savedEmail && !buyerEmail) {
        setBuyerEmail(savedEmail);
      }
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const qOrder = searchParams.get("order_no");
  const qToken = searchParams.get("token");

  useEffect(() => {
    if (!qOrder || !qToken) return;
    let cancelled = false;
    let attempts = 0;
    let timer: number | undefined;

    const pollOnce = async (isFirst: boolean) => {
      if (isFirst) {
        setLoading(true);
        setSearched(true);
      }
      try {
        const res = await apiRequest<{ orders: OrderResult[] }>("/api/v1/shop/orders/query", {
          method: "POST",
          body: JSON.stringify({ order_no: qOrder, access_token: qToken }),
        });
        if (cancelled) return;
        const orders = res.orders || [];
        setResults(orders);
        const first = orders[0];
        const delivered =
          first?.order.status === "delivered" &&
          ((first.cdks?.length || 0) > 0 || (first.proxy_items?.length || 0) > 0);
        const stillPending = first && first.order.status === "pending_payment";
        if (delivered) {
          setAutoPolling(false);
          if (!isFirst) {
            toast.success(
              first.proxy_items?.length
                ? "付款已确认，静态住宅家宽 IP 已自动交付！"
                : "付款已确认，CDK 卡密已自动发放！"
            );
          }
          return;
        }
        if (stillPending && attempts < 48) {
          attempts += 1;
          setAutoPolling(true);
          timer = window.setTimeout(() => void pollOnce(false), 2500);
        } else {
          setAutoPolling(false);
        }
      } catch (err) {
        if (!cancelled && isFirst) {
          toast.error(err instanceof Error ? err.message : "查询订单失败");
        }
        setAutoPolling(false);
      } finally {
        if (!cancelled && isFirst) {
          setLoading(false);
        }
      }
    };

    void pollOnce(true);
    return () => {
      cancelled = true;
      if (timer) window.clearTimeout(timer);
    };
  }, [qOrder, qToken]);

  async function handleQuery(e: React.FormEvent) {
    e.preventDefault();
    const trimmedOrder = orderNo.trim();
    const trimmedEmail = buyerEmail.trim();
    const trimmedPwd = queryPassword.trim();
    const nextErrors: typeof fieldErrors = {};

    if (!trimmedOrder && !trimmedEmail) {
      nextErrors.orderNo = "请至少填写「订单号」或「下单邮箱」其中一项";
    } else if (trimmedEmail && !isValidEmail(trimmedEmail)) {
      nextErrors.buyerEmail = "请输入完整的邮箱地址（例如 name@example.com）";
    }
    if (!trimmedPwd) {
      nextErrors.queryPassword = "请输入下单时设置的查单密码";
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setLoading(true);
    setSearched(true);
    try {
      const res = await apiRequest<{ orders: OrderResult[] }>("/api/v1/shop/orders/query", {
        method: "POST",
        body: JSON.stringify({
          order_no: trimmedOrder,
          buyer_email: trimmedEmail,
          query_password: trimmedPwd,
        }),
      });
      setResults(res.orders || []);
      toast.success(`查询到 ${res.orders?.length || 0} 笔订单`);
    } catch (err) {
      setResults([]);
      const msg = err instanceof Error ? err.message : "未查到匹配订单，请核对凭证后重试";
      setFieldErrors({ form: msg });
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  }

  return (
    <ShopShell>
      <TechBackdrop />
      <StorefrontHeader />

      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-12 pb-16">
        {/* Clean Apple / Swiss Page Header */}
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: APPLE_EASE }}
          className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between pb-7 border-b border-white/[0.08]"
        >
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-[32px] font-semibold tracking-[-0.03em] text-white">
              订单与卡密查询
            </h1>
            <p className="text-[13px] text-zinc-400 leading-relaxed">
              凭订单号或下单邮箱搭配查单密码，随时自助提取已购卡密与静态住宅线路。
            </p>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-white/[0.03] px-3.5 py-1.5 text-[11px] text-zinc-400 shrink-0">
            <ShieldCheck className="size-3.5 text-emerald-500" />
            <span className="text-zinc-200 font-medium">免注册查单</span>
            <span className="text-zinc-700">·</span>
            <span>长期保留提取记录</span>
          </div>
        </motion.section>

        {/* Balanced 12-Column Grid */}
        <section className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Lookup Card */}
          <SpotlightCard accent="blue" className="lg:col-span-5" innerClassName="p-6">
            <div className="space-y-5">
            <div className="space-y-1">
              <h2 className="text-[15px] font-semibold tracking-tight text-white">
                输入查单凭证
              </h2>
              <p className="text-xs text-zinc-400">
                订单号与下单邮箱填写任意一项即可验证身份
              </p>
            </div>

            <form noValidate autoComplete="off" onSubmit={handleQuery} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="lookup-order-no" className="text-xs text-zinc-300">
                  订单号（与邮箱二选一）
                </Label>
                <div className="relative">
                  <Hash className="pointer-events-none size-3.5 text-zinc-500 absolute left-3 top-3" />
                  <Input
                    id="lookup-order-no"
                    name="lookup_order_no"
                    autoComplete="off"
                    value={orderNo}
                    onChange={(e) => {
                      setOrderNo(e.target.value);
                      if (fieldErrors.orderNo || fieldErrors.form) {
                        setFieldErrors((prev) => ({ ...prev, orderNo: undefined, form: undefined }));
                      }
                    }}
                    placeholder="ORD-2026..."
                    className={cn(
                      TECH_INPUT_CLASS,
                      "pl-9 font-mono",
                      fieldErrors.orderNo && TECH_INPUT_ERROR_CLASS
                    )}
                  />
                </div>
                <TechFieldError message={fieldErrors.orderNo} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lookup-buyer-email" className="text-xs text-zinc-300">
                  下单邮箱
                </Label>
                <div className="relative">
                  <Mail className="pointer-events-none size-3.5 text-zinc-500 absolute left-3 top-3" />
                  <Input
                    id="lookup-buyer-email"
                    name="lookup_buyer_email"
                    type="text"
                    inputMode="email"
                    autoComplete="off"
                    spellCheck={false}
                    value={buyerEmail}
                    onChange={(e) => {
                      setBuyerEmail(e.target.value);
                      if (fieldErrors.buyerEmail || fieldErrors.orderNo || fieldErrors.form) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          buyerEmail: undefined,
                          orderNo: undefined,
                          form: undefined,
                        }));
                      }
                    }}
                    placeholder="name@example.com"
                    className={cn(
                      TECH_INPUT_CLASS,
                      "pl-9",
                      fieldErrors.buyerEmail && TECH_INPUT_ERROR_CLASS
                    )}
                  />
                </div>
                <TechFieldError message={fieldErrors.buyerEmail} />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="lookup-query-secret" className="text-xs text-zinc-300">
                  查单密码 *
                </Label>
                <div className="relative">
                  <Lock className="pointer-events-none size-3.5 text-zinc-500 absolute left-3 top-3" />
                  <Input
                    id="lookup-query-secret"
                    name="lookup_query_secret"
                    type={showPassword ? "text" : "password"}
                    autoComplete="new-password"
                    value={queryPassword}
                    onChange={(e) => {
                      setQueryPassword(e.target.value);
                      if (fieldErrors.queryPassword || fieldErrors.form) {
                        setFieldErrors((prev) => ({
                          ...prev,
                          queryPassword: undefined,
                          form: undefined,
                        }));
                      }
                    }}
                    placeholder="下单时设置的验证密码"
                    className={cn(
                      TECH_INPUT_CLASS,
                      "pl-9 pr-9",
                      fieldErrors.queryPassword && TECH_INPUT_ERROR_CLASS
                    )}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? "隐藏查单密码" : "显示查单密码"}
                    className="absolute right-2.5 top-2.5 p-1 text-zinc-500 hover:text-zinc-200 transition-colors cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                  </button>
                </div>
                <TechFieldError message={fieldErrors.queryPassword} />
              </div>

              <TechFieldError message={fieldErrors.form} />

              <SheenButton
                type="submit"
                disabled={loading}
                className="w-full h-10.5 text-xs font-semibold bg-white text-[#050608] hover:bg-zinc-200 shadow-[0_12px_28px_-10px_rgba(255,255,255,0.22)]"
              >
                <Search className="size-3.5" />
                <span>{loading ? "正在查询..." : "查询订单与卡密"}</span>
              </SheenButton>
            </form>

            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-3 text-[11px] text-zinc-400 leading-relaxed space-y-2">
              {recentOrders.length > 0 && (
                <div className="space-y-1.5 pb-2 border-b border-white/[0.06]">
                  <div className="text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                    本机最近下单记录（点击快捷填入）
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {recentOrders.map((ro) => (
                      <button
                        key={ro.orderNo}
                        type="button"
                        onClick={() => {
                          setOrderNo(ro.orderNo);
                          setBuyerEmail(ro.email);
                          toast.info(`已填入订单 ${ro.orderNo}，请输入查单密码后查询`);
                        }}
                        className="rounded-full border border-white/10 bg-white/[0.04] hover:bg-white/[0.1] px-2.5 py-1 font-mono text-[10px] text-zinc-200 transition-colors cursor-pointer"
                        title={ro.title}
                      >
                        {ro.orderNo.slice(-10)} · {ro.title.slice(0, 10)}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              <div>忘记查单密码？请联系站点管理员提供订单号或付款凭证核对后人工提取。</div>
            </div>
            </div>
          </SpotlightCard>

          {/* Right: Results or Clean Self-Service Guide */}
          <div className="lg:col-span-7 space-y-4">
            {results.length > 0 ? (
              results.map((item) => (
                <SpotlightCard
                  key={item.order.order_no}
                  accent="emerald"
                  innerClassName="p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-white/[0.08]">
                    <div className="space-y-0.5">
                      <div className="font-mono text-sm font-semibold text-white">
                        {item.order.order_no}
                      </div>
                      <div className="text-xs text-zinc-400">
                        {item.order.product_title} × {item.order.quantity} · 实付{" "}
                        <strong className="font-mono text-white tabular-nums">
                          ¥{formatMoney(item.order.total_amount)}
                        </strong>
                        {item.order.coupon_code && (
                          <span className="ml-2 text-[11px] text-emerald-400 font-mono">
                            优惠码 {item.order.coupon_code} (-¥{item.order.discount_amount})
                          </span>
                        )}
                      </div>
                    </div>
                    <StatusBadge status={item.order.status} />
                  </div>

                  {item.proxy_items && item.proxy_items.length > 0 ? (
                    <div className="space-y-2.5">
                      {item.proxy_items.map((px) => (
                        <div
                          key={px.id}
                          className="rounded-xl border border-sky-400/25 bg-sky-400/[0.06] p-4 space-y-3"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2">
                              <CheckCircle2 className="size-4 text-sky-400 shrink-0" />
                              <span className="font-semibold text-white">
                                {px.isp_location_cn || px.isp_location}
                              </span>
                              <span className="rounded-full border border-sky-400/30 bg-sky-400/10 px-2 py-0.5 font-mono text-[10px] text-sky-200">
                                HTTP / HTTPS / SOCKS5
                              </span>
                            </div>
                            <span className="font-mono text-[11px] text-zinc-400">
                              到期：{px.expire_time}
                            </span>
                          </div>

                          <div className="space-y-2 text-xs">
                            {px.direct_ip && (
                              <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-400/25 bg-emerald-400/[0.07] px-3 py-2">
                                <div className="min-w-0">
                                  <div className="text-[10px] text-emerald-300 font-medium">
                                    推荐中转线路（实时最新）
                                  </div>
                                  <code className="font-mono text-xs text-emerald-100 break-all select-all">
                                    {px.direct_ip}
                                  </code>
                                </div>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  className="h-7 rounded-full px-3 text-[11px] border-white/15 bg-white/[0.04] text-zinc-100 hover:bg-white/[0.1] cursor-pointer shrink-0"
                                  onClick={() => {
                                    navigator.clipboard.writeText(px.direct_ip);
                                    toast.success("已复制中转代理地址");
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
                                className="h-7 rounded-full px-3 text-[11px] border-white/15 bg-white/[0.04] text-zinc-100 hover:bg-white/[0.1] cursor-pointer shrink-0"
                                onClick={() => {
                                  navigator.clipboard.writeText(px.ip);
                                  toast.success("已复制原始代理地址");
                                }}
                              >
                                <Copy className="size-3 mr-1" />
                                复制原始
                              </Button>
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : item.cdks && item.cdks.length > 0 ? (
                    <div className="space-y-2">
                      {item.cdks.map((cdk) => (
                        <div
                          key={cdk}
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-400/25 bg-emerald-400/[0.07] px-4 py-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <CheckCircle2 className="size-4 text-emerald-400 shrink-0" />
                            <code className="font-mono text-xs sm:text-sm font-semibold text-emerald-100 select-all truncate">
                              {cdk}
                            </code>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 rounded-full px-3 text-xs border-white/15 bg-white/[0.04] text-zinc-100 hover:bg-white/[0.1] shadow-none cursor-pointer"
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
                              className="h-8 rounded-full px-3.5 text-xs bg-white text-[#050608] hover:bg-zinc-200 shadow-none gap-1 cursor-pointer"
                              onClick={() => router.push(`/redeem?cdk=${encodeURIComponent(cdk)}`)}
                            >
                              <span>前往激活</span>
                              <ArrowUpRight className="size-3.5" />
                            </Button>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-zinc-400 py-1">
                      {autoPolling && item.order.status === "pending_payment" ? (
                        <>
                          <span className="relative flex size-2 shrink-0">
                            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75" />
                            <span className="relative inline-flex rounded-full size-2 bg-amber-400" />
                          </span>
                          <span className="text-amber-300">
                            正在等待支付回调确认（每 2.5 秒自动刷新），到账后自动弹出 CDK 卡密…
                          </span>
                        </>
                      ) : item.order.status === "pending_payment" ? (
                        <div className="w-full flex flex-wrap items-center justify-between gap-3">
                          <span className="text-amber-300">
                            订单待支付（有效期至 {new Date(item.order.expires_at).toLocaleTimeString("zh-CN")}）
                          </span>
                          {item.order.pay_url && new Date(item.order.expires_at).getTime() > Date.now() && (
                            <Button
                              asChild
                              size="sm"
                              className="h-8 rounded-full px-4 text-xs bg-white text-[#050608] hover:bg-zinc-200 cursor-pointer"
                            >
                              <a href={item.order.pay_url} target="_blank" rel="noopener noreferrer">
                                继续支付
                                <ArrowUpRight className="size-3.5 ml-1" />
                              </a>
                            </Button>
                          )}
                        </div>
                      ) : (
                        <>
                          <KeyRound className="size-3.5" />
                          <span>该订单尚未完成支付，暂未发放卡密。</span>
                        </>
                      )}
                    </div>
                  )}
                </SpotlightCard>
              ))
            ) : searched && !loading ? (
              <SpotlightCard innerClassName="py-16 px-6 text-center space-y-2">
                <div className="text-sm font-medium text-white">未查询到匹配订单</div>
                <p className="text-xs text-zinc-400">
                  请核对订单号、下单邮箱及查单密码后重新查询。
                </p>
              </SpotlightCard>
            ) : (
              <SpotlightCard accent="neutral" innerClassName="p-6">
                <div className="space-y-5">
                <div className="space-y-1">
                  <h2 className="text-[15px] font-semibold tracking-tight text-white">
                    卡密找回与激活说明
                  </h2>
                  <p className="text-xs text-zinc-400">
                    所有已支付订单均长期保留查询记录，提取卡密后可一键跳转激活。
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4 space-y-1.5">
                    <div className="font-mono text-[10px] text-sky-300">01 // VERIFY</div>
                    <div className="font-medium text-zinc-100">验证下单凭证</div>
                    <p className="text-[11px] text-zinc-400 leading-relaxed">
                      输入邮箱或订单号，并填写下单时设置的查单密码。
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4 space-y-1.5">
                    <div className="font-mono text-[10px] text-emerald-300">02 // EXTRACT</div>
                    <div className="font-medium text-zinc-100">复制专属 CDK</div>
                    <p className="text-[11px] text-zinc-400 leading-relaxed">
                      系统即时返回已发放的高熵卡密，支持多枚订单批量查看。
                    </p>
                  </div>
                  <div className="rounded-xl border border-white/[0.07] bg-white/[0.02] p-4 space-y-1.5">
                    <div className="font-mono text-[10px] text-amber-300">03 // ACTIVATE</div>
                    <div className="font-medium text-zinc-100">控制台一键充值</div>
                    <p className="text-[11px] text-zinc-400 leading-relaxed">
                      点击「前往激活」自动带入卡密，提交 Session 即可订阅。
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.08] bg-white/[0.03] px-5 py-4 text-xs">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-white">手里已经有 CDK 卡密？</div>
                    <div className="text-zinc-400">
                      无需重复查单，直接进入激活控制台完成自助订阅。
                    </div>
                  </div>
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="rounded-full h-8 px-4 text-xs border-white/[0.14] bg-white/[0.04] text-zinc-100 hover:bg-white/[0.1] shadow-none gap-1.5"
                  >
                    <Link href="/redeem">
                      <span>前往激活</span>
                      <ArrowUpRight className="size-3.5" />
                    </Link>
                  </Button>
                </div>
                </div>
              </SpotlightCard>
            )}
          </div>
        </section>
      </main>

      <StorefrontFooter />
    </ShopShell>
  );
}

export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="dark min-h-screen flex items-center justify-center bg-[#050608] text-xs text-zinc-400">
          加载中...
        </div>
      }
    >
      <OrdersLookupContent />
    </Suspense>
  );
}
