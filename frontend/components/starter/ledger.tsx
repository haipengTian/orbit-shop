'use client';

import { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ChevronLeft, ChevronRight, Eye, Search, X } from 'lucide-react';
import { DataTableFrame, DataTableActionCell } from '@/components/credit/data-table-frame';
import { TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { formatDateTime } from '@/lib/utils';
import { demoLedger, queryLedger, ledgerTypes, ledgerStatuses, type LedgerEntry, type LedgerType, type LedgerStatus } from '@/lib/starter/showcase';

const tabClass = 'data-[state=active]:bg-transparent data-[state=active]:shadow-none data-[state=active]:border-b-2 data-[state=active]:border-indigo-500 bg-transparent rounded-none border-0 border-b-2 border-transparent px-0 text-sm font-bold text-muted-foreground data-[state=active]:text-indigo-500 -mb-[2px] relative hover:text-foreground transition-colors flex-none';
const cell = 'text-[11px] font-medium whitespace-nowrap py-1';

export function Ledger() {
  const [query, setQuery] = useState('');
  const [type, setType] = useState<LedgerType | 'all'>('all');
  const [status, setStatus] = useState<LedgerStatus | 'all'>('all');
  const [days, setDays] = useState('all');
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(15);
  const [sort, setSort] = useState<'amount' | 'created_at'>('created_at');
  const [direction, setDirection] = useState<'asc' | 'desc'>('desc');
  const [detail, setDetail] = useState<LedgerEntry | null>(null);
  const rows = useMemo(() => queryLedger(demoLedger, { query, type, status, days:days === 'all' ? undefined : Number(days), sort, direction }), [query,type,status,days,sort,direction]);
  const pages = Math.max(1, Math.ceil(rows.length / pageSize));
  const currentPage = Math.min(page, pages);
  const visible = rows.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  const reset = () => { setQuery(''); setType('all'); setStatus('all'); setDays('all'); setPage(1); };
  const sortBy = (key: typeof sort) => { setSort(key); setDirection(key === sort && direction === 'desc' ? 'asc' : 'desc'); setPage(1); };
  const SortIcon = direction === 'asc' ? ArrowUp : ArrowDown;

  return <div className="py-6 space-y-6">
    <div className="flex flex-wrap items-center justify-between gap-2"><h1 className="text-2xl font-semibold tracking-tight">数据表格</h1><Badge variant="secondary" className="font-normal">64 条示例记录</Badge></div>
    <Tabs value={type} onValueChange={value => { setType(value as typeof type); setPage(1); }}>
      <TabsList className="flex p-0 gap-4 rounded-none w-full bg-transparent justify-start border-b border-border overflow-x-auto overflow-y-hidden">
        {(['all','receive','payment','community','online'] as const).map(value => <TabsTrigger key={value} value={value} className={tabClass}>{value === 'all' ? '所有活动' : ledgerTypes[value].label}</TabsTrigger>)}
      </TabsList>
    </Tabs>
    <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
      <div className="relative w-full sm:w-64"><Search className="absolute left-2.5 top-2.5 size-3.5 text-muted-foreground" /><Input aria-label="搜索活动记录" placeholder="搜索名称、编号、用户或应用" className="h-8 pl-8 text-xs" value={query} onChange={e => { setQuery(e.target.value); setPage(1); }} /></div>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={status} onValueChange={value => { setStatus(value as typeof status); setPage(1); }}><SelectTrigger aria-label="活动状态" className="h-8! w-[116px] text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">全部状态</SelectItem>{Object.entries(ledgerStatuses).map(([value, config]) => <SelectItem key={value} value={value}>{config.label}</SelectItem>)}</SelectContent></Select>
        <Select value={days} onValueChange={value => { setDays(value); setPage(1); }}><SelectTrigger aria-label="记录时间范围" className="h-8! w-[144px] text-xs"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">全部示例时间</SelectItem><SelectItem value="7">示例最近 7 天</SelectItem><SelectItem value="30">示例最近 30 天</SelectItem></SelectContent></Select>
        {(query || type !== 'all' || status !== 'all' || days !== 'all') && <Button size="sm" variant="ghost" onClick={reset} className="h-8 text-xs"><X className="size-3" />清除筛选</Button>}
      </div>
    </div>
    <DataTableFrame minWidthClassName="min-w-[1500px]" scrollClassName="h-[580px]">
      <caption className="sr-only">活动记录示例</caption>
      <TableHeader className="sticky top-0 z-30 bg-background"><TableRow className="border-b border-dashed hover:bg-transparent">
        <TableHead className="whitespace-nowrap w-[120px]">名称</TableHead>
        <TableHead className="whitespace-nowrap text-center min-w-[76px]" aria-sort={sort === 'amount' ? direction === 'asc' ? 'ascending' : 'descending' : 'none'}><button className="inline-flex items-center gap-1 cursor-pointer" onClick={() => sortBy('amount')}>积分{sort === 'amount' ? <SortIcon className="size-3" /> : <ArrowDown className="size-3 opacity-30" />}</button></TableHead>
        <TableHead className="whitespace-nowrap text-center min-w-[70px]">类型</TableHead>
        <TableHead className="whitespace-nowrap text-center min-w-[84px]">状态</TableHead>
        <TableHead className="whitespace-nowrap text-center min-w-[80px]">积分动向</TableHead>
        <TableHead className="whitespace-nowrap text-center min-w-[80px]">应用名</TableHead>
        <TableHead className="whitespace-nowrap text-left min-w-[140px]">编号</TableHead>
        <TableHead className="whitespace-nowrap text-left min-w-[120px]">业务单号</TableHead>
        <TableHead className="whitespace-nowrap text-left w-[140px]" aria-sort={sort === 'created_at' ? direction === 'asc' ? 'ascending' : 'descending' : 'none'}><button className="inline-flex items-center gap-1 cursor-pointer" onClick={() => sortBy('created_at')}>创建时间{sort === 'created_at' && <SortIcon className="size-3" />}</button></TableHead>
        <TableHead className="whitespace-nowrap text-left w-[140px]">交易时间</TableHead>
        <TableHead className="whitespace-nowrap text-left w-[140px]">订单过期时间</TableHead>
        <TableHead className="whitespace-nowrap text-left min-w-[100px]">备注</TableHead>
        <TableHead className="sticky right-0 whitespace-nowrap text-center bg-background shadow-[-4px_0_8px_-2px_rgba(0,0,0,0.1)] w-[80px] z-40">操作</TableHead>
      </TableRow></TableHeader>
      <TableBody key={`${query}-${type}-${status}-${days}-${currentPage}-${sort}-${direction}`} className="animate-in fade-in duration-200">
        {visible.map(row => <TableRow key={row.id} className="h-9 border-dashed group hover:bg-muted/50 data-[state=selected]:bg-muted">
          <TableCell className={cell}>{row.order_name}</TableCell>
          <TableCell className={`${cell} text-center`}><span className="text-xs font-semibold tabular-nums">{Number(row.amount).toFixed(2)}</span></TableCell>
          <TableCell className={`${cell} text-center`}><Badge variant="secondary" className={`text-[10px] px-1 ${ledgerTypes[row.type].color}`}>{ledgerTypes[row.type].label}</Badge></TableCell>
          <TableCell className={`${cell} text-center`}><Badge variant="secondary" className={`text-[10px] px-1 ${ledgerStatuses[row.status].color}`}>{ledgerStatuses[row.status].label}</Badge></TableCell>
          <TableCell className={`${cell} text-center`}><div className="flex items-center justify-center gap-1" title={`${row.payer_username} → ${row.payee_username}`} aria-label={`${row.payer_username} 转给 ${row.payee_username}`}><Avatar className="size-4"><AvatarFallback className="text-[9px] bg-primary text-primary-foreground">{row.payer_username.slice(0,1).toUpperCase()}</AvatarFallback></Avatar><span className="text-xs font-bold">⭢</span><Avatar className="size-4"><AvatarFallback className="text-[9px] bg-primary text-primary-foreground">{row.payee_username.slice(0,1).toUpperCase()}</AvatarFallback></Avatar></div></TableCell>
          <TableCell className={`${cell} text-center`}>{row.app_name}</TableCell>
          <TableCell className={`${cell} font-mono`}>{row.order_no}</TableCell>
          <TableCell className={`${cell} font-mono`}>{row.merchant_order_no}</TableCell>
          <TableCell className={cell}>{formatDateTime(row.created_at)}</TableCell>
          <TableCell className={cell}>{row.trade_time ? formatDateTime(row.trade_time) : '-'}</TableCell>
          <TableCell className={cell}>{formatDateTime(row.expires_at)}</TableCell>
          <TableCell className={cell}>{row.remark}</TableCell>
          <DataTableActionCell><Button variant="ghost" size="icon" className="size-7" aria-label={`查看 ${row.order_no} 详情`} onClick={() => setDetail(row)}><Eye className="size-3.5" /></Button></DataTableActionCell>
        </TableRow>)}
        {!visible.length && <TableRow><TableCell colSpan={13} className="h-40 text-left px-6 text-sm text-muted-foreground">没有匹配的活动记录。<Button variant="link" className="text-xs" onClick={reset}>清除筛选</Button></TableCell></TableRow>}
      </TableBody>
    </DataTableFrame>
    <div className="flex flex-wrap justify-between items-center gap-3 text-xs text-muted-foreground">
      <span>共 {rows.length} 条{rows.length > 0 && `，显示 ${(currentPage - 1) * pageSize + 1}–${Math.min(currentPage * pageSize, rows.length)} 条`}</span>
      <div className="flex items-center gap-2"><Select value={String(pageSize)} onValueChange={value => { setPageSize(Number(value)); setPage(1); }}><SelectTrigger aria-label="每页条数" className="h-8! w-28 text-xs"><SelectValue /></SelectTrigger><SelectContent>{[15,30,60].map(value => <SelectItem key={value} value={String(value)}>{value} 条 / 页</SelectItem>)}</SelectContent></Select><Button aria-label="上一页" variant="outline" size="icon" className="size-8" disabled={currentPage === 1} onClick={() => setPage(currentPage - 1)}><ChevronLeft className="size-3.5" /></Button><span className="min-w-12 text-center tabular-nums">{currentPage} / {pages}</span><Button aria-label="下一页" variant="outline" size="icon" className="size-8" disabled={currentPage >= pages} onClick={() => setPage(currentPage + 1)}><ChevronRight className="size-3.5" /></Button></div>
    </div>
    <Dialog open={!!detail} onOpenChange={open => { if (!open) setDetail(null); }}><DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto"><DialogHeader><DialogTitle>{detail?.order_name}</DialogTitle><DialogDescription>示例活动详情</DialogDescription></DialogHeader>{detail && <dl className="text-sm divide-y divide-border/60">{[
      ['活动编号',detail.order_no],['业务单号',detail.merchant_order_no],['积分',`${detail.amount} LDC`],['类型',ledgerTypes[detail.type].label],['状态',ledgerStatuses[detail.status].label],['消费方',detail.payer_username],['服务方',detail.payee_username],['应用',detail.app_name],['创建时间',formatDateTime(detail.created_at)],['备注',detail.remark],
    ].map(([label,value]) => <div key={label} className="flex justify-between gap-6 py-2.5"><dt className="shrink-0 text-muted-foreground">{label}</dt><dd className="text-right break-all">{value}</dd></div>)}</dl>}</DialogContent></Dialog>
  </div>;
}
