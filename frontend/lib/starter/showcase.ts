export type LedgerType = 'receive' | 'payment' | 'community' | 'online';
export type LedgerStatus = 'success' | 'pending' | 'failed' | 'expired' | 'refund';
export interface LedgerEntry {
  id:string; order_name:string; amount:string; type:LedgerType; status:LedgerStatus;
  payer_username:string; payee_username:string; app_name:string; order_no:string;
  merchant_order_no:string; created_at:string; trade_time:string; expires_at:string; remark:string;
}
export interface LeaderboardEntry { user_id:number; username:string; avatar_url:string; available_balance:string }
export const ledgerTypes: Record<LedgerType, {label:string; color:string}> = {
  receive: { label:'积分收益', color:'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300' },
  payment: { label:'积分消耗', color:'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300' },
  community: { label:'社区划转', color:'bg-purple-100 text-purple-800 dark:bg-purple-900 dark:text-purple-300' },
  online: { label:'在线活动', color:'bg-teal-100 text-teal-800 dark:bg-teal-900 dark:text-teal-300' },
};
export const ledgerStatuses: Record<LedgerStatus, {label:string; color:string}> = {
  success: { label:'成功', color:'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-300' },
  pending: { label:'处理中', color:'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-300' },
  failed: { label:'失败', color:'bg-red-100 text-red-800 dark:bg-red-900 dark:text-red-300' },
  expired: { label:'已过期', color:'bg-muted/50 text-gray-800 dark:bg-gray-900 dark:text-gray-300' },
  refund: { label:'已退回', color:'bg-muted/50 text-gray-800 dark:bg-gray-900 dark:text-gray-300' },
};
const anchor = Date.UTC(2026, 9, 16, 6, 30);
const names = ['组件库订阅', '社区创作奖励', '主题资源包', '设计资源分享', '开源赞助', '年度会员', '活动积分发放', '图标资源包'];
const people = ['橘子汽水', '北海', '云间', 'pixelcraft', '林深', '向晚', 'mori', '小岛'];
export const demoLedger: LedgerEntry[] = Array.from({length:64}, (_, i) => {
  const date = anchor - i * 12 * 3600000;
  const status = (['success', 'success', 'pending', 'success', 'failed', 'expired', 'refund', 'success'] as const)[i % 8];
  return {
    id:`record-${i + 1}`, order_name:names[i % names.length], amount:((i * 137 + 2400) % 25000 / 100 + 12).toFixed(2),
    type:(['payment', 'receive', 'community', 'online'] as const)[i % 4], status,
    payer_username: i % 2 ? people[i % 8] : 'UI Starter', payee_username:i % 2 ? 'UI Starter' : people[(i + 3) % 8],
    app_name:['UI Studio', '社区集市', 'Creative Kit', '资源中心'][i % 4], order_no:`LDC202610${String(160000 - i).padStart(6, '0')}`,
    merchant_order_no:`DEMO-${String(i + 1).padStart(5, '0')}`, created_at:new Date(date).toISOString(),
    trade_time:['success','refund'].includes(status) ? new Date(date + 60000).toISOString() : '',
    expires_at:new Date(date + 1800000).toISOString(), remark:['月度订阅', '创作激励', '资源领取', '活动奖励'][i % 4],
  };
});
export function queryLedger(rows: LedgerEntry[], filters: {
  query?:string; type?:LedgerType | 'all'; status?:LedgerStatus | 'all'; days?:number;
  sort?:'created_at' | 'amount'; direction?:'asc' | 'desc';
} = {}) {
  const latest = Math.max(...rows.map(row => Date.parse(row.created_at)));
  const query = filters.query?.trim().toLowerCase() ?? '';
  const result = rows.filter(row =>
    (!filters.type || filters.type === 'all' || row.type === filters.type)
    && (!filters.status || filters.status === 'all' || row.status === filters.status)
    && (!filters.days || latest - Date.parse(row.created_at) < filters.days * 86400000)
    && [row.order_name, row.order_no, row.merchant_order_no, row.app_name, row.payer_username, row.payee_username].some(value => value.toLowerCase().includes(query)));
  const sign = filters.direction === 'asc' ? 1 : -1;
  return result.sort((a,b) => sign * (filters.sort === 'amount' ? Number(a.amount) - Number(b.amount) : Date.parse(a.created_at) - Date.parse(b.created_at)));
}
export const demoLeaders: LeaderboardEntry[] = Array.from({length:60}, (_, i) => ({
  user_id:i + 1, username:i === 27 ? 'UI Starter' : i < 8 ? people[i] : `${people[i % 8]}_${String(i + 1).padStart(2,'0')}`,
  avatar_url:'', available_balance:(i < 3 ? [168842.80, 142650, 128493.55][i] : 118000 - (i - 3) * 1650.75).toFixed(2),
}));
export function rankLeaders(items: LeaderboardEntry[]) {
  return [...items].sort((a,b) => Number(b.available_balance) - Number(a.available_balance) || a.user_id - b.user_id).map((item, i) => ({...item, rank:i + 1}));
}
