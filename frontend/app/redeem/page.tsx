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
import { ShopThemePicker, useShopTheme } from "@/components/shop/shop-theme";
import { FloatingSupportWidget, SiteAnnouncementBar } from "@/components/shop/site-chrome";
import { PromoEligibilityModal } from "@/components/shop/promo-checker";

interface RedeemPlan {
  product_id: number;
  title: string;
  plan_badge: string;
  upstream_provider?: string;
  service_code: string;
  plan_type: string;
  seat_configuration: string;
}

function normalizeServiceFamily(serviceCode?: string): string {
  const code = (serviceCode || "chatgpt").toLowerCase();
  if (code === "chatgpt" || code === "gpt") return "gpt";
  return code;
}

const SERVICE_FAMILY_LABELS: Record<string, string> = {
  gpt: "ChatGPT",
  gemini: "Gemini",
  claude: "Claude",
  grok: "Grok",
  nous: "Hermes",
  opencode: "opencode",
  x: "X Premium",
  devin: "Devin",
};

interface CredentialMeta {
  serviceName: string;
  label: string;
  placeholder: string;
  isGPT: boolean;
  step1: string;
  step2: string;
  step2Links?: { label: string; href: string; tone?: "emerald" | "amber" }[];
  successHint: string;
}

function getCredentialMeta(serviceCode?: string): CredentialMeta {
  switch (normalizeServiceFamily(serviceCode)) {
    case "claude":
      return {
        serviceName: "Claude",
        label: "Claude Session Key (sk-ant-...)",
        placeholder: "请粘贴 Claude 登录 Cookie 中的 sessionKey（以 sk-ant-... 开头）",
        isGPT: false,
        step1: "在当前浏览器登录需要升级的 claude.ai 账号。",
        step2: "按 F12 打开开发者工具 → Application → Cookies → claude.ai，复制 sessionKey 值（sk-ant-...）。",
        step2Links: [{ label: "打开 claude.ai", href: "https://claude.ai", tone: "amber" }],
        successHint: "订阅已成功到账！请刷新 claude.ai 页面查看最新会员状态。",
      };
    case "grok":
      return {
        serviceName: "Grok",
        label: "Grok SSO Cookie",
        placeholder: "请粘贴 grok.com 的 sso Cookie 值（eyJ... 或整段 Cookie）",
        isGPT: false,
        step1: "在当前浏览器登录需要充值的 grok.com 账号。",
        step2: "按 F12 打开开发者工具 → Application → Cookies → grok.com，复制 sso Cookie 值（eyJ...）。",
        step2Links: [{ label: "打开 grok.com", href: "https://grok.com", tone: "amber" }],
        successHint: "订阅已成功到账！请刷新 grok.com 页面查看 SuperGrok 状态。",
      };
    case "x":
      return {
        serviceName: "X (Twitter)",
        label: "X (Twitter) auth_token",
        placeholder: "请粘贴 x.com Cookie 中的 auth_token 值",
        isGPT: false,
        step1: "在当前浏览器登录需要开通的 x.com 账号。",
        step2: "按 F12 打开开发者工具 → Application → Cookies → x.com，复制 auth_token 值。",
        step2Links: [{ label: "打开 x.com", href: "https://x.com", tone: "amber" }],
        successHint: "X Premium 已成功到账！请刷新 x.com 查看会员权益。",
      };
    case "devin":
      return {
        serviceName: "Devin",
        label: "Devin 登录凭据",
        placeholder: "请粘贴 邮箱----密码 或 auth1_... 登录令牌",
        isGPT: false,
        step1: "准备好需要充值的 Devin 账号（支持邮箱密码或登录令牌）。",
        step2: "按「邮箱----密码」格式填写，或粘贴 auth1_... 登录令牌。",
        step2Links: [{ label: "打开 app.devin.ai", href: "https://app.devin.ai", tone: "amber" }],
        successHint: "Devin 套餐已成功到账！请刷新 Devin 控制台查看最新额度。",
      };
    case "gemini":
      return {
        serviceName: "Google Gemini",
        label: "Google 登录凭据（Cookie JSON 或 邮箱----密码）",
        placeholder: "请粘贴 Google 登录 Cookie JSON，或 邮箱----密码 / 邮箱----密码----TOTP密钥",
        isGPT: false,
        step1: "确认目标 Google 账号地区与家庭组状态正常（无冲突订阅）。",
        step2: "导出 Google 登录 Cookie JSON，或直接按「邮箱----密码」（开启 2FA 则为「邮箱----密码----TOTP密钥」）格式填写。",
        step2Links: [{ label: "打开 gemini.google.com", href: "https://gemini.google.com", tone: "amber" }],
        successHint: "Google One AI / Gemini 会员已成功到账！请刷新 Gemini 页面查看最新套餐。",
      };
    case "nous":
      return {
        serviceName: "Hermes (Nous)",
        label: "Hermes (Nous) 登录凭据",
        placeholder: "请粘贴含 nas-session 的 Cookie 串，或 邮箱----收信链接",
        isGPT: false,
        step1: "在浏览器登录需要充值的 Hermes / Nous 账号。",
        step2: "复制包含 nas-session 的 Cookie 字符串，或按「邮箱----收信链接」格式粘贴。",
        successHint: "Hermes 会员已成功到账！请刷新账户页面查看最新额度。",
      };
    case "opencode":
      return {
        serviceName: "opencode.ai",
        label: "opencode.ai 会话 Cookie (__Host-console_session)",
        placeholder: "请粘贴 __Host-console_session=st_... 或直接粘贴 st_... 令牌",
        isGPT: false,
        step1: "在当前浏览器登录需要充值的 opencode.ai 控制台。",
        step2: "按 F12 打开开发者工具 → Application → Cookies → opencode.ai，复制 __Host-console_session 的值（st_...）。",
        step2Links: [{ label: "打开 opencode.ai", href: "https://opencode.ai", tone: "amber" }],
        successHint: "opencode.ai 订阅已成功到账！请刷新控制台查看最新套餐。",
      };
    default:
      return {
        serviceName: "ChatGPT",
        label: "Session 载荷 / JSON",
        placeholder: "请粘贴完整的 ChatGPT Session JSON，需包含有效的 accessToken...",
        isGPT: true,
        step1: "在当前浏览器登录需要充值的 ChatGPT 账号。",
        step2: "可使用一键导出助手（支持四端），或直接打开接口页全选复制 JSON：",
        step2Links: [
          { label: "session.thpvip.com（一键导出助手）", href: "https://session.thpvip.com", tone: "emerald" },
          { label: "chatgpt.com/api/auth/session", href: "https://chatgpt.com/api/auth/session", tone: "amber" },
        ],
        successHint: "订阅已成功到账！请刷新 ChatGPT 页面查看最新会员状态。",
      };
  }
}

interface CDKCheckInfo {
  valid: boolean;
  status: string;
  product_id?: number;
  title?: string;
  service_code?: string;
  plan_type?: string;
  plan_badge?: string;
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
    brand: "AI 订阅激活控制台",
    connected: "服务可连接",
    disconnected: "服务待接入",
    sectionTag: "ACTIVATION",
    startTitle: "开始充值",
    selectPlan: "选择充值产品",
    selectPlanSub: "粘贴卡密可自动识别对应产品档位，也可手动切换。",
    cdkLabel: "授权卡密 / CDK",
    cdkRequired: "必填项",
    cdkPlaceholder: "请输入购买获得或管理员发放的完整卡密",
    sessionLabel: "Session 载荷 / JSON",
    getSession: "前往获取 Session",
    sessionPlaceholder: "请粘贴完整的 ChatGPT Session JSON，需包含有效的 accessToken...",
    sessionEmptyHint: "凭据仅在服务端内存即时使用，提交后立即销毁，绝不写入存储",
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
    brand: "AI Activation Console",
    connected: "Service Online",
    disconnected: "Pending Setup",
    sectionTag: "ACTIVATION",
    startTitle: "Start Recharge",
    selectPlan: "Select Plan",
    selectPlanSub: "Paste your CDK to auto-detect the matching plan, or select manually.",
    cdkLabel: "License Key / CDK",
    cdkRequired: "Required",
    cdkPlaceholder: "Enter your full CDK license code",
    sessionLabel: "Session Payload / JSON",
    getSession: "Get Session",
    sessionPlaceholder: "Paste complete ChatGPT Session JSON containing accessToken...",
    sessionEmptyHint: "Credentials are used in memory only and never persisted",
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
  const { theme } = useShopTheme();
  const [lang, setLang] = useState<"zh" | "en">("zh");
  const t = i18n[lang];

  const [connected, setConnected] = useState(false);
  const [plans, setPlans] = useState<RedeemPlan[]>([]);
  const [selectedService, setSelectedService] = useState<string>("");
  const [selectedProductId, setSelectedProductId] = useState<number>(0);
  const [cdkCode, setCdkCode] = useState(searchParams.get("cdk") || "");
  const [cdkInfo, setCdkInfo] = useState<CDKCheckInfo | null>(null);
  const [checkingCdk, setCheckingCdk] = useState(false);
  const [sessionText, setSessionText] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [solvingNativeCaptcha, setSolvingNativeCaptcha] = useState(false);

  // Active order & ephemeral redeem token (ONLY orderNo + redeemToken stored in sessionStorage for refresh recovery; NEVER Session JSON or Captcha URL)
  const [statusData, setStatusData] = useState<RedeemStatusResponse | null>(null);
  const [redeemToken, setRedeemToken] = useState<string>("");
  const [polling, setPolling] = useState(false);
  const [elapsedSecs, setElapsedSecs] = useState(0);
  const seenCaptchaIdsRef = useRef<Set<string>>(new Set());

  // Resume active redemption tracking if customer refreshed the tab mid-activation
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem("guapi_active_redeem");
      if (!raw) return;
      const saved = JSON.parse(raw) as { orderNo?: string; token?: string };
      if (!saved.orderNo || !saved.token) return;
      setRedeemToken(saved.token);
      apiRequest<RedeemStatusResponse>(
        `/api/v1/redeem/orders/${encodeURIComponent(saved.orderNo)}`,
        { headers: { "X-Redeem-Token": saved.token } }
      )
        .then((res) => {
          setStatusData(res);
          if (res.order.status === "succeeded" || res.order.status === "failed") {
            window.sessionStorage.removeItem("guapi_active_redeem");
          }
        })
        .catch(() => {
          window.sessionStorage.removeItem("guapi_active_redeem");
        });
    } catch {
      // ignore storage errors
    }
  }, []);

  // Elapsed timer while an order is actively processing
  useEffect(() => {
    const order = statusData?.order;
    if (!order || order.status === "succeeded" || order.status === "failed") {
      return;
    }
    const startMs = new Date(order.created_at).getTime() || Date.now();
    const tick = () => setElapsedSecs(Math.max(0, Math.floor((Date.now() - startMs) / 1000)));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [statusData?.order]);

  // Lookup modal state
  const [lookupOpen, setLookupOpen] = useState(false);
  const [lookupInput, setLookupInput] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);

  // Accordion states
  const [privacyOpen, setPrivacyOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState<number | null>(null);
  const [promoOpen, setPromoOpen] = useState(false);

  useEffect(() => {
    apiRequest<{ connected: boolean; plans: RedeemPlan[] }>("/api/v1/redeem/meta")
      .then((res) => {
        setConnected(res.connected);
        const list = res.plans || [];
        setPlans(list);
        if (list.length) {
          setSelectedProductId((prev) => prev || list[0].product_id);
          setSelectedService((prev) => prev || normalizeServiceFamily(list[0].service_code));
        }
      })
      .catch(() => setConnected(false));
  }, []);

  const serviceFamilies = useMemo(() => {
    const order: string[] = [];
    const seen = new Set<string>();
    for (const p of plans) {
      const fam = normalizeServiceFamily(p.service_code);
      if (!seen.has(fam)) {
        seen.add(fam);
        order.push(fam);
      }
    }
    return order;
  }, [plans]);

  const visiblePlans = useMemo(() => {
    if (!selectedService || serviceFamilies.length <= 1) return plans;
    return plans.filter((p) => normalizeServiceFamily(p.service_code) === selectedService);
  }, [plans, selectedService, serviceFamilies.length]);

  // Debounced CDK auto-detect to pre-select matching product tier & service family
  useEffect(() => {
    const code = cdkCode.trim();
    if (code.length < 10) {
      setCdkInfo(null);
      setCheckingCdk(false);
      return;
    }
    let cancelled = false;
    setCheckingCdk(true);
    const timer = window.setTimeout(async () => {
      try {
        const res = await apiRequest<CDKCheckInfo>(
          `/api/v1/redeem/check-cdk?code=${encodeURIComponent(code)}`
        );
        if (cancelled) return;
        setCdkInfo(res);
        if (res.product_id && plans.length > 0) {
          const matched = plans.find((p) => p.product_id === res.product_id);
          if (matched) {
            setSelectedProductId(matched.product_id);
            setSelectedService(normalizeServiceFamily(matched.service_code));
          }
        }
      } catch {
        if (!cancelled) setCdkInfo(null);
      } finally {
        if (!cancelled) setCheckingCdk(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [cdkCode, plans]);

  const selectedPlan = useMemo(
    () => plans.find((p) => p.product_id === selectedProductId) || visiblePlans[0] || plans[0],
    [plans, visiblePlans, selectedProductId]
  );

  const credMeta = useMemo(
    () => getCredentialMeta(selectedPlan?.service_code),
    [selectedPlan?.service_code]
  );

  // Local in-memory credential format self-check (never sent anywhere or stored)
  const parsedSession = useMemo(() => {
    const raw = sessionText.trim();
    if (!raw) return { valid: false, email: "", hint: "" };
    const fam = normalizeServiceFamily(selectedPlan?.service_code);
    if (!credMeta.isGPT) {
      if (fam === "claude" && !raw.includes("sk-ant-")) {
        return { valid: false, email: "", hint: "Claude 凭据通常包含 sk-ant-...，请确认复制的是 claude.ai 的 sessionKey" };
      }
      if (fam === "opencode" && !raw.includes("st_")) {
        return { valid: false, email: "", hint: "opencode 凭据需包含 __Host-console_session 的 st_... 令牌" };
      }
      if (fam === "grok" && raw.length < 20) {
        return { valid: false, email: "", hint: "Grok sso Cookie 长度过短，请检查是否复制完整（eyJ...）" };
      }
      if (fam === "x" && raw.length < 16) {
        return { valid: false, email: "", hint: "X auth_token 长度过短，请检查是否复制完整" };
      }
      if (fam === "gemini") {
        if (raw.startsWith("{") || raw.startsWith("[")) {
          try {
            JSON.parse(raw);
            return { valid: true, email: "已识别 Google Cookie JSON", hint: "" };
          } catch {
            return { valid: false, email: "", hint: "Google Cookie JSON 格式不完整，请全选重新复制" };
          }
        }
        if (!raw.includes("----") && !raw.includes("SID=")) {
          return { valid: false, email: "", hint: "请粘贴 Google Cookie JSON，或按「邮箱----密码」格式填写" };
        }
      }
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
        email: `${(selectedPlan?.service_code || "AI").toUpperCase()} 凭据格式校验通过`,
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
      try {
        window.sessionStorage.removeItem("guapi_active_redeem");
      } catch {
        // ignore
      }
      return;
    }

    setPolling(true);
    const delayMs = Math.max(3, statusData?.retry_in_seconds || 4) * 1000;
    const timer = window.setTimeout(async () => {
      try {
        const next = await apiRequest<RedeemStatusResponse>(
          `/api/v1/redeem/orders/${encodeURIComponent(order.client_order_no)}`,
          {
            headers: redeemToken ? { "X-Redeem-Token": redeemToken } : undefined,
          }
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
  }, [statusData, redeemToken]);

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
      if (res.redeem_token) {
        setRedeemToken(res.redeem_token);
        if (res.order.status !== "succeeded" && res.order.status !== "failed") {
          try {
            window.sessionStorage.setItem(
              "guapi_active_redeem",
              JSON.stringify({ orderNo: res.order.client_order_no, token: res.redeem_token })
            );
          } catch {
            // ignore
          }
        }
      }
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
      if (res.redeem_token) {
        setRedeemToken(res.redeem_token);
        if (res.order.status !== "succeeded" && res.order.status !== "failed") {
          try {
            window.sessionStorage.setItem(
              "guapi_active_redeem",
              JSON.stringify({ orderNo: res.order.client_order_no, token: res.redeem_token })
            );
          } catch {
            // ignore
          }
        }
      }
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
      const authHeaders = redeemToken ? { "X-Redeem-Token": redeemToken } : undefined;
      const params = await apiRequest<{
        paymentIntentId: string;
        publishableKey: string;
        clientSecret: string;
        last4: string;
        expiresAt: number;
      }>(`/api/v1/redeem/orders/${encodeURIComponent(clientOrderNo)}/captcha-params`, {
        headers: authHeaders,
      });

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
        headers: authHeaders,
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
        `/api/v1/redeem/orders/${encodeURIComponent(clientOrderNo)}`,
        { headers: authHeaders }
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
    activeOrder?.captcha_kind === "stripe_3ds" &&
    (activeOrder?.status === "awaiting_captcha" || activeOrder?.stage === "native_captcha");
  const activeCaptcha =
    activeOrder?.stage === "awaiting_captcha" && statusData?.captcha?.status === "pending"
      ? statusData.captcha
      : null;

  return (
    <div
      data-shop-theme={theme}
      className="shop-shell redeem-shell min-h-screen bg-[#090807] text-[#f5efe6] relative overflow-x-hidden selection:bg-amber-500/30 selection:text-amber-100 transition-colors duration-300"
    >
      <SiteAnnouncementBar />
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

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setPromoOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium text-emerald-300 bg-emerald-500/12 border border-emerald-400/30 hover:border-emerald-400/60 transition-colors cursor-pointer"
              >
                <Zap className="h-3.5 w-3.5" />
                {lang === "zh" ? "免费查半价资格" : "Check 50% Promo"}
              </button>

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

              <ShopThemePicker compact />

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
                <span
                  className={`inline-flex rounded-full h-2 w-2 ${
                    connected ? "bg-emerald-500" : "bg-amber-400"
                  }`}
                />
                <span className="text-zinc-200">{connected ? t.connected : t.disconnected}</span>
              </div>
            </div>
          </div>

          <div className="h-px w-full bg-gradient-to-r from-amber-500/40 via-amber-500/15 to-transparent" />
        </header>

        {/* Balanced 2-Column Layout with Smooth Entrance */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch"
        >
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
                {/* Plan Selector Grid (grouped by service family when multiple services exist) */}
                <div className="space-y-2.5">
                  <div>
                    <label className="text-xs font-semibold text-zinc-100">{t.selectPlan}</label>
                    <p className="text-xs text-zinc-400 mt-0.5">{t.selectPlanSub}</p>
                  </div>
                  {serviceFamilies.length > 1 && (
                    <div className="flex flex-wrap items-center gap-1.5 pb-1">
                      {serviceFamilies.map((fam) => {
                        const isFamActive = fam === (selectedService || serviceFamilies[0]);
                        return (
                          <button
                            key={fam}
                            type="button"
                            onClick={() => {
                              setSelectedService(fam);
                              const firstInFam = plans.find((p) => normalizeServiceFamily(p.service_code) === fam);
                              if (firstInFam) setSelectedProductId(firstInFam.product_id);
                            }}
                            className={`px-3 py-1 rounded-full text-xs border transition-colors cursor-pointer ${
                              isFamActive
                                ? "border-amber-400/70 bg-amber-500/20 text-amber-200 font-semibold"
                                : "border-white/10 bg-[#1a1714] text-zinc-400 hover:border-amber-500/35 hover:text-zinc-200"
                            }`}
                          >
                            {SERVICE_FAMILY_LABELS[fam] || fam.toUpperCase()}
                          </button>
                        );
                      })}
                    </div>
                  )}
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                    {visiblePlans.map((p) => {
                      const isSelected = p.product_id === selectedPlan?.product_id;
                      return (
                        <motion.button
                          key={p.product_id}
                          type="button"
                          whileTap={{ scale: 0.97 }}
                          onClick={() => setSelectedProductId(p.product_id)}
                          className={`relative min-h-[58px] rounded-xl border px-3 py-2 flex flex-col items-center justify-center font-bold text-base tracking-tight transition-colors cursor-pointer overflow-hidden ${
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
                          <span className="relative z-10 truncate max-w-full">{p.plan_badge}</span>
                          {serviceFamilies.length > 1 && (
                            <span className="relative z-10 text-[10px] font-normal text-zinc-400 truncate max-w-full">
                              {SERVICE_FAMILY_LABELS[normalizeServiceFamily(p.service_code)] || p.service_code}
                            </span>
                          )}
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
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-zinc-100">{t.cdkLabel}</label>
                    {checkingCdk ? (
                      <span className="text-[11px] text-zinc-400 inline-flex items-center gap-1">
                        <Loader2 className="size-3 animate-spin" />
                        识别卡密中...
                      </span>
                    ) : cdkInfo?.valid ? (
                      <span className="text-[11px] font-medium text-emerald-400 inline-flex items-center gap-1">
                        <CheckCircle2 className="size-3" />
                        已自动匹配：{cdkInfo.title || cdkInfo.plan_badge}
                      </span>
                    ) : cdkInfo?.status === "used" ? (
                      <span className="text-[11px] text-amber-300">该卡密已核销，可点「查询状态」回查</span>
                    ) : cdkInfo?.status === "locked" ? (
                      <span className="text-[11px] text-amber-300">该卡密处理中，可点「查询状态」跟踪</span>
                    ) : cdkInfo?.status === "void" ? (
                      <span className="text-[11px] text-red-400">该卡密已作废</span>
                    ) : cdkInfo?.status === "not_found" ? (
                      <span className="text-[11px] text-zinc-400">未匹配到该卡密，请检查是否完整</span>
                    ) : (
                      <span className="text-[11px] font-medium text-amber-400/90">{t.cdkRequired}</span>
                    )}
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

                {/* 4-Step Visual Progress Bar */}
                {(() => {
                  const st = activeOrder.status;
                  const stage = activeOrder.stage || "";
                  const activeStep =
                    st === "succeeded"
                      ? 4
                      : st === "awaiting_captcha" || stage === "awaiting_captcha" || stage === "native_captcha"
                        ? 3
                        : st === "processing" || st === "reconciling"
                          ? 3
                          : st === "allocating_card"
                            ? 2
                            : 1;
                  const steps = [
                    { n: 1, label: "核验卡密" },
                    { n: 2, label: "匹配通道" },
                    { n: 3, label: st === "awaiting_captcha" ? "等待验证" : "开通订阅" },
                    { n: 4, label: st === "failed" ? "已释放" : "开通完成" },
                  ];
                  return (
                    <div className="space-y-2">
                      <div className="grid grid-cols-4 gap-2">
                        {steps.map((item) => {
                          const done = st === "succeeded" || item.n < activeStep;
                          const current = st !== "succeeded" && st !== "failed" && item.n === activeStep;
                          const failedStep = st === "failed" && item.n === 4;
                          return (
                            <div key={item.n} className="space-y-1">
                              <div
                                className={`h-1.5 rounded-full transition-all ${
                                  failedStep
                                    ? "bg-red-400"
                                    : done
                                      ? "bg-emerald-400"
                                      : current
                                        ? "bg-amber-400 animate-pulse"
                                        : "bg-white/10"
                                }`}
                              />
                              <div
                                className={`text-[10px] font-medium truncate ${
                                  failedStep
                                    ? "text-red-300"
                                    : done
                                      ? "text-emerald-300"
                                      : current
                                        ? "text-amber-200"
                                        : "text-zinc-500"
                                }`}
                              >
                                {item.n}. {item.label}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                      {st !== "succeeded" && st !== "failed" && (
                        <div className="text-[11px] font-mono text-zinc-400 flex items-center justify-between">
                          <span>系统正在实时追踪进度（刷新页面不会丢失）</span>
                          <span>已耗时 {elapsedSecs}s</span>
                        </div>
                      )}
                    </div>
                  );
                })()}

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
                    <div className="text-zinc-400">订阅档位</div>
                    <div className="text-zinc-100 font-mono mt-0.5">
                      {activeOrder.product_title || activeOrder.plan_type}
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
                    {getCredentialMeta(activeOrder.service_code).successHint}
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
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-sm font-semibold text-amber-100">
                    <BookOpen className="h-4 w-4 text-amber-400" />
                    {t.guideTitle}
                  </div>
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono bg-amber-500/15 border border-amber-500/30 text-amber-300">
                    {credMeta.serviceName}
                  </span>
                </div>
                <p className="text-xs text-zinc-400 mt-0.5">{t.guideSub}</p>
              </div>

              <div className="space-y-3 text-xs">
                <div className="flex gap-2.5">
                  <span className="h-5 w-5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 font-mono text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    01
                  </span>
                  <div>
                    <div className="font-semibold text-zinc-100">准备目标账号</div>
                    <p className="text-zinc-400 mt-0.5 leading-relaxed">
                      {credMeta.step1}
                    </p>
                  </div>
                </div>

                <div className="flex gap-2.5">
                  <span className="h-5 w-5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 font-mono text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    02
                  </span>
                  <div>
                    <div className="font-semibold text-zinc-100">获取登录凭据</div>
                    <p className="text-zinc-400 mt-0.5 leading-relaxed">
                      {credMeta.step2}
                    </p>
                    {credMeta.step2Links && credMeta.step2Links.length > 0 && (
                      <div className="flex flex-col gap-1 mt-1">
                        {credMeta.step2Links.map((lk) => (
                          <a
                            key={lk.href}
                            href={lk.href}
                            target="_blank"
                            rel="noopener noreferrer"
                            className={`inline-flex items-center gap-1 hover:underline font-mono text-[11px] ${
                              lk.tone === "emerald" ? "text-emerald-300" : "text-amber-300"
                            }`}
                          >
                            {lk.label}
                            <ExternalLink className="h-3 w-3" />
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex gap-2.5">
                  <span className="h-5 w-5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-300 font-mono text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                    03
                  </span>
                  <div>
                    <div className="font-semibold text-zinc-100">提交并查看进度</div>
                    <p className="text-zinc-400 mt-0.5 leading-relaxed">
                      粘贴卡密自动匹配档位，填入凭据点击充值；如弹出人机验证，按页面提示完成即可。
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
        </motion.div>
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
      <PromoEligibilityModal
        open={promoOpen}
        onClose={() => setPromoOpen(false)}
        defaultProduct={normalizeServiceFamily(selectedPlan?.service_code) === "grok" ? "grok" : "gpt"}
        initialCredential={sessionText}
        onUseCredential={(cred, prod) => {
          setSessionText(cred);
          const fam = prod === "grok" ? "grok" : "gpt";
          if (serviceFamilies.includes(fam)) {
            setSelectedService(fam);
            const firstInFam = plans.find((p) => normalizeServiceFamily(p.service_code) === fam);
            if (firstInFam) setSelectedProductId(firstInFam.product_id);
          }
          toast.success("已将凭据填入激活表单");
        }}
      />
      <FloatingSupportWidget />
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
