import { test } from 'node:test';
import assert from 'node:assert/strict';
import { demoLedger, demoLeaders, queryLedger, rankLeaders } from '../lib/starter/showcase';

test('表格搜索和类型、状态筛选可组合', () => {
  const sample = demoLedger[0];
  const result = queryLedger(demoLedger, { query:sample.order_no, type:sample.type, status:sample.status });
  assert.equal(result.length, 1);
  assert.equal(result[0].id, sample.id);
  assert.equal(queryLedger(demoLedger, { query:'没有这个编号' }).length, 0);
});
test('积分排序使用数值且不修改原始顺序', () => {
  const before = demoLedger.map(row => row.id);
  const sorted = queryLedger(demoLedger, { sort:'amount', direction:'desc' });
  assert.ok(sorted.every((row, i) => i === 0 || Number(sorted[i - 1].amount) >= Number(row.amount)));
  assert.deepEqual(demoLedger.map(row => row.id), before);
});
test('时间范围按示例记录的参考时点筛选', () => {
  const latest = Math.max(...demoLedger.map(row => Date.parse(row.created_at)));
  const filtered = queryLedger(demoLedger, { days:7 });
  assert.ok(filtered.length > 0 && filtered.length < demoLedger.length);
  assert.ok(filtered.every(row => latest - Date.parse(row.created_at) < 7 * 86400000));
});
test('榜单按积分降序，数值相同则按用户ID稳定排序', () => {
  const ranked = rankLeaders([
    { user_id:3, username:'C', avatar_url:'', available_balance:'20' },
    { user_id:2, username:'B', avatar_url:'', available_balance:'100' },
    { user_id:1, username:'A', avatar_url:'', available_balance:'20' },
  ]);
  assert.deepEqual(ranked.map(row => row.user_id), [2, 1, 3]);
  assert.deepEqual(ranked.map(row => row.rank), [1, 2, 3]);
});
test('完整榜单包含当前演示用户且至少三页', () => {
  const ranked = rankLeaders(demoLeaders);
  assert.ok(ranked.length >= 60);
  assert.equal(ranked.filter(row => row.user_id === 28).length, 1);
});
