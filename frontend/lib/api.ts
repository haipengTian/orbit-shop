export interface ApiEnvelope<T> {
  code: number;
  msg: string;
  data: T;
}

export class ApiError extends Error {
  status: number;
  code: number;

  constructor(message: string, status: number, code: number) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(path, {
    ...options,
    headers,
    credentials: "include",
    cache: "no-store",
  });

  let json: ApiEnvelope<T> | null = null;
  try {
    json = (await res.json()) as ApiEnvelope<T>;
  } catch {
    throw new ApiError(`请求失败 (HTTP ${res.status})`, res.status, res.status);
  }

  if (!res.ok || !json || json.code !== 0) {
    throw new ApiError(
      json?.msg || `请求失败 (HTTP ${res.status})`,
      res.status,
      json?.code ?? res.status
    );
  }

  return json.data;
}

export interface Product {
  id: number;
  slug: string;
  title: string;
  subtitle: string;
  category: string;
  badge_text: string;
  accent_color: string;
  plan_badge: string;
  upstream_provider?: string; // orbitcard | zovocard | auto
  fulfillment_type?: string;  // subscription | proxy_ip
  service_code: string;
  plan_type: string;
  payment_region: string;
  payment_currency?: string;
  seat_configuration: string;
  proxy_plan_key?: string;
  proxy_isp_type?: number;
  proxy_days?: number;
  no_auto_card_switch?: boolean;
  price_cny: string;
  agent_price_cny?: string;
  cost_cny?: string;
  original_price_cny: string;
  card_mode: string;
  orbit_product_code: string;
  zovo_product_code?: string;
  initial_card_amount: string;
  required_card_balance: string;
  single_use_card: boolean;
  card_max_usage: number;
  auto_recharge_card: boolean;
  min_recharge_amount: string;
  reuse_account_card: boolean;
  max_service_fee: string;
  stock_mode: string;
  cdk_prefix: string;
  sold_count: number;
  stock?: number;
  available_stock?: number;
  detail_markdown: string;
  notice_markdown: string;
  support_markdown: string;
  show_in_redeem: boolean;
  is_hot?: boolean;
  enabled: boolean;
  sort_order: number;
}

export interface PublicSiteConfig {
  site_name: string;
  announcement_enabled: boolean;
  announcement_text: string;
  announcement_tone: "info" | "promo" | "warning";
  support_enabled: boolean;
  support_title: string;
  support_hours: string;
  support_wechat: string;
  support_telegram: string;
  support_qq: string;
  support_email: string;
  support_qr_url: string;
  support_note: string;
  terms_markdown: string;
  refund_policy_markdown: string;
}

export interface ShopOrder {
  id: number;
  order_no: string;
  product_id: number;
  product_title: string;
  quantity: number;
  unit_price: string;
  total_amount: string;
  unit_cost_cny?: string;
  total_cost_cny?: string;
  coupon_code?: string;
  discount_amount?: string;
  agent_id?: number;
  agent_name?: string;
  buyer_email: string;
  payment_provider: string;
  payment_channel: string;
  gateway_trade_no: string;
  status: string;
  pay_url?: string;
  qr_code?: string;
  paid_at?: string | null;
  delivered_at?: string | null;
  refunded_at?: string | null;
  refund_reason?: string;
  expires_at: string;
  created_at: string;
}

export interface ProxyOrderItem {
  id: number;
  shop_order_id: number;
  order_no: string;
  buyer_email: string;
  zovo_proxy_id: number;
  plan_key: string;
  isp_location_cn: string;
  isp_location: string;
  days: number;
  ip: string;
  direct_ip: string;
  expire_time: string;
  status: string;
}

export interface RedemptionOrder {
  id: number;
  upstream_provider?: string;
  client_order_no: string;
  idempotency_key: string;
  cdk_code: string;
  product_id: number;
  product_title: string;
  service_code: string;
  plan_type: string;
  payment_region: string;
  orbit_card_id: number;
  card_recharged_amount?: string;
  orbit_task_no: string;
  zovo_order_id?: number;
  captcha_kind?: string;
  captcha_expires_at?: string | null;
  target_email: string;
  status: string;
  upstream_status: string;
  task_status: string;
  stage: string;
  subscription_succeeded: boolean | null;
  subscription_cancelled: boolean | null;
  service_fee: string;
  fee_status: string;
  billing_policy: string;
  payment_amount: string;
  payment_currency: string;
  submission_outcome: string;
  error_code: string;
  error_message: string;
  completed_at?: string | null;
  created_at: string;
  updated_at: string;
}

export interface CaptchaChallenge {
  id: string;
  status: "pending" | "submitted" | string;
  url: string | null;
  expires_at: string;
}

export interface RedeemStatusResponse {
  order: RedemptionOrder;
  captcha?: CaptchaChallenge | null;
  retry_in_seconds?: number;
  redeem_token?: string;
}

export interface AgentProfile {
  id: number;
  name: string;
  tier_name: string;
  discount_percent: string;
  contact: string;
}

export interface AgentProduct {
  id: number;
  slug: string;
  title: string;
  subtitle: string;
  category: string;
  badge_text: string;
  accent_color: string;
  plan_badge: string;
  fulfillment_type: string;
  service_code: string;
  plan_type: string;
  retail_price_cny: string;
  agent_price_cny: string;
  pricing_mode: "fixed" | "discount";
  profit_cny: string;
  margin_percent: string;
  stock_mode: string;
  is_hot: boolean;
  sort_order: number;
  stock: number;
}
