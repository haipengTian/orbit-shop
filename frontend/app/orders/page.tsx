"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  ArrowUpRight,
  CheckCircle2,
  Copy,
  KeyRound,
  Search,
  ShieldCheck,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest, ShopOrder } from "@/lib/api";
import {
  StorefrontFooter,
  StorefrontHeader,
} from "@/components/shop/storefront-header";
import { SpotlightCard, TechBackdrop } from "@/components/shop/tech-primitives";
import { StatusBadge, formatMoney } from "@/components/admin/ui-kit";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

interface OrderResult {
  order: ShopOrder;
  cdks: string[];
}

function OrdersLookupContent() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const [orderNo, setOrderNo] = useState(searchParams.get("order_no") || "");
  const [buyerEmail, setBuyerEmail] = useState("");
  const [queryPassword, setQueryPassword] = useState("");
  const [results, setResults] = useState<OrderResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [autoPolling, setAutoPolling] = useState(false);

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
        const delivered = first?.order.status === "delivered" && (first.cdks?.length || 0) > 0;
        const stillPending = first && first.order.status === "pending_payment";
        if (delivered) {
          setAutoPolling(false);
          if (!isFirst) {
            toast.success("付款已确认，CDK 卡密已自动发放！");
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
    if (!orderNo.trim() && !buyerEmail.trim()) {
      toast.error("请输入订单号或下单邮箱");
      return;
    }
    if (!queryPassword.trim()) {
      toast.error("请输入下单时填写的查单密码");
      return;
    }
    setLoading(true);
    setSearched(true);
    try {
      const res = await apiRequest<{ orders: OrderResult[] }>("/api/v1/shop/orders/query", {
        method: "POST",
        body: JSON.stringify({
          order_no: orderNo.trim(),
          buyer_email: buyerEmail.trim(),
          query_password: queryPassword.trim(),
        }),
      });
      setResults(res.orders || []);
      toast.success(`查询到 ${res.orders?.length || 0} 笔订单`);
    } catch (err) {
      setResults([]);
      toast.error(err instanceof Error ? err.message : "未查到匹配订单");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="dark relative min-h-screen flex flex-col bg-[#050608] text-zinc-100 selection:bg-sky-400/25">
      <TechBackdrop />
      <StorefrontHeader />

      <main className="relative z-10 flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-10 pb-16">
        {/* Precision Telemetry Page Header */}
        <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between pb-6 border-b border-white/[0.08]">
          <div className="space-y-1.5">
            <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-sky-300/90">
              ORDER LOOKUP {"//"} SELF-SERVICE VAULT
            </div>
            <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight bg-gradient-to-b from-white via-white to-zinc-400 bg-clip-text text-transparent">
              订单与卡密查询
            </h1>
            <p className="text-[13px] text-zinc-400 leading-relaxed">
              凭订单号或下单邮箱搭配查单密码，随时自助提取已购高熵 CDK 卡密。
            </p>
          </div>

          <div className="inline-flex items-center gap-2 rounded-full border border-white/[0.1] bg-white/[0.03] px-3 py-1.5 text-[11px] text-zinc-400 shrink-0">
            <ShieldCheck className="size-3.5 text-emerald-400" />
            <span className="text-zinc-200 font-medium">免注册查单</span>
            <span className="text-zinc-700">·</span>
            <span>长期保留提取记录</span>
          </div>
        </section>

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

            <form onSubmit={handleQuery} className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs text-zinc-300">订单号（与邮箱二选一）</Label>
                <Input
                  value={orderNo}
                  onChange={(e) => setOrderNo(e.target.value)}
                  placeholder="ORD-2026..."
                  className="h-9 font-mono text-xs bg-[#07090d] border-white/[0.1] text-white placeholder:text-zinc-500 focus-visible:border-white/30 shadow-none"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs text-zinc-300">下单邮箱</Label>
                <Input
                  type="email"
                  value={buyerEmail}
                  onChange={(e) => setBuyerEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="h-9 text-xs bg-[#07090d] border-white/[0.1] text-white placeholder:text-zinc-500 focus-visible:border-white/30 shadow-none"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs text-zinc-300">查单密码 *</Label>
                <Input
                  type="password"
                  value={queryPassword}
                  onChange={(e) => setQueryPassword(e.target.value)}
                  placeholder="下单时设置的验证密码"
                  className="h-9 text-xs bg-[#07090d] border-white/[0.1] text-white placeholder:text-zinc-500 focus-visible:border-white/30 shadow-none"
                />
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="w-full h-10 rounded-full text-xs font-semibold bg-white text-[#050608] hover:bg-zinc-200 shadow-[0_0_24px_rgba(255,255,255,0.18)] gap-1.5 cursor-pointer active:scale-[0.98] transition-all"
              >
                <Search className="size-3.5" />
                <span>{loading ? "正在查询..." : "查询订单与卡密"}</span>
              </Button>
            </form>

            <div className="rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-3 text-[11px] text-zinc-400 leading-relaxed">
              忘记查单密码？请联系站点管理员提供订单号或付款凭证核对后人工提取。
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
                      </div>
                    </div>
                    <StatusBadge status={item.order.status} />
                  </div>

                  {item.cdks && item.cdks.length > 0 ? (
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
    </div>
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
