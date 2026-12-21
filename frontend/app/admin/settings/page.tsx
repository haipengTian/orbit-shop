"use client";

import { useEffect, useState, useCallback } from "react";
import { Save, Shield, KeyRound, FileText } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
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

export default function AdminSettingsPage() {
  const [configs, setConfigs] = useState<PaymentConfigItem[]>([]);
  const [logs, setLogs] = useState<AuditLogItem[]>([]);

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
      const [cfgRes, logRes] = await Promise.all([
        apiRequest<{ list: PaymentConfigItem[] }>("/api/v1/admin/payment-configs"),
        apiRequest<{ list: AuditLogItem[] }>("/api/v1/admin/audit-logs"),
      ]);
      const list = cfgRes.list || [];
      setConfigs(list);
      setLogs(logRes.list || []);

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
        title="支付渠道与安全设置"
        description="所有支付私钥均由服务端 AES-256-GCM 静态加密存储，前端脱敏展示；所有高敏操作均记入审计日志"
      />

      <Tabs defaultValue="payments" className="space-y-5">
        <TabsList className={CREDIT_TABS_LIST}>
          <TabsTrigger value="payments" className={CREDIT_TAB_TRIGGER}>
            支付网关配置 ({configs.length})
          </TabsTrigger>
          <TabsTrigger value="security" className={CREDIT_TAB_TRIGGER}>
            管理员密码
          </TabsTrigger>
          <TabsTrigger value="audit" className={CREDIT_TAB_TRIGGER}>
            安全审计日志 ({logs.length})
          </TabsTrigger>
        </TabsList>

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
