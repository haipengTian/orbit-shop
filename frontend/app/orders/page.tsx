"use client";

import { useEffect, useState, Suspense } from "react";
import Link from "next/link";
import { useSearchParams, useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Copy,
  KeyRound,
  Search,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest, ShopOrder } from "@/lib/api";
import {
  StorefrontFooter,
  StorefrontGuaranteeStrip,
  StorefrontHeader,
} from "@/components/shop/storefront-header";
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

  useEffect(() => {
    const qOrder = searchParams.get("order_no");
    const qToken = searchParams.get("token");
    if (qOrder && qToken) {
      setLoading(true);
      setSearched(true);
      apiRequest<{ orders: OrderResult[] }>("/api/v1/shop/orders/query", {
        method: "POST",
        body: JSON.stringify({ order_no: qOrder, access_token: qToken }),
      })
        .then((res) => setResults(res.orders || []))
        .catch((err) => toast.error(err instanceof Error ? err.message : "查询订单失败"))
        .finally(() => setLoading(false));
    }
  }, [searchParams]);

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
    <div className="min-h-screen flex flex-col bg-[#f5f5f7] dark:bg-[#09090b] text-foreground">
      <StorefrontHeader />

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 pt-8 sm:pt-11 pb-16">
        {/* Consistent Editorial Header matching Homepage */}
        <section className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between pb-7 border-b border-black/[0.06] dark:border-white/[0.08]">
          <div className="space-y-1.5">
            <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight text-foreground">
              订单与卡密查询
            </h1>
            <p className="text-sm text-muted-foreground max-w-2xl leading-relaxed">
              凭订单号或下单邮箱搭配查单密码，随时自助提取已购高熵 CDK 卡密。
            </p>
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
              <Link href="/">
                <ArrowLeft className="size-3.5" />
                <span>返回商店</span>
              </Link>
            </Button>
          </div>
        </section>

        {/* Balanced 12-Column Grid matching Product Detail & Storefront Weight */}
        <section className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Lookup Card */}
          <div className="lg:col-span-5 rounded-[20px] bg-white dark:bg-[#131316] border border-black/[0.06] dark:border-white/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-6 space-y-5">
            <div className="space-y-1">
              <h2 className="text-[15px] font-semibold tracking-tight text-foreground">
                输入查单凭证
              </h2>
              <p className="text-xs text-muted-foreground">
                订单号与下单邮箱填写任意一项即可验证身份
              </p>
            </div>

            <form onSubmit={handleQuery} className="space-y-4">
              <div className="space-y-1.5">
                <Label className="text-xs">订单号（与邮箱二选一）</Label>
                <Input
                  value={orderNo}
                  onChange={(e) => setOrderNo(e.target.value)}
                  placeholder="ORD-2026..."
                  className="h-9 font-mono text-xs shadow-none"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">下单邮箱</Label>
                <Input
                  type="email"
                  value={buyerEmail}
                  onChange={(e) => setBuyerEmail(e.target.value)}
                  placeholder="name@example.com"
                  className="h-9 text-xs shadow-none"
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs">查单密码 *</Label>
                <Input
                  type="password"
                  value={queryPassword}
                  onChange={(e) => setQueryPassword(e.target.value)}
                  placeholder="下单时设置的验证密码"
                  className="h-9 text-xs shadow-none"
                />
              </div>

              <Button
                type="submit"
                disabled={loading}
                className="w-full h-10 rounded-full text-xs font-medium bg-[#111113] text-white hover:bg-[#27272a] dark:bg-white dark:text-[#111113] dark:hover:bg-zinc-200 shadow-none gap-1.5 cursor-pointer"
              >
                <Search className="size-3.5" />
                <span>{loading ? "正在查询..." : "查询订单与卡密"}</span>
              </Button>
            </form>

            <div className="rounded-xl bg-[#f5f5f7] dark:bg-white/[0.04] px-3.5 py-3 text-[11px] text-muted-foreground leading-relaxed">
              忘记查单密码？请联系站点管理员提供订单号或付款凭证核对后人工提取。
            </div>
          </div>

          {/* Right: Results or Clean Self-Service Guide */}
          <div className="lg:col-span-7 space-y-4">
            {results.length > 0 ? (
              results.map((item) => (
                <section
                  key={item.order.order_no}
                  className="rounded-[20px] bg-white dark:bg-[#131316] border border-black/[0.06] dark:border-white/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-5 sm:p-6 space-y-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b border-black/[0.05] dark:border-white/[0.07]">
                    <div className="space-y-0.5">
                      <div className="font-mono text-sm font-semibold text-foreground">
                        {item.order.order_no}
                      </div>
                      <div className="text-xs text-muted-foreground">
                        {item.order.product_title} × {item.order.quantity} · 实付{" "}
                        <strong className="font-mono text-foreground tabular-nums">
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
                          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-500/20 bg-emerald-500/[0.06] px-4 py-3"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <CheckCircle2 className="size-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                            <code className="font-mono text-xs sm:text-sm font-semibold text-foreground select-all truncate">
                              {cdk}
                            </code>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <Button
                              size="sm"
                              variant="outline"
                              className="h-8 rounded-full px-3 text-xs bg-white dark:bg-transparent shadow-none cursor-pointer"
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
                              className="h-8 rounded-full px-3.5 text-xs bg-[#111113] text-white hover:bg-[#27272a] dark:bg-white dark:text-[#111113] shadow-none gap-1 cursor-pointer"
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
                    <div className="flex items-center gap-2 text-xs text-muted-foreground py-1">
                      <KeyRound className="size-3.5" />
                      <span>该订单尚未完成支付，暂未发放卡密。</span>
                    </div>
                  )}
                </section>
              ))
            ) : searched && !loading ? (
              <div className="rounded-[20px] bg-white dark:bg-[#131316] border border-black/[0.06] dark:border-white/[0.08] py-16 px-6 text-center space-y-2">
                <div className="text-sm font-medium text-foreground">未查询到匹配订单</div>
                <p className="text-xs text-muted-foreground">
                  请核对订单号、下单邮箱及查单密码后重新查询。
                </p>
              </div>
            ) : (
              <div className="rounded-[20px] bg-white dark:bg-[#131316] border border-black/[0.06] dark:border-white/[0.08] shadow-[0_1px_2px_rgba(0,0,0,0.03)] p-6 space-y-5">
                <div className="space-y-1">
                  <h2 className="text-[15px] font-semibold tracking-tight text-foreground">
                    卡密找回与激活说明
                  </h2>
                  <p className="text-xs text-muted-foreground">
                    所有已支付订单均长期保留查询记录，提取卡密后可一键跳转激活。
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] p-4 space-y-1.5">
                    <div className="font-mono text-[11px] text-muted-foreground">01</div>
                    <div className="font-medium text-foreground">验证下单凭证</div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      输入邮箱或订单号，并填写下单时设置的查单密码。
                    </p>
                  </div>
                  <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] p-4 space-y-1.5">
                    <div className="font-mono text-[11px] text-muted-foreground">02</div>
                    <div className="font-medium text-foreground">复制专属 CDK</div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      系统即时返回已发放的高熵卡密，支持多枚订单批量查看。
                    </p>
                  </div>
                  <div className="rounded-xl border border-black/[0.06] dark:border-white/[0.08] p-4 space-y-1.5">
                    <div className="font-mono text-[11px] text-muted-foreground">03</div>
                    <div className="font-medium text-foreground">控制台一键充值</div>
                    <p className="text-[11px] text-muted-foreground leading-relaxed">
                      点击「前往激活」自动带入卡密，提交 Session 即可订阅。
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#f5f5f7] dark:bg-white/[0.04] px-5 py-4 text-xs">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-foreground">手里已经有 CDK 卡密？</div>
                    <div className="text-muted-foreground">
                      无需重复查单，直接进入激活控制台完成自助订阅。
                    </div>
                  </div>
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="rounded-full h-8 px-4 text-xs bg-white dark:bg-transparent shadow-none gap-1.5"
                  >
                    <Link href="/redeem">
                      <span>前往激活</span>
                      <ArrowUpRight className="size-3.5" />
                    </Link>
                  </Button>
                </div>
              </div>
            )}
          </div>
        </section>

        <StorefrontGuaranteeStrip />
      </main>

      <StorefrontFooter />
    </div>
  );
}

export default function OrdersPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen flex items-center justify-center bg-[#f5f5f7] dark:bg-[#09090b] text-xs text-muted-foreground">
          加载中...
        </div>
      }
    >
      <OrdersLookupContent />
    </Suspense>
  );
}
