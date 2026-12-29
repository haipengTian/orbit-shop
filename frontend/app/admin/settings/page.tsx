"use client";

import { useEffect, useState, useCallback } from "react";
import { Save, Shield, KeyRound, FileText, Mail, Bell, Megaphone, Send } from "lucide-react";
import { toast } from "sonner";
import { apiRequest, PublicSiteConfig } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DataTableFrame } from "@/components/credit/data-table-frame";
import {
  AdminEmptyState,
  AdminPageHeader,
  CREDIT_TABS_LIST,
  CREDIT_TAB_TRIGGER,
} from "@/components/admin/ui-kit";

interface PaymentConfigItem {
  id: number;
  provider: string;
  display_name: string;
  enabled: boolean;
  configured: boolean;
  config_view: Record<string, string>;
}

interface AuditLogItem {
  id: number;
  actor_name: string;
  action: string;
  target_type: string;
  target_id: string;
  client_ip: string;
  detail_json: string;
  created_at: string;
}

interface SecretOpsConfig {
  smtp_enabled: boolean;
  smtp_host: string;
  smtp_port: number;
  smtp_username: string;
  smtp_password: string;
  smtp_from_name: string;
  smtp_from_email: string;
  smtp_use_tls: boolean;
  notify_enabled: boolean;
  telegram_bot_token: string;
  telegram_chat_id: string;
  webhook_url: string;
  notify_on_order_paid: boolean;
  notify_on_redeem_failed: boolean;
  notify_on_low_balance: boolean;
  low_balance_threshold_usd: number;
}

interface AdminSiteSettingsDTO {
  public: PublicSiteConfig;
  ops: SecretOpsConfig;
}

const defaultPublic: PublicSiteConfig = {
  site_name: "瓜皮发卡",
  announcement_enabled: false,
  announcement_text: "",
  announcement_tone: "info",
  support_enabled: true,
  support_title: "在线客服与售后支持",
  support_hours: "每日 09:00 - 23:30",
  support_wechat: "",
  support_telegram: "",
  support_qq: "",
  support_email: "",
  support_qr_url: "",
  support_note: "",
  terms_markdown: "",
  refund_policy_markdown: "",
};

const defaultOps: SecretOpsConfig = {
  smtp_enabled: false,
  smtp_host: "",
  smtp_port: 465,
  smtp_username: "",
  smtp_password: "",
  smtp_from_name: "瓜皮发卡",
  smtp_from_email: "",
  smtp_use_tls: true,
  notify_enabled: false,
  telegram_bot_token: "",
  telegram_chat_id: "",
  webhook_url: "",
  notify_on_order_paid: true,
  notify_on_redeem_failed: true,
  notify_on_low_balance: true,
  low_balance_threshold_usd: 20,
};

export default function AdminSettingsPage() {
  const [configs, setConfigs] = useState<PaymentConfigItem[]>([]);
  const [logs, setLogs] = useState<AuditLogItem[]>([]);

  const [sitePublic, setSitePublic] = useState<PublicSiteConfig>(defaultPublic);
  const [siteOps, setSiteOps] = useState<SecretOpsConfig>(defaultOps);
  const [savingSite, setSavingSite] = useState(false);
  const [testEmailTo, setTestEmailTo] = useState("");
  const [sendingTestEmail, setSendingTestEmail] = useState(false);
  const [sendingTestAlert, setSendingTestAlert] = useState(false);

  const [epay, setEpay] = useState({
    enabled: false,
    gateway_url: "",
    pid: "",
    key: "",
    enable_alipay: true,
    enable_wxpay: true,
  });
  const [alipay, setAlipay] = useState({ enabled: false, app_id: "", private_key_pem: "", alipay_public_pem: "" });
  const [mockEnabled, setMockEnabled] = useState(true);

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");

  const loadAll = useCallback(async () => {
    try {
      const [cfgRes, logRes, siteRes] = await Promise.all([
        apiRequest<{ list: PaymentConfigItem[] }>("/api/v1/admin/payment-configs"),
        apiRequest<{ list: AuditLogItem[] }>("/api/v1/admin/audit-logs"),
        apiRequest<AdminSiteSettingsDTO>("/api/v1/admin/site-settings"),
      ]);
      const list = cfgRes.list || [];
      setConfigs(list);
      setLogs(logRes.list || []);
      if (siteRes?.public) setSitePublic({ ...defaultPublic, ...siteRes.public });
      if (siteRes?.ops) setSiteOps({ ...defaultOps, ...siteRes.ops });

      const ep = list.find((i) => i.provider === "epay");
      if (ep) {
        setEpay({
          enabled: ep.enabled,
          gateway_url: ep.config_view?.gateway_url || "",
          pid: ep.config_view?.pid || "",
          key: ep.config_view?.key || "",
          enable_alipay: ep.config_view?.enable_alipay !== "false",
          enable_wxpay: ep.config_view?.enable_wxpay !== "false",
        });
      }
      const al = list.find((i) => i.provider === "alipay_f2f");
      if (al) {
        setAlipay({
          enabled: al.enabled,
          app_id: al.config_view?.app_id || "",
          private_key_pem: al.config_view?.private_key_pem || "",
          alipay_public_pem: al.config_view?.alipay_public_pem || "",
        });
      }
      const mk = list.find((i) => i.provider === "manual_mock");
      if (mk) setMockEnabled(mk.enabled);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "加载配置失败");
    }
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  async function saveSiteSettings(successMsg = "站点配置已保存") {
    setSavingSite(true);
    try {
      const updated = await apiRequest<AdminSiteSettingsDTO>("/api/v1/admin/site-settings", {
        method: "PUT",
        body: JSON.stringify({
          public: sitePublic,
          ops: {
            ...siteOps,
            smtp_port: Number(siteOps.smtp_port) || 465,
            low_balance_threshold_usd: Number(siteOps.low_balance_threshold_usd) || 20,
          },
        }),
      });
      if (updated?.public) setSitePublic({ ...defaultPublic, ...updated.public });
      if (updated?.ops) setSiteOps({ ...defaultOps, ...updated.ops });
      toast.success(successMsg);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存失败");
    } finally {
      setSavingSite(false);
    }
  }

  async function handleTestEmail() {
    if (!testEmailTo.trim()) {
      toast.error("请先填写测试收件邮箱");
      return;
    }
    setSendingTestEmail(true);
    try {
      await apiRequest("/api/v1/admin/site-settings/test-email", {
        method: "POST",
        body: JSON.stringify({ to_email: testEmailTo.trim() }),
      });
      toast.success(`测试邮件已发送至 ${testEmailTo.trim()}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "测试发信失败");
    } finally {
      setSendingTestEmail(false);
    }
  }

  async function handleTestAlert() {
    setSendingTestAlert(true);
    try {
      await apiRequest("/api/v1/admin/site-settings/test-alert", {
        method: "POST",
        body: JSON.stringify({}),
      });
      toast.success("测试告警已推送，请查收 Telegram / Webhook 群通知");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "测试告警失败");
    } finally {
      setSendingTestAlert(false);
    }
  }

  async function saveProvider(provider: string, enabled: boolean, config: Record<string, string>) {
    try {
      await apiRequest(`/api/v1/admin/payment-configs/${provider}`, {
        method: "PUT",
        body: JSON.stringify({ enabled, config }),
      });
      toast.success(`支付渠道 ${provider} 配置已加密保存`);
      loadAll();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "保存失败");
    }
  }

  async function handleChangePassword() {
    if (newPassword.length < 8) {
      toast.error("新密码长度不能少于 8 位");
      return;
    }
    try {
      await apiRequest("/api/v1/admin/auth/change-password", {
        method: "POST",
        body: JSON.stringify({ old_password: oldPassword, new_password: newPassword }),
      });
      toast.success("管理员密码已修改");
      setOldPassword("");
      setNewPassword("");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "修改失败");
    }
  }

  return (
    <div className="space-y-6 pb-8">
      <AdminPageHeader
        title="站点运营、支付与告警设置"
        description="统一配置公告与在线客服、SMTP 自动发卡邮件、Telegram/飞书告警通知及加密支付通道"
      />

      <Tabs defaultValue="site" className="space-y-5">
        <TabsList className={CREDIT_TABS_LIST}>
          <TabsTrigger value="site" className={CREDIT_TAB_TRIGGER}>
            站点与客服公告
          </TabsTrigger>
          <TabsTrigger value="smtp" className={CREDIT_TAB_TRIGGER}>
            发卡邮件 (SMTP)
          </TabsTrigger>
          <TabsTrigger value="alerts" className={CREDIT_TAB_TRIGGER}>
            实时告警通知
          </TabsTrigger>
          <TabsTrigger value="payments" className={CREDIT_TAB_TRIGGER}>
            支付网关 ({configs.length})
          </TabsTrigger>
          <TabsTrigger value="security" className={CREDIT_TAB_TRIGGER}>
            管理员密码
          </TabsTrigger>
          <TabsTrigger value="audit" className={CREDIT_TAB_TRIGGER}>
            审计日志 ({logs.length})
          </TabsTrigger>
        </TabsList>

        {/* 1. Public Announcement, Support Widget & Policies */}
        <TabsContent value="site" className="space-y-5">
          <div className="rounded-xl border border-border/70 p-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Megaphone className="size-4 text-primary" />
                <div>
                  <div className="text-sm font-semibold">全站顶部公告栏</div>
                  <p className="text-xs text-muted-foreground">用于发布促销优惠码、上游维护通知或节假日发货说明</p>
                </div>
              </div>
              <Switch
                checked={sitePublic.announcement_enabled}
                onCheckedChange={(v) => setSitePublic({ ...sitePublic, announcement_enabled: v })}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">公告视觉样式</Label>
                <Select
                  value={sitePublic.announcement_tone || "info"}
                  onValueChange={(v) =>
                    setSitePublic({ ...sitePublic, announcement_tone: v as "info" | "promo" | "warning" })
                  }
                >
                  <SelectTrigger className="w-full h-9 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="info">通知蓝 (Info)</SelectItem>
                    <SelectItem value="promo">促销绿 (Promo)</SelectItem>
                    <SelectItem value="warning">维护提醒黄 (Warning)</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5 sm:col-span-3">
                <Label className="text-xs">公告文案内容</Label>
                <Input
                  value={sitePublic.announcement_text}
                  onChange={(e) => setSitePublic({ ...sitePublic, announcement_text: e.target.value })}
                  placeholder="例如：新客限时福利！下单输入优惠码 GUAPI10 立减 ¥10，24 小时秒发卡密"
                />
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-border/70 p-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold">全站右下角悬浮客服组件</div>
                <p className="text-xs text-muted-foreground">
                  在商城首页、下单页、查单页与 CDK 激活台常驻展示，显著提升买家信任感与售后响应效率
                </p>
              </div>
              <Switch
                checked={sitePublic.support_enabled}
                onCheckedChange={(v) => setSitePublic({ ...sitePublic, support_enabled: v })}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">站点名称</Label>
                <Input
                  value={sitePublic.site_name}
                  onChange={(e) => setSitePublic({ ...sitePublic, site_name: e.target.value })}
                  placeholder="瓜皮发卡"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">客服弹窗标题</Label>
                <Input
                  value={sitePublic.support_title}
                  onChange={(e) => setSitePublic({ ...sitePublic, support_title: e.target.value })}
                  placeholder="在线客服与售后支持"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">服务时间说明</Label>
                <Input
                  value={sitePublic.support_hours}
                  onChange={(e) => setSitePublic({ ...sitePublic, support_hours: e.target.value })}
                  placeholder="每日 09:00 - 23:30"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">客服微信号（一键复制）</Label>
                <Input
                  value={sitePublic.support_wechat}
                  onChange={(e) => setSitePublic({ ...sitePublic, support_wechat: e.target.value })}
                  placeholder="如：guapi_support"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Telegram 账号或群链接</Label>
                <Input
                  value={sitePublic.support_telegram}
                  onChange={(e) => setSitePublic({ ...sitePublic, support_telegram: e.target.value })}
                  placeholder="@guapi_bot 或 https://t.me/..."
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">QQ 号 / 售后群号</Label>
                <Input
                  value={sitePublic.support_qq}
                  onChange={(e) => setSitePublic({ ...sitePublic, support_qq: e.target.value })}
                  placeholder="可选"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">售后邮箱</Label>
                <Input
                  value={sitePublic.support_email}
                  onChange={(e) => setSitePublic({ ...sitePublic, support_email: e.target.value })}
                  placeholder="support@thpvip.com"
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">微信/TG 客服二维码图片 URL（可选）</Label>
                <Input
                  value={sitePublic.support_qr_url}
                  onChange={(e) => setSitePublic({ ...sitePublic, support_qr_url: e.target.value })}
                  placeholder="https://... (留空不展示二维码)"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">客服提示语</Label>
              <Textarea
                rows={2}
                value={sitePublic.support_note}
                onChange={(e) => setSitePublic({ ...sitePublic, support_note: e.target.value })}
              />
            </div>
          </div>

          <div className="rounded-xl border border-border/70 p-5 space-y-4">
            <div className="text-sm font-semibold">页脚服务条款与售后退款政策</div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label className="text-xs">购前须知与服务条款（支持基础换行与加粗）</Label>
                <Textarea
                  rows={6}
                  className="text-xs"
                  value={sitePublic.terms_markdown}
                  onChange={(e) => setSitePublic({ ...sitePublic, terms_markdown: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">售后与退款政策</Label>
                <Textarea
                  rows={6}
                  className="text-xs"
                  value={sitePublic.refund_policy_markdown}
                  onChange={(e) => setSitePublic({ ...sitePublic, refund_policy_markdown: e.target.value })}
                />
              </div>
            </div>
            <Button size="sm" onClick={() => saveSiteSettings("站点公告与客服配置已保存")} disabled={savingSite}>
              <Save className="size-3.5 mr-1.5" />
              {savingSite ? "保存中..." : "保存站点与客服配置"}
            </Button>
          </div>
        </TabsContent>

        {/* 2. SMTP Delivery Email */}
        <TabsContent value="smtp" className="space-y-5">
          <div className="rounded-xl border border-border/70 p-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Mail className="size-4 text-primary" />
                <div>
                  <div className="text-sm font-semibold">SMTP 自动发卡邮件通知</div>
                  <p className="text-xs text-muted-foreground">
                    订单付款并交付完成后，自动将 CDK 卡密 + 一键激活链接（或家宽 IP）发送到买家下单邮箱，防止丢单
                  </p>
                </div>
              </div>
              <Switch
                checked={siteOps.smtp_enabled}
                onCheckedChange={(v) => setSiteOps({ ...siteOps, smtp_enabled: v })}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">SMTP 服务器 (Host)</Label>
                <Input
                  value={siteOps.smtp_host}
                  onChange={(e) => setSiteOps({ ...siteOps, smtp_host: e.target.value })}
                  placeholder="smtp.qq.com / smtp.resend.com / smtp.gmail.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">端口 (Port)</Label>
                <Input
                  type="number"
                  value={siteOps.smtp_port}
                  onChange={(e) => setSiteOps({ ...siteOps, smtp_port: Number(e.target.value) || 465 })}
                  placeholder="465 (SSL) 或 587 (STARTTLS)"
                />
              </div>
              <div className="flex items-end pb-1.5">
                <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                  <Switch
                    checked={siteOps.smtp_use_tls}
                    onCheckedChange={(v) => setSiteOps({ ...siteOps, smtp_use_tls: v })}
                  />
                  <span>启用 TLS / SSL 加密（推荐）</span>
                </label>
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">发信账号 (Username)</Label>
                <Input
                  value={siteOps.smtp_username}
                  onChange={(e) => setSiteOps({ ...siteOps, smtp_username: e.target.value })}
                  placeholder="noreply@yourdomain.com 或 resend"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">SMTP 授权码 / 密码 (AES 加密存储)</Label>
                <Input
                  value={siteOps.smtp_password}
                  onChange={(e) => setSiteOps({ ...siteOps, smtp_password: e.target.value })}
                  placeholder="保持 ****** 则不修改原密码"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">发件人邮箱 (From Email)</Label>
                <Input
                  value={siteOps.smtp_from_email}
                  onChange={(e) => setSiteOps({ ...siteOps, smtp_from_email: e.target.value })}
                  placeholder="noreply@thpvip.com（留空默认同账号）"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">发件人显示名</Label>
                <Input
                  value={siteOps.smtp_from_name}
                  onChange={(e) => setSiteOps({ ...siteOps, smtp_from_name: e.target.value })}
                  placeholder="瓜皮发卡"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-border/60">
              <Button size="sm" onClick={() => saveSiteSettings("SMTP 发信配置已加密保存")} disabled={savingSite}>
                <Save className="size-3.5 mr-1.5" />
                {savingSite ? "保存中..." : "加密保存 SMTP 配置"}
              </Button>
              <div className="flex items-center gap-2 ml-auto">
                <Input
                  value={testEmailTo}
                  onChange={(e) => setTestEmailTo(e.target.value)}
                  placeholder="输入测试收件邮箱..."
                  className="h-8 w-56 text-xs"
                />
                <Button
                  size="sm"
                  variant="outline"
                  className="h-8 text-xs"
                  onClick={handleTestEmail}
                  disabled={sendingTestEmail}
                >
                  <Send className="size-3.5 mr-1.5" />
                  {sendingTestEmail ? "发送中..." : "发送测试邮件"}
                </Button>
              </div>
            </div>
          </div>
        </TabsContent>

        {/* 3. Real-time Admin Alerts */}
        <TabsContent value="alerts" className="space-y-5">
          <div className="rounded-xl border border-border/70 p-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2">
                <Bell className="size-4 text-primary" />
                <div>
                  <div className="text-sm font-semibold">站长实时运营与风控告警</div>
                  <p className="text-xs text-muted-foreground">
                    支持 Telegram Bot 与飞书 / 企业微信 / 钉钉群机器人 Webhook，第一时间掌握收款到账、兑换失败与上游余额不足
                  </p>
                </div>
              </div>
              <Switch
                checked={siteOps.notify_enabled}
                onCheckedChange={(v) => setSiteOps({ ...siteOps, notify_enabled: v })}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">Telegram Bot Token（AES 加密存储）</Label>
                <Input
                  value={siteOps.telegram_bot_token}
                  onChange={(e) => setSiteOps({ ...siteOps, telegram_bot_token: e.target.value })}
                  placeholder="123456:ABC-DEF...（保持 ****** 不修改）"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">Telegram Chat ID</Label>
                <Input
                  value={siteOps.telegram_chat_id}
                  onChange={(e) => setSiteOps({ ...siteOps, telegram_chat_id: e.target.value })}
                  placeholder="你的个人 ID 或群组 -100..."
                />
              </div>
              <div className="space-y-1.5 sm:col-span-2">
                <Label className="text-xs">群机器人 Webhook URL（自动识别飞书 / 企微 / 钉钉，AES 加密存储）</Label>
                <Input
                  value={siteOps.webhook_url}
                  onChange={(e) => setSiteOps({ ...siteOps, webhook_url: e.target.value })}
                  placeholder="https://open.feishu.cn/open-apis/bot/v2/hook/... 或企微/钉钉 Webhook"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
                <div>
                  <div className="text-xs font-medium">新订单到账通知</div>
                  <div className="text-[11px] text-muted-foreground">每次付款成功自动推送</div>
                </div>
                <Switch
                  checked={siteOps.notify_on_order_paid}
                  onCheckedChange={(v) => setSiteOps({ ...siteOps, notify_on_order_paid: v })}
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
                <div>
                  <div className="text-xs font-medium">激活/充值失败告警</div>
                  <div className="text-[11px] text-muted-foreground">便于及时排查通道与风控</div>
                </div>
                <Switch
                  checked={siteOps.notify_on_redeem_failed}
                  onCheckedChange={(v) => setSiteOps({ ...siteOps, notify_on_redeem_failed: v })}
                />
              </div>
              <div className="flex items-center justify-between rounded-lg border px-3 py-2.5">
                <div>
                  <div className="text-xs font-medium">上游钱包低余额预警</div>
                  <div className="text-[11px] text-muted-foreground">每 15 分钟巡检，6 小时去重</div>
                </div>
                <Switch
                  checked={siteOps.notify_on_low_balance}
                  onCheckedChange={(v) => setSiteOps({ ...siteOps, notify_on_low_balance: v })}
                />
              </div>
            </div>

            <div className="max-w-xs space-y-1.5">
              <Label className="text-xs">上游余额告警阈值 (USD)</Label>
              <Input
                type="number"
                step="1"
                min={1}
                value={siteOps.low_balance_threshold_usd}
                onChange={(e) =>
                  setSiteOps({ ...siteOps, low_balance_threshold_usd: Number(e.target.value) || 20 })
                }
              />
            </div>

            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-border/60">
              <Button size="sm" onClick={() => saveSiteSettings("告警通知配置已加密保存")} disabled={savingSite}>
                <Save className="size-3.5 mr-1.5" />
                {savingSite ? "保存中..." : "加密保存告警配置"}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={handleTestAlert}
                disabled={sendingTestAlert}
              >
                <Send className="size-3.5 mr-1.5" />
                {sendingTestAlert ? "推送中..." : "发送测试告警"}
              </Button>
            </div>
          </div>
        </TabsContent>

        {/* 4. Payments */}
        <TabsContent value="payments" className="space-y-5">
          {/* Manual Mock */}
          <div className="rounded-xl border border-border/70 p-5 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-semibold">测试 / 人工确认模式 (manual_mock)</div>
              <p className="text-xs text-muted-foreground mt-0.5">
                开发联调或私域微信/支付宝收款后后台人工发货使用（正式上线建议关闭）
              </p>
            </div>
            <Switch
              checked={mockEnabled}
              onCheckedChange={(v) => {
                setMockEnabled(v);
                saveProvider("manual_mock", v, {});
              }}
            />
          </div>

          {/* Epay / PerPay */}
          <div className="rounded-xl border border-border/70 p-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold">易支付 V1 / 自托管 PerPay 协议 (epay)</div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  标准 MD5 签名校验，兼容彩虹易支付与自托管 PerPay（对接 PerPay 时请关闭下方微信通道，仅保留支付宝）
                </p>
              </div>
              <Switch checked={epay.enabled} onCheckedChange={(v) => setEpay({ ...epay, enabled: v })} />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">网关地址 (Gateway URL)</Label>
                <Input
                  value={epay.gateway_url}
                  onChange={(e) => setEpay({ ...epay, gateway_url: e.target.value })}
                  placeholder="https://pay.thpvip.com"
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">商户 ID (PID)</Label>
                <Input value={epay.pid} onChange={(e) => setEpay({ ...epay, pid: e.target.value })} placeholder="1001" />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">商户密钥 (KEY)</Label>
                <Input
                  value={epay.key}
                  onChange={(e) => setEpay({ ...epay, key: e.target.value })}
                  placeholder="保持脱敏串则不修改原密钥"
                />
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-6 pt-1 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <Switch
                  checked={epay.enable_alipay}
                  onCheckedChange={(v) => setEpay({ ...epay, enable_alipay: v })}
                />
                <span>开放支付宝</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer">
                <Switch
                  checked={epay.enable_wxpay}
                  onCheckedChange={(v) => setEpay({ ...epay, enable_wxpay: v })}
                />
                <span className="text-muted-foreground">开放微信支付（对接 PerPay 请关闭）</span>
              </label>
            </div>
            <Button
              size="sm"
              className="h-8 text-xs"
              onClick={() =>
                saveProvider("epay", epay.enabled, {
                  gateway_url: epay.gateway_url,
                  pid: epay.pid,
                  key: epay.key,
                  enable_alipay: epay.enable_alipay ? "true" : "false",
                  enable_wxpay: epay.enable_wxpay ? "true" : "false",
                })
              }
            >
              <Save className="size-3.5 mr-1.5" />
              加密保存易支付 / PerPay 配置
            </Button>
          </div>

          {/* Alipay F2F */}
          <div className="rounded-xl border border-border/70 p-5 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <div>
                <div className="text-sm font-semibold">支付宝当面付 · 官方直连 (alipay_f2f · RSA2)</div>
                <p className="text-xs text-muted-foreground mt-0.5">
                  资金直达本人支付宝账户，0.6% 官方费率，支持扫码即时异步回调
                </p>
              </div>
              <Switch checked={alipay.enabled} onCheckedChange={(v) => setAlipay({ ...alipay, enabled: v })} />
            </div>
            <div className="space-y-1.5 max-w-sm">
              <Label className="text-xs">支付宝应用 AppID</Label>
              <Input
                value={alipay.app_id}
                onChange={(e) => setAlipay({ ...alipay, app_id: e.target.value })}
                placeholder="2026..."
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label className="text-xs">应用私钥 (RSA2 PEM)</Label>
                <Textarea
                  rows={4}
                  className="font-mono text-xs"
                  value={alipay.private_key_pem}
                  onChange={(e) => setAlipay({ ...alipay, private_key_pem: e.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label className="text-xs">支付宝公钥 (RSA2 PEM)</Label>
                <Textarea
                  rows={4}
                  className="font-mono text-xs"
                  value={alipay.alipay_public_pem}
                  onChange={(e) => setAlipay({ ...alipay, alipay_public_pem: e.target.value })}
                />
              </div>
            </div>
            <Button
              size="sm"
              className="h-8 text-xs"
              onClick={() =>
                saveProvider("alipay_f2f", alipay.enabled, {
                  app_id: alipay.app_id,
                  private_key_pem: alipay.private_key_pem,
                  alipay_public_pem: alipay.alipay_public_pem,
                })
              }
            >
              <Save className="size-3.5 mr-1.5" />
              加密保存支付宝配置
            </Button>
          </div>
        </TabsContent>

        {/* 5. Admin Password */}
        <TabsContent value="security">
          <div className="rounded-xl border border-border/70 p-6 max-w-md space-y-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <KeyRound className="size-4 text-primary" />
              修改管理员密码
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">当前密码</Label>
              <Input type="password" value={oldPassword} onChange={(e) => setOldPassword(e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">新密码（至少 8 位）</Label>
              <Input type="password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} />
            </div>
            <Button size="sm" onClick={handleChangePassword}>
              <Shield className="size-3.5 mr-1.5" />
              更新密码
            </Button>
          </div>
        </TabsContent>

        {/* 6. Audit Logs */}
        <TabsContent value="audit">
          <DataTableFrame>
            <TableHeader className="bg-muted/30">
              <TableRow className="border-b border-dashed hover:bg-transparent">
                <TableHead className="px-4 text-xs">时间</TableHead>
                <TableHead className="px-4 text-xs">操作人</TableHead>
                <TableHead className="px-4 text-xs">动作</TableHead>
                <TableHead className="px-4 text-xs">目标</TableHead>
                <TableHead className="px-4 text-xs">来源 IP</TableHead>
                <TableHead className="px-4 text-xs">详情</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6}>
                    <AdminEmptyState icon={FileText} title="暂无安全审计记录" />
                  </TableCell>
                </TableRow>
              ) : (
                logs.map((l) => (
                  <TableRow key={l.id} className="border-dashed hover:bg-muted/40">
                    <TableCell className="px-4 py-2.5 text-xs text-muted-foreground font-mono">{l.created_at}</TableCell>
                    <TableCell className="px-4 py-2.5 text-xs font-medium">{l.actor_name}</TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs">{l.action}</TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs">
                      {l.target_type} #{l.target_id}
                    </TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs">{l.client_ip}</TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs text-muted-foreground max-w-xs truncate">
                      {l.detail_json}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </DataTableFrame>
        </TabsContent>
      </Tabs>
    </div>
  );
}
