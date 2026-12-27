"use client";

import { useEffect, useState, useCallback } from "react";
import { RefreshCw, Search, ArrowLeftRight, ReceiptText, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { DataTableFrame } from "@/components/credit/data-table-frame";
import {
  AdminEmptyState,
  AdminPageHeader,
  CREDIT_TABS_LIST,
  CREDIT_TAB_TRIGGER,
  StatusBadge,
} from "@/components/admin/ui-kit";

interface TransactionRow {
  transaction_id?: string | number;
  transaction_no?: string;
  auth_id?: string;
  id?: string | number;
  card_id?: number;
  card_number_masked?: string;
  masked_card_number?: string;
  type?: string;
  transaction_type?: string;
  status?: string;
  auth_amount?: string;
  auth_currency?: string;
  settle_amount?: string;
  settle_currency?: string;
  amount?: string;
  currency?: string;
  billing_amount?: string;
  billing_currency?: string;
  merchant?: string;
  merchant_name?: string;
  mcc?: string;
  auth_time?: string;
  created_at?: string;
  authorized_at?: string;
}

function fmtAmount(v?: string): string {
  if (!v) return "-";
  const n = Number(v);
  return Number.isNaN(n) ? v : n.toFixed(2);
}

function fmtTime(iso?: string): string {
  if (!iso) return "-";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });
}

interface CardFlowRow {
  order_no?: string;
  amount?: string;
  fee_amount?: string;
  total_debit_amount?: string;
  credit_amount?: string;
  status?: string;
  processed_at?: string;
  created_at?: string;
}

export default function AdminTransactionsPage() {
  const [txList, setTxList] = useState<TransactionRow[]>([]);
  const [txPage, setTxPage] = useState(1);
  const [txCardId, setTxCardId] = useState("");
  const [txType, setTxType] = useState("all");
  const [txMerchant, setTxMerchant] = useState("");
  const [loadingTx, setLoadingTx] = useState(false);

  const [flowCardId, setFlowCardId] = useState("");
  const [flowType, setFlowType] = useState<"recharge" | "refund">("recharge");
  const [flowList, setFlowList] = useState<CardFlowRow[]>([]);
  const [loadingFlow, setLoadingFlow] = useState(false);

  const loadTransactions = useCallback(async () => {
    setLoadingTx(true);
    try {
      const qs = new URLSearchParams({ page: String(txPage), page_size: "20" });
      if (txCardId.trim()) qs.set("card_id", txCardId.trim());
      if (txType !== "all") qs.set("transaction_type", txType);
      if (txMerchant.trim()) qs.set("merchant", txMerchant.trim());
      const res = await apiRequest<{ list?: TransactionRow[] }>(
        `/api/v1/admin/orbit/transactions?${qs.toString()}`
      );
      setTxList(res.list || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "查询交易明细失败");
    } finally {
      setLoadingTx(false);
    }
  }, [txPage, txCardId, txType, txMerchant]);

  async function loadFlow() {
    if (!flowCardId.trim()) {
      toast.error("请输入要查询流水的卡 ID");
      return;
    }
    setLoadingFlow(true);
    try {
      const qs = new URLSearchParams({
        card_id: flowCardId.trim(),
        type: flowType,
        page: "1",
        page_size: "50",
      });
      const res = await apiRequest<{ list?: CardFlowRow[] }>(
        `/api/v1/admin/orbit/card-flow?${qs.toString()}`
      );
      setFlowList(res.list || []);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "查询卡流水失败");
    } finally {
      setLoadingFlow(false);
    }
  }

  useEffect(() => {
    loadTransactions();
  }, [loadTransactions]);

  return (
    <div className="space-y-6 pb-8">
      <AdminPageHeader
        title="交易明细与卡流水"
        description="实时检索 Orbitcard 上游消费授权/清算/退款/拒付交易记录，以及平台卡充值/退款账务流水"
      />

      <Tabs defaultValue="transactions" className="space-y-5">
        <TabsList className={CREDIT_TABS_LIST}>
          <TabsTrigger value="transactions" className={CREDIT_TAB_TRIGGER}>
            消费交易明细 (cardTransaction)
          </TabsTrigger>
          <TabsTrigger value="flow" className={CREDIT_TAB_TRIGGER}>
            平台卡充退流水 (getCardFlow)
          </TabsTrigger>
        </TabsList>

        <TabsContent value="transactions" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <Input
              placeholder="卡 ID（留空查全部）"
              value={txCardId}
              onChange={(e) => setTxCardId(e.target.value)}
              className="w-40 h-8 text-xs"
            />
            <Select value={txType} onValueChange={setTxType}>
              <SelectTrigger className="h-8! w-44 text-xs">
                <SelectValue placeholder="全部交易类型" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">全部交易类型</SelectItem>
                <SelectItem value="Authorization">Authorization (授权)</SelectItem>
                <SelectItem value="Settlement">Settlement (清算)</SelectItem>
                <SelectItem value="Refund">Refund (退款)</SelectItem>
                <SelectItem value="Reversal">Reversal (撤销)</SelectItem>
                <SelectItem value="Chargeback">Chargeback (拒付)</SelectItem>
              </SelectContent>
            </Select>
            <div className="relative w-full sm:w-56">
              <Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" />
              <Input
                placeholder="商户名称（如 OpenAI）"
                value={txMerchant}
                onChange={(e) => setTxMerchant(e.target.value)}
                className="h-8 pl-8 text-xs"
              />
            </div>
            <Button variant="outline" size="sm" className="h-8 text-xs" onClick={loadTransactions} disabled={loadingTx}>
              <RefreshCw className={`size-3.5 mr-1.5 ${loadingTx ? "animate-spin" : ""}`} />
              查询
            </Button>
          </div>

          <DataTableFrame>
            <TableHeader className="bg-muted/30">
              <TableRow className="border-b border-dashed hover:bg-transparent">
                <TableHead className="px-4 text-xs">交易 ID</TableHead>
                <TableHead className="px-4 text-xs">卡 ID / 卡号</TableHead>
                <TableHead className="px-4 text-xs">交易类型</TableHead>
                <TableHead className="px-4 text-xs">状态</TableHead>
                <TableHead className="px-4 text-xs">金额 / 币种</TableHead>
                <TableHead className="px-4 text-xs">商户 / MCC</TableHead>
                <TableHead className="px-4 text-xs">交易时间</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {txList.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7}>
                    <AdminEmptyState
                      icon={ArrowLeftRight}
                      title="暂无上游消费交易记录"
                      description="配置 ORBITCARD_API_KEY（需 transactions:read 权限）并产生卡消费后，此处将实时展示每一笔授权与清算明细。"
                    />
                  </TableCell>
                </TableRow>
              ) : (
                txList.map((tx, idx) => {
                  const maskedNo = tx.card_number_masked || tx.masked_card_number || "";
                  const txTypeLabel = tx.type || tx.transaction_type || "-";
                  const primaryAmt = tx.settle_amount || tx.amount || tx.billing_amount || tx.auth_amount;
                  const primaryCur = tx.settle_currency || tx.currency || tx.billing_currency || tx.auth_currency || "";
                  const showOrigAuth =
                    tx.auth_amount &&
                    tx.auth_currency &&
                    (tx.auth_currency !== primaryCur || fmtAmount(tx.auth_amount) !== fmtAmount(primaryAmt));
                  return (
                    <TableRow key={String(tx.transaction_id || tx.id || idx)} className="border-dashed hover:bg-muted/40">
                      <TableCell className="px-4 py-2.5 font-mono text-xs">
                        <div>{tx.transaction_id || tx.id || "-"}</div>
                        {tx.transaction_no && (
                          <div className="text-[10px] text-muted-foreground">{tx.transaction_no}</div>
                        )}
                      </TableCell>
                      <TableCell className="px-4 py-2.5 font-mono text-xs">
                        #{tx.card_id || "-"}
                        {maskedNo ? ` · ${maskedNo}` : ""}
                      </TableCell>
                      <TableCell className="px-4 py-2.5">
                        <Badge variant="outline" className="text-[11px] font-normal">
                          {txTypeLabel}
                        </Badge>
                      </TableCell>
                      <TableCell className="px-4 py-2.5">
                        <StatusBadge status={tx.status} />
                      </TableCell>
                      <TableCell className="px-4 py-2.5 font-mono text-xs tabular-nums">
                        <div className="font-semibold">
                          {primaryAmt ? `${fmtAmount(primaryAmt)} ${primaryCur}` : "-"}
                        </div>
                        {showOrigAuth && (
                          <div className="text-[10px] text-muted-foreground">
                            原币 {fmtAmount(tx.auth_amount)} {tx.auth_currency}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="px-4 py-2.5 text-xs">
                        <div>{tx.merchant_name || tx.merchant || "-"}</div>
                        {tx.mcc && <div className="text-[11px] text-muted-foreground">MCC {tx.mcc}</div>}
                      </TableCell>
                      <TableCell className="px-4 py-2.5 font-mono text-xs text-muted-foreground">
                        {fmtTime(tx.auth_time || tx.authorized_at || tx.created_at)}
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </DataTableFrame>

          <div className="flex justify-end items-center gap-1.5 text-xs text-muted-foreground">
            <Button
              variant="outline"
              size="icon"
              className="size-8"
              aria-label="上一页"
              disabled={txPage <= 1}
              onClick={() => setTxPage((p) => p - 1)}
            >
              <ChevronLeft className="size-3.5" />
            </Button>
            <span className="min-w-10 text-center tabular-nums">第 {txPage} 页</span>
            <Button
              variant="outline"
              size="icon"
              className="size-8"
              aria-label="下一页"
              disabled={txList.length < 20}
              onClick={() => setTxPage((p) => p + 1)}
            >
              <ChevronRight className="size-3.5" />
            </Button>
          </div>
        </TabsContent>

        <TabsContent value="flow" className="space-y-4">
          <div className="flex flex-wrap items-center gap-2.5">
            <Input
              placeholder="必填：平台卡 ID（如 42001）"
              value={flowCardId}
              onChange={(e) => setFlowCardId(e.target.value)}
              className="w-52 h-8 text-xs"
            />
            <Select value={flowType} onValueChange={(v) => setFlowType(v as "recharge" | "refund")}>
              <SelectTrigger className="h-8! w-40 text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="recharge">充值流水 (recharge)</SelectItem>
                <SelectItem value="refund">退款流水 (refund)</SelectItem>
              </SelectContent>
            </Select>
            <Button size="sm" className="h-8 text-xs" onClick={loadFlow} disabled={loadingFlow}>
              <Search className="size-3.5 mr-1.5" />
              查询流水
            </Button>
          </div>

          <DataTableFrame>
            <TableHeader className="bg-muted/30">
              <TableRow className="border-b border-dashed hover:bg-transparent">
                <TableHead className="px-4 text-xs">账务订单号</TableHead>
                <TableHead className="px-4 text-xs">本金金额</TableHead>
                <TableHead className="px-4 text-xs">手续费</TableHead>
                <TableHead className="px-4 text-xs">扣款 / 入账总额</TableHead>
                <TableHead className="px-4 text-xs">状态</TableHead>
                <TableHead className="px-4 text-xs">处理时间</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {flowList.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6}>
                    <AdminEmptyState
                      icon={ReceiptText}
                      title="请输入卡 ID 查询平台充退账单"
                      description="该接口返回 Orbitcard 平台账户的卡充值与退款订单流水（消费记录请切换至左侧「消费交易明细」标签页）。"
                    />
                  </TableCell>
                </TableRow>
              ) : (
                flowList.map((f, idx) => (
                  <TableRow key={f.order_no || idx} className="border-dashed hover:bg-muted/40">
                    <TableCell className="px-4 py-2.5 font-mono text-xs">{f.order_no || "-"}</TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs">{f.amount || "-"}</TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs">{f.fee_amount || "0.00"}</TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs font-semibold">
                      {f.total_debit_amount || f.credit_amount || "-"}
                    </TableCell>
                    <TableCell className="px-4 py-2.5">
                      <StatusBadge status={f.status} />
                    </TableCell>
                    <TableCell className="px-4 py-2.5 font-mono text-xs text-muted-foreground">
                      {f.processed_at || f.created_at || "-"}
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
