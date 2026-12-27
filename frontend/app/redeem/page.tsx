"use client";

import { useEffect, useState, useRef, useMemo, Suspense } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "motion/react";
import {
  Zap,
  Search,
  ExternalLink,
  BookOpen,
  ShieldCheck,
  HelpCircle,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  ChevronDown,
  Store,
  KeyRound,
  Info,
  XCircle,
  Check,
} from "lucide-react";
import { toast } from "sonner";
import { apiRequest, RedeemStatusResponse, CaptchaChallenge } from "@/lib/api";

interface RedeemPlan {
  product_id: number;
  title: string;
  plan_badge: string;
  upstream_provider?: string;
  service_code: string;
  plan_type: string;
  payment_region: string;
  payment_currency?: string;
  seat_configuration: string;
}

function getCredentialMeta(serviceCode?: string) {
  switch ((serviceCode || "chatgpt").toLowerCase()) {
    case "claude":
      return {
        label: "Claude Session Key (sk-ant-...)",
        placeholder: "请粘贴 Claude 登录 Cookie 中的 sessionKey（以 sk-ant-... 开头）",
        isGPT: false,
      };
    case "grok":
      return {
        label: "Grok SSO Cookie",
        placeholder: "请粘贴 grok.com 的 sso Cookie 值（eyJ... 或整段 Cookie）",
        isGPT: false,
      };
    case "x":
      return {
        label: "X (Twitter) auth_token",
        placeholder: "请粘贴 x.com Cookie 中的 auth_token 值",
        isGPT: false,
      };
    case "devin":
      return {
        label: "Devin 登录凭据",
        placeholder: "请粘贴 邮箱----密码 或 auth1_... 登录令牌",
        isGPT: false,
      };
    case "gemini":
      return {
        label: "Google 登录凭据（Cookie JSON 或 邮箱----密码）",
        placeholder: "请粘贴 Google 登录 Cookie JSON，或 邮箱----密码 / 邮箱----密码----TOTP密钥",
        isGPT: false,
      };
    case "nous":
      return {
        label: "Hermes (Nous) 登录凭据",
        placeholder: "请粘贴含 nas-session 的 Cookie 串，或 邮箱----收信链接",
        isGPT: false,
      };
    case "opencode":
      return {
        label: "opencode.ai 会话 Cookie (__Host-console_session)",
        placeholder: "请粘贴 __Host-console_session=st_... 或直接粘贴 st_... 令牌",
        isGPT: false,
      };
    default:
      return {
        label: "Session 载荷 / JSON",
        placeholder: "请粘贴完整的 ChatGPT Session JSON，需包含有效的 accessToken...",
        isGPT: true,
      };
  }
}

function loadStripeScript(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined") return reject(new Error("非浏览器环境"));
    if ((window as unknown as { Stripe?: unknown }).Stripe) return resolve();
    const existing = document.querySelector<HTMLScriptElement>('script[src="https://js.stripe.com/v3/"]');
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () => reject(new Error("加载 Stripe.js 失败")));
      return;
    }
    const script = document.createElement("script");
    script.src = "https://js.stripe.com/v3/";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("加载 Stripe.js 失败"));
    document.head.appendChild(script);
  });
}

const i18n = {
  zh: {
    brand: "GPT 激活控制台",
    connected: "服务可连接",
    disconnected: "服务待接入",
    sectionTag: "ACTIVATION",
    startTitle: "开始充值",
    selectPlan: "选择充值产品",
    selectPlanSub: "请选择卡密对应的产品档位。",
    cdkLabel: "授权卡密 / CDK",
    cdkRequired: "必填项",
    cdkPlaceholder: "请输入购买获得或管理员发放的完整卡密",
    sessionLabel: "Session 载荷 / JSON",
    getSession: "前往获取 Session",
    sessionPlaceholder: "请粘贴完整的 ChatGPT Session JSON，需包含有效的 accessToken...",
    sessionEmptyHint: "填写 Session 后将自动在本地显示目标账号（不会写入存储）",
    submitBtn: "开始充值",
    submittingBtn: "正在提交订阅...",
    queryBtn: "查询状态",
    footerHint: "提交后请耐心等待：订单处理中请勿重复提交，网络中断时系统会自动核对订单。",
    guideTitle: "操作指南",
    guideSub: "按以下三个步骤提交充值任务。",
    privacyTitle: "隐私说明",
    faqTitle: "常见问题",
    shopLink: "购买卡密",
  },
  en: {
    brand: "GPT Activation Console",
    connected: "Service Online",
    disconnected: "Pending Setup",
    sectionTag: "ACTIVATION",
    startTitle: "Start Recharge",
    selectPlan: "Select Plan",
    selectPlanSub: "Choose the plan matching your CDK.",
    cdkLabel: "License Key / CDK",
    cdkRequired: "Required",
    cdkPlaceholder: "Enter your full CDK license code",
    sessionLabel: "Session Payload / JSON",
    getSession: "Get Session",
    sessionPlaceholder: "Paste complete ChatGPT Session JSON containing accessToken...",
    sessionEmptyHint: "Target account email will be previewed locally (never persisted)",
    submitBtn: "Start Recharge",
    submittingBtn: "Submitting...",
    queryBtn: "Check Status",
    footerHint: "Do not resubmit while processing. Network interruptions are reconciled automatically.",
    guideTitle: "Quick Guide",
    guideSub: "Complete activation in 3 simple steps.",
    privacyTitle: "Privacy Policy",
    faqTitle: "FAQ",
    shopLink: "Buy CDK",
  },
};

function RedeemConsoleInner() {
  const searchParams = useSearchParams();
  const [lang, setLang] = useState<"zh" | "en">("zh");
  const t = i18n[lang];

  const [connected, setConnected] = useState(false);
  const [plans, setPlans] = useState<RedeemPlan[]>([]);
  const [selectedProductId, setSelectedProductId] = useState<number>(0);
  const [cdkCode, setCdkCode] = useState(searchParams.get("cdk") || "");
  const [sessionText, setSessionText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [solvingNativeCaptcha, setSolvingNativeCaptcha] = useState(false);

  // Active order & ephemeral captcha state (NEVER persisted to localStorage!)
  const [statusData, setStatusData] = useState<RedeemStatusResponse | null>(null);
  const [polling, setPolling] = useState(false);
  const seenCaptchaIdsRef = useRef<Set<string>>(new Set());

  // Lookup modal state
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupInput, setLookupInput] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);

  // Accordion states
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);

  useEffect(() => {
    apiRequest<{ connected: boolean; plans: RedeemPlan[] }>("/api/v1/redeem/meta")
      .then((res) => {
        setConnected(res.connected);
        setPlans(res.plans || []);
        if (res.plans?.length) {
          setSelectedProductId(res.plans[0].product_id);
        }
      })
      .catch(() => setConnected(false));
  }, []);

  const selectedPlan = useMemo(
    () => plans.find((p) => p.product_id === selectedProductId) || plans[0],
    [plans, selectedProductId]
  );

  const credMeta = useMemo(
    () => getCredentialMeta(selectedPlan?.service_code),
    [selectedPlan?.service_code]
  );

  // Local in-memory credential preview (never sent anywhere or stored)
  const parsedSession = useMemo(() => {
    const raw = sessionText.trim();
    if (!raw) return { valid: false, email: "", hint: "" };
    if (!credMeta.isGPT) {
      if (raw.includes("----")) {
        const maybeEmail = raw.split("----")[0]?.trim() || "";
        return {
          valid: true,
          email: maybeEmail.includes("@") ? maybeEmail : `${(selectedPlan?.service_code || "").toUpperCase()} 凭据已就绪`,
          hint: "",
        };
      }
      return {
        valid: true,
        email: `${(selectedPlan?.service_code || "AI").toUpperCase()} 凭据已就绪`,
        hint: "",
      };
    }
    try {
      const obj = JSON.parse(raw) as { user?: { email?: string }; accessToken?: string };
      if (!obj || typeof obj !== "object" || !obj.accessToken) {
        return { valid: false, email: "", hint: "JSON 缺少 accessToken 字段，请全选复制完整页面内容" };
      }
      return {
        valid: true,
        email: obj.user?.email || "已识别有效 accessToken",
        hint: "",
      };
    } catch {
      return { valid: false, email: "", hint: "JSON 格式有误，请检查是否完整复制" };
    }
  }, [sessionText, selectedPlan, credMeta.isGPT]);

  // Serial polling loop for active redemption orders
  useEffect(() => {
    const order = statusData?.order;
    if (!order) return;
    if (order.status === "succeeded" || order.status === "failed") {
      setPolling(false);
      return;
    }

    setPolling(true);
    const delayMs = Math.max(3, statusData?.retry_in_seconds || 4) * 1000;
    const timer = window.setTimeout(async () => {
      try {
        const next = await apiRequest<RedeemStatusResponse>(
          `/api/v1/redeem/orders/${encodeURIComponent(order.client_order_no)}`
        );
        setStatusData(next);

        if (next.order.stage === "awaiting_captcha" && next.captcha?.status === "pending" && next.captcha.id) {
          const key = `${next.order.client_order_no}:${next.captcha.id}`;
          if (!seenCaptchaIdsRef.current.has(key)) {
            seenCaptchaIdsRef.current.add(key);
            toast.warning("需要进行人机验证，请点击页面上的「完成人机验证」按钮！", { duration: 8000 });
          }
        }
        if (next.order.status === "succeeded") {
          toast.success("订阅充值已成功完成！");
        } else if (next.order.status === "failed") {
          toast.error(next.order.error_message || "订阅未能成功，卡密状态已更新");
        }
      } catch {
        // Keep polling gracefully on transient errors
      }
    }, delayMs);

    return () => window.clearTimeout(timer);
  }, [statusData]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!cdkCode.trim()) {
      toast.error("请输入授权卡密 / CDK");
      return;
    }
    if (!sessionText.trim()) {
      toast.error("请粘贴完整的 Session JSON");
      return;
    }

    let payloadSession: unknown;
    if (!credMeta.isGPT) {
      try {
        payloadSession = JSON.parse(sessionText.trim());
      } catch {
        payloadSession = sessionText.trim();
      }
    } else {
      try {
        payloadSession = JSON.parse(sessionText.trim());
      } catch {
        toast.error("ChatGPT Session 必须是合法的 JSON 对象");
        return;
      }
    }

    setSubmitting(true);
    seenCaptchaIdsRef.current.clear();
    try {
      const res = await apiRequest<RedeemStatusResponse>("/api/v1/redeem/submit", {
        method: "POST",
        body: JSON.stringify({
          product_id: selectedPlan?.product_id || 0,
          cdk_code: cdkCode.trim(),
          session_json: payloadSession,
        }),
      });
      setStatusData(res);
      setSessionText("");
      if (res.order.status === "failed") {
        toast.error(res.order.error_message || "提交被拒绝");
      } else {
        toast.success(`充值任务已受理（单号 ${res.order.client_order_no}），正在实时追踪状态...`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "提交失败");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleLookup(e: React.FormEvent) {
    e.preventDefault();
    const q = lookupInput.trim();
    if (!q) {
      toast.error("请输入订单号或卡密");
      return;
    }
    setLookupLoading(true);
    try {
      const body = q.toUpperCase().startsWith("SUB-")
        ? { order_no: q }
        : { cdk_code: q };
      const res = await apiRequest<RedeemStatusResponse>("/api/v1/redeem/lookup", {
        method: "POST",
        body: JSON.stringify(body),
      });
      setStatusData(res);
      setLookupOpen(false);
      toast.success("已加载最新订单状态");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "未查到相关充值记录");
    } finally {
      setLookupLoading(false);
    }
  }

  function openCaptchaWindow(captcha: CaptchaChallenge) {
    if (!captcha.url) {
      toast.error("上游暂未返回验证链接，请联系客服处理，请勿重复下单");
      return;
    }
    window.open(captcha.url, "_blank", "noopener,noreferrer");
  }

  // ZovoCard Native Stripe 3DS Captcha handler (strictly enforces expiresAt cutoff per §6.21)
  async function handleZovoNativeCaptcha(clientOrderNo: string) {
    setSolvingNativeCaptcha(true);
    let expiryTimer: number | undefined;
    try {
      const params = await apiRequest<{
        paymentIntentId: string;
        publishableKey: string;
        clientSecret: string;
        last4: string;
        expiresAt: number;
      }>(`/api/v1/redeem/orders/${encodeURIComponent(clientOrderNo)}/captcha-params`);

      const remainingMs = params.expiresAt - Date.now();
      if (remainingMs <= 3000) {
        toast.error("本次人机验证窗口已过期，请勿继续验证；稍后卡密会自动释放供您重新提交");
        return;
      }

      await loadStripeScript();
      const StripeCtor = (window as unknown as {
        Stripe?: (pk: string) => {
          retrievePaymentIntent: (sec: string) => Promise<{
            paymentIntent?: { id: string; status: string };
            error?: { message?: string };
          }>;
          handleNextAction: (opts: { clientSecret: string }) => Promise<{ error?: { message?: string } }>;
        };
      }).Stripe;
      if (!StripeCtor) throw new Error("Stripe.js 初始化失败");

      // Hard cleanup timer: remove Stripe iframe immediately on expiry to prevent post-expiry charge
      expiryTimer = window.setTimeout(() => {
        document.querySelectorAll('iframe[name^="__privateStripe"]').forEach((el) => {
          let node: HTMLElement | null = el as HTMLElement;
          while (node && node.parentElement && node.parentElement !== document.body) {
            node = node.parentElement;
          }
          node?.remove();
        });
        toast.error("人机验证已超时关闭，请勿继续操作，卡密将自动释放");
      }, Math.max(1000, remainingMs - 1000));

      const stripe = StripeCtor(params.publishableKey);
      const { paymentIntent, error } = await stripe.retrievePaymentIntent(params.clientSecret);
      if (error || !paymentIntent || paymentIntent.id !== params.paymentIntentId) {
        throw new Error(error?.message || "验证参数校验不匹配");
      }
      if (paymentIntent.status === "requires_action") {
        if (Date.now() >= params.expiresAt) {
          throw new Error("验证窗口已过期");
        }
        const act = await stripe.handleNextAction({ clientSecret: params.clientSecret });
        if (act.error) {
          throw new Error(act.error.message || "验证未完成");
        }
      }

      const comp = await apiRequest<{
        granted: boolean;
        retry_allowed: boolean;
        attempts_left?: number | null;
        exhausted: boolean;
        expired: boolean;
      }>(`/api/v1/redeem/orders/${encodeURIComponent(clientOrderNo)}/captcha-complete`, {
        method: "POST",
      });

      if (comp.granted) {
        toast.success("人机验证通过！系统正在完成最终订阅扣款...");
      } else if (comp.retry_allowed) {
        toast.warning(`验证未通过，还可以再试（剩余 ${comp.attempts_left ?? 1} 次）`);
      } else {
        toast.error("验证已超时或次数用尽，卡密已自动释放");
      }
      // Refresh latest status immediately
      const next = await apiRequest<RedeemStatusResponse>(
        `/api/v1/redeem/orders/${encodeURIComponent(clientOrderNo)}`
      );
      setStatusData(next);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "人机验证执行失败");
    } finally {
      if (expiryTimer) window.clearTimeout(expiryTimer);
      setSolvingNativeCaptcha(false);
    }
  }

  const activeOrder = statusData?.order;
  const activeZovoNativeCaptcha =
    activeOrder?.upstream_provider === "zovocard" &&
    (activeOrder?.status === "awaiting_captcha" || activeOrder?.stage === "native_captcha");
  const activeCaptcha =
    activeOrder?.stage === "awaiting_captcha" && statusData?.captcha?.status === "pending"
      ? statusData.captcha
      : null;

  return (
    <div className="min-h-screen bg-[#090807] text-[#f5efe6] relative overflow-x-hidden selection:bg-amber-500/30 selection:text-amber-100">
      {/* Subtle Warm Top Radial Glow matching Image 1 */}
      <div
        className="pointer-events-none fixed inset-x-0 top-0 h-[360px] opacity-55"
        style={{
          background:
            "radial-gradient(55% 100% at 28% 0%, rgba(245, 166, 91, 0.24) 0%, rgba(217, 132, 59, 0.08) 45%, rgba(9, 8, 7, 0) 78%)",
        }}
      />

      <div className="relative z-10 max-w-[1060px] mx-auto px-4 sm:px-6 py-7 sm:py-9 space-y-6">
        {/* Top Bar with Fading Gold Hairline Divider */}
        <header className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <h1 className="text-2xl sm:text-[28px] font-bold tracking-tight bg-gradient-to-r from-[#ffe0ba] via-[#f5a85c] to-[#d98236] bg-clip-text text-transparent">
              {t.brand}
            </h1>

            <div className="flex items-center gap-2">
              <Link
                href="/"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs text-amber-100/90 bg-[#171412] border border-amber-500/25 hover:border-amber-400/55 transition-colors"
              >
                <Store className="h-3.5 w-3.5 text-amber-400" />
                {t.shopLink}
              </Link>

              <Link
                href="/orders"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs text-zinc-300 bg-[#161311] border border-white/10 hover:border-amber-500/40 hover:text-amber-100 transition-colors"
              >
                {lang === "zh" ? "订单查询" : "Orders"}
              </Link>

              <div className="inline-flex items-center rounded-full bg-[#161311] border border-white/10 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setLang("zh")}
                  className={`px-2.5 py-1 rounded-full transition-colors cursor-pointer ${
                    lang === "zh" ? "bg-white/15 text-white font-medium" : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  中文
                </button>
                <button
                  type="button"
                  onClick={() => setLang("en")}
                  className={`px-2.5 py-1 rounded-full transition-colors cursor-pointer ${
                    lang === "en" ? "bg-white/15 text-white font-medium" : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  EN
                </button>
              </div>

              <div className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[#161311] border border-white/10 text-xs">
                <span className="relative flex h-2 w-2">
                  {connected && (
                    <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-60" />
                  )}
                  <span
                    className={`relative inline-flex rounded-full h-2 w-2 ${
                      connected ? "bg-emerald-400 shadow-[0_0_8px_#34d399]" : "bg-amber-400"
                    }`}
                  />
                </span>
                <span className="text-zinc-200">{connected ? t.connected : t.disconnected}</span>
              </div>
            </div>
          </div>

          <div className="h-px w-full bg-gradient-to-r from-amber-500/40 via-amber-500/15 to-transparent" />
        </header>

        {/* Balanced 2-Column Layout matching Image 1 */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
          {/* Left Activation Console Card */}
          <section className="lg:col-span-8 rounded-2xl bg-[#13110f]/95 border border-amber-500/20 p-6 sm:p-7 shadow-[0_24px_64px_rgba(0,0,0,0.65)] flex flex-col justify-between space-y-6">
            <div className="space-y-5">
              <div className="flex items-start justify-between">
                <div>
                  <div className="text-[11px] font-semibold tracking-[0.22em] text-amber-400/75 uppercase">
                    {t.sectionTag}
                  </div>
                  <h2 className="text-xl font-bold text-[#fff8ef] mt-1">{t.startTitle}</h2>
                </div>
                <div className="h-9 w-9 rounded-xl bg-amber-500/10 border border-amber-500/25 flex items-center justify-center text-amber-400">
                  <Zap className="h-4 w-4" />
                </div>
              </div>

              <form onSubmit={handleSubmit} className="space-y-5">
                {/* Plan Selector Grid */}
                <div className="space-y-2.5">
                  <div>
                    <label className="text-xs font-semibold text-zinc-100">{t.selectPlan}</label>
                    <p className="text-xs text-zinc-400 mt-0.5">{t.selectPlanSub}</p>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {plans.map((p) => {
                      const isSelected = p.product_id === selectedPlan?.product_id;
                      return (
                        <motion.button
                          key={p.product_id}
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={() => setSelectedProductId(p.product_id)}
                          className={`relative h-[58px] rounded-xl border px-3 flex items-center justify-center font-bold text-lg tracking-tight transition-colors cursor-pointer overflow-hidden ${
                            isSelected
                              ? "border-amber-400/80 text-[#ffe4c2]"
                              : "bg-[#1a1714] border-white/10 text-zinc-300 hover:border-amber-500/40 hover:text-amber-100"
                          }`}
                        >
                          {isSelected && (
                            <motion.div
                              layoutId="redeem-plan-active"
                              transition={{ type: "spring", stiffness: 380, damping: 30 }}
                              className="absolute inset-0 bg-gradient-to-b from-amber-500/24 to-amber-600/10 shadow-[inset_0_0_24px_rgba(245,166,91,0.2)]"
                            />
                          )}
                          <span className="relative z-10">{p.plan_badge}</span>
                          <span
                            className={`absolute top-2 right-2 z-10 size-4 rounded-full border flex items-center justify-center transition-colors ${
                              isSelected
                                ? "bg-amber-400 border-amber-400 text-[#140e08]"
                                : "border-zinc-500/80 bg-transparent"
                            }`}
                          >
                            {isSelected && <Check className="size-2.5 stroke-[3]" />}
                          </span>
                        </motion.button>
                      );
                    })}
                  </div>
                </div>

                {/* CDK Input */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-xs font-semibold text-zinc-100">{t.cdkLabel}</label>
                    <span className="text-[11px] font-medium text-amber-400/90">{t.cdkRequired}</span>
                  </div>
                  <div className="relative">
                    <KeyRound className="h-4 w-4 text-zinc-400 absolute left-3.5 top-3.5" />
                    <input
                      value={cdkCode}
                      onChange={(e) => setCdkCode(e.target.value)}
                      placeholder={t.cdkPlaceholder}
                      className="w-full h-11 rounded-xl bg-[#0d0c0b] border border-white/12 pl-10 pr-4 text-sm font-mono text-amber-50 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400/70 focus:ring-2 focus:ring-amber-500/15 transition-all"
                    />
                  </div>
                </div>

                {/* Session Payload Textarea */}
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-zinc-100">{credMeta.label}</label>
                    {credMeta.isGPT && (
                      <div className="flex items-center gap-1.5">
                        <a
                          href="https://session.thpvip.com"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white/[0.06] border border-white/15 text-[11px] font-medium text-zinc-200 hover:bg-white/[0.12] hover:text-white transition-colors"
                        >
                          {lang === "zh" ? "一键导出助手" : "Session Helper"}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                        <a
                          href="https://chatgpt.com/api/auth/session"
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/12 border border-amber-500/30 text-[11px] font-medium text-amber-300 hover:bg-amber-500/20 transition-colors"
                        >
                          {t.getSession}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </div>
                    )}
                  </div>
                  <textarea
                    rows={6}
                    value={sessionText}
                    onChange={(e) => setSessionText(e.target.value)}
                    placeholder={credMeta.placeholder}
                    className="w-full rounded-xl bg-[#0d0c0b] border border-white/12 p-3.5 text-xs font-mono text-amber-50 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400/70 focus:ring-2 focus:ring-amber-500/15 transition-all resize-none"
                  />
                  <div className="text-xs flex items-center justify-between">
                    {parsedSession.valid ? (
                      <span className="text-emerald-400 inline-flex items-center gap-1.5">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        已识别账号：{parsedSession.email}
                      </span>
                    ) : parsedSession.hint ? (
                      <span className="text-amber-300 inline-flex items-center gap-1.5">
                        <AlertTriangle className="h-3.5 w-3.5" />
                        {parsedSession.hint}
                      </span>
                    ) : (
                      <span className="text-zinc-400">{t.sessionEmptyHint}</span>
                    )}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex flex-col sm:flex-row gap-3 pt-1">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="flex-1 h-12 rounded-xl font-semibold text-sm text-[#1a1108] bg-gradient-to-r from-[#ffd49e] via-[#f5a85c] to-[#e68d3e] hover:brightness-105 active:scale-[0.99] transition-all shadow-[0_8px_28px_rgba(245,166,91,0.32)] inline-flex items-center justify-center gap-2 disabled:opacity-50 cursor-pointer"
                  >
                    {submitting ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {t.submittingBtn}
                      </>
                    ) : (
                      <>
                        <Zap className="h-4 w-4" />
                        {t.submitBtn} →
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setLookupOpen(true)}
                    className="h-12 px-5 rounded-xl bg-[#1b1815] border border-white/12 hover:border-amber-500/40 text-sm font-medium text-zinc-100 inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                  >
                    <Search className="h-4 w-4 text-amber-400" />
                    {t.queryBtn}
                  </button>
                </div>

                <p className="text-xs text-zinc-400 flex items-center gap-1.5">
                  <Info className="h-3.5 w-3.5 shrink-0 text-amber-400/70" />
                  {t.footerHint}
                </p>
              </form>
            </div>

            {/* Live Order Status & Ephemeral Captcha Panel */}
            {activeOrder && (
              <div className="rounded-xl border border-amber-500/35 bg-[#0d0c0b] p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-xs text-zinc-400">当前兑换订单</div>
                    <div className="font-mono text-sm font-semibold text-amber-200 mt-0.5">
                      {activeOrder.client_order_no}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    {polling && <Loader2 className="h-4 w-4 animate-spin text-amber-400" />}
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-semibold ${
                        activeOrder.status === "succeeded"
                          ? "bg-emerald-500/15 text-emerald-300 border border-emerald-500/30"
                          : activeOrder.status === "failed"
                            ? "bg-red-500/15 text-red-300 border border-red-500/30"
                            : "bg-amber-500/15 text-amber-300 border border-amber-500/30"
                      }`}
                    >
                      {activeOrder.status === "succeeded"
                        ? "充值成功"
                        : activeOrder.status === "failed"
                          ? "充值失败"
                          : activeOrder.stage === "awaiting_captcha"
                            ? "等待人机验证"
                            : "正在处理中"}
                    </span>
                  </div>
                </div>

                {activeZovoNativeCaptcha && (
                  <div className="rounded-xl border border-amber-400/60 bg-amber-500/12 p-4 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <div className="text-sm font-semibold text-amber-200">
                          支付需完成一次 Stripe 3DS 人机验证
                        </div>
                        <p className="text-xs text-amber-100/85">
                          请在 180 秒内点击下方按钮在当前浏览器完成验证（完成后自动继续订阅；超时未完成系统会自动关闭并释放卡密）。
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={solvingNativeCaptcha}
                      onClick={() => handleZovoNativeCaptcha(activeOrder.client_order_no)}
                      className="w-full h-10 rounded-lg bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-black font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      {solvingNativeCaptcha ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          正在拉起 Stripe 验证...
                        </>
                      ) : (
                        <>
                          完成人机验证 (Stripe 3DS)
                          <ShieldCheck className="h-4 w-4" />
                        </>
                      )}
                    </button>
                  </div>
                )}

                {activeCaptcha && (
                  <div className="rounded-xl border border-amber-400/60 bg-amber-500/12 p-4 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="h-5 w-5 text-amber-400 shrink-0 mt-0.5" />
                      <div className="space-y-1">
                        <div className="text-sm font-semibold text-amber-200">
                          需要完成人机验证才能继续订阅
                        </div>
                        <p className="text-xs text-amber-100/85">
                          验证编号 <code className="font-mono">{activeCaptcha.id}</code> · 有效期至{" "}
                          <code className="font-mono">{activeCaptcha.expires_at}</code>。
                          完成后请返回本页，系统将自动继续检测最终结果，切勿重新下单。
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => openCaptchaWindow(activeCaptcha)}
                      className="w-full h-10 rounded-lg bg-amber-400 hover:bg-amber-300 text-black font-semibold text-sm inline-flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      完成人机验证
                      <ExternalLink className="h-4 w-4" />
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div className="rounded-lg bg-white/[0.04] p-2.5">
                    <div className="text-zinc-400">目标账号</div>
                    <div className="text-zinc-100 font-mono mt-0.5 truncate">{activeOrder.target_email || "待回填"}</div>
                  </div>
                  <div className="rounded-lg bg-white/[0.04] p-2.5">
                    <div className="text-zinc-400">套餐 / 地区</div>
                    <div className="text-zinc-100 font-mono mt-0.5">
                      {activeOrder.plan_type} ({activeOrder.payment_region || "默认"})
                    </div>
                  </div>
                  <div className="rounded-lg bg-white/[0.04] p-2.5">
                    <div className="text-zinc-400">自动续费状态</div>
                    <div className="text-zinc-100 mt-0.5">
                      {activeOrder.subscription_cancelled === true
                        ? "已自动取消续费"
                        : activeOrder.subscription_cancelled === false
                          ? "未取消"
                          : "处理中 / 待确认"}
                    </div>
                  </div>
                </div>

                {activeOrder.status === "succeeded" && (
                  <div className="rounded-lg bg-emerald-500/12 border border-emerald-500/30 p-3 text-xs text-emerald-300 flex items-center gap-2">
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    订阅已成功到账！请刷新 ChatGPT 页面查看最新会员状态。
                  </div>
                )}

                {activeOrder.status === "failed" && activeOrder.error_message && (
                  <div className="rounded-lg bg-red-500/12 border border-red-500/30 p-3 text-xs text-red-300 flex items-center gap-2">
                    <XCircle className="h-4 w-4 shrink-0" />
                    {activeOrder.error_message}
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Right Guide / Privacy / FAQ Column — Tightly Proportioned to Match Left Column */}
          <aside className="lg:col-span-4 flex flex-col gap-3.5">
            {/* Step-by-step Guide */}
            <div className="rounded-2xl bg-[#13110f]/95 border border-white/10 p-5 space-y-3.5">
              <div>
                <div className="flex items-center gap-2 text-sm font-semibold text-amber-100">
                  <BookOpen className="h-4 w-4 text-amber-400" />
                  {t.guideTitle}
                </div>
                <p className="text-xs text-zinc-400 mt-0.5">{t.guideSub}</p>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex gap-2.5">
                  <span className="h-5 w-5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 font-mono text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    01
                  </span>
                  <div>
                    <div className="font-semibold text-zinc-100">登录目标账号</div>
                    <p className="text-zinc-400 mt-0.5 leading-relaxed">
                      在当前浏览器登录需要充值的 ChatGPT 账号。
                    </p>
                  </div>
                </div>

                <div className="flex gap-2.5">
                  <span className="h-5 w-5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 font-mono text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    02
                  </span>
                  <div>
                    <div className="font-semibold text-zinc-100">获取 Session</div>
                    <p className="text-zinc-400 mt-0.5 leading-relaxed">
                      可使用一键导出助手（支持四端），或直接打开接口页全选复制 JSON：
                    </p>
                    <div className="flex flex-col gap-1 mt-1">
                      <a
                        href="https://session.thpvip.com"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-emerald-300 hover:underline font-mono text-[11px]"
                      >
                        session.thpvip.com（一键导出助手）
                        <ExternalLink className="h-3 w-3" />
                      </a>
                      <a
                        href="https://chatgpt.com/api/auth/session"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-amber-300 hover:underline font-mono text-[11px]"
                      >
                        chatgpt.com/api/auth/session
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    </div>
                  </div>
                </div>

                <div className="flex gap-2.5">
                  <span className="h-5 w-5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 font-mono text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    03
                  </span>
                  <div>
                    <div className="font-semibold text-zinc-100">提交并查看进度</div>
                    <p className="text-zinc-400 mt-0.5 leading-relaxed">
                      选好档位、填入卡密与 Session 点击充值；若弹出人机验证，点击按钮在新窗口完成即可。
                    </p>
                  </div>
                </div>
              </div>

              <div className="rounded-xl bg-white/[0.04] border border-white/10 px-3 py-2.5 text-[11px] text-zinc-300 leading-relaxed">
                请核对目标账号，订单处理中会自动轮询状态，无需手动刷新。
              </div>
            </div>

            {/* Privacy Accordion (Animated) */}
            <div className="rounded-2xl bg-[#13110f]/95 border border-white/10 overflow-hidden">
              <button
                type="button"
                onClick={() => setPrivacyOpen((v) => !v)}
                className="w-full px-5 py-3.5 flex items-center justify-between text-sm font-semibold text-zinc-100 cursor-pointer hover:bg-white/[0.02] transition-colors"
              >
                <span className="inline-flex items-center gap-2">
                  <ShieldCheck className="h-4 w-4 text-amber-400" />
                  {t.privacyTitle}
                </span>
                <ChevronDown className={`h-4 w-4 text-zinc-400 transition-transform duration-200 ${privacyOpen ? "rotate-180" : ""}`} />
              </button>
              <AnimatePresence initial={false}>
                {privacyOpen && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    transition={{ duration: 0.2, ease: "easeOut" }}
                    className="overflow-hidden"
                  >
                    <div className="px-5 pb-4 text-xs text-zinc-300 leading-relaxed border-t border-white/5 pt-3">
                      您提交的 Session JSON 仅在服务端内存中用于本次订阅请求，提交后立即清除，
                      <strong className="text-amber-200">绝不写入数据库、日志文件或浏览器存储</strong>。人机验证链接亦仅实时透传。
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* FAQ Accordion (Animated) */}
            <div className="rounded-2xl bg-[#13110f]/95 border border-white/10 p-5 space-y-2.5 flex-1">
              <div className="flex items-center gap-2 text-sm font-semibold text-zinc-100">
                <HelpCircle className="h-4 w-4 text-amber-400" />
                {t.faqTitle}
              </div>
              <div className="divide-y divide-white/8">
                {[
                  {
                    q: "Session 里需要粘贴什么？",
                    a: "登录 chatgpt.com 后访问 chatgpt.com/api/auth/session，将整段大括号 JSON（含 user 与 accessToken）完整复制粘贴。",
                  },
                  {
                    q: "处理中可以再次提交吗？",
                    a: "请勿重复提交。网络断开可点「查询状态」输入原卡密或单号继续跟踪；失败单会自动释放卡密。",
                  },
                  {
                    q: "触发人机验证怎么办？",
                    a: "点击页面提示的「完成人机验证」按钮在新窗口完成，完成后切回本页等待自动确认即可。",
                  },
                  {
                    q: "在哪里查看最终结果？",
                    a: "本页会自动轮询至显示「充值成功」；随时也可通过「查询状态」输入卡密回查。",
                  },
                ].map((item, idx) => (
                  <div key={idx} className="py-2">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(openFaq === idx ? null : idx)}
                      className="w-full flex items-center justify-between text-left text-xs text-zinc-200 hover:text-amber-200 cursor-pointer transition-colors"
                    >
                      <span>{item.q}</span>
                      <span className="text-zinc-400 ml-2 font-mono">{openFaq === idx ? "−" : "+"}</span>
                    </button>
                    <AnimatePresence initial={false}>
                      {openFaq === idx && (
                        <motion.div
                          initial={{ height: 0, opacity: 0 }}
                          animate={{ height: "auto", opacity: 1 }}
                          exit={{ height: 0, opacity: 0 }}
                          transition={{ duration: 0.18, ease: "easeOut" }}
                          className="overflow-hidden"
                        >
                          <p className="text-[11px] text-zinc-400 mt-1.5 leading-relaxed">{item.a}</p>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </div>

      {/* Status Lookup Modal */}
      {lookupOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[#161412] border border-amber-500/30 p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold text-amber-100">查询充值订单状态</h3>
              <button
                type="button"
                onClick={() => setLookupOpen(false)}
                className="text-zinc-400 hover:text-zinc-100 text-sm cursor-pointer"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleLookup} className="space-y-4">
              <input
                value={lookupInput}
                onChange={(e) => setLookupInput(e.target.value)}
                placeholder="输入卡密 (CDK) 或兑换单号 (SUB-...)"
                className="w-full h-11 rounded-xl bg-[#0d0c0b] border border-white/12 px-3.5 text-sm font-mono text-amber-50 placeholder:text-zinc-500 focus:outline-none focus:border-amber-400/70"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setLookupOpen(false)}
                  className="px-4 h-10 rounded-xl bg-white/5 hover:bg-white/10 text-xs text-zinc-300 cursor-pointer"
                >
                  取消
                </button>
                <button
                  type="submit"
                  disabled={lookupLoading}
                  className="px-5 h-10 rounded-xl bg-amber-400 hover:bg-amber-300 text-black font-semibold text-xs cursor-pointer disabled:opacity-50"
                >
                  {lookupLoading ? "查询中..." : "立即查询"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

export default function RedeemPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#090807] flex items-center justify-center text-amber-200 text-sm">
          加载激活控制台...
        </div>
      }
    >
      <RedeemConsoleInner />
    </Suspense>
  );
}
