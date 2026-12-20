'use client';

import { useCallback, useMemo, useState } from 'react';
import { CircleHelp, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { LeaderboardPodium } from '@/components/credit/leaderboard/leaderboard-podium';
import { LeaderboardTable } from '@/components/credit/leaderboard/leaderboard-table';
import { demoLeaders, rankLeaders } from '@/lib/starter/showcase';
import { useWorkspace } from '@/contexts/workspace-context';
import { toast } from 'sonner';

export function Leaderboard() {
  const { data } = useWorkspace();
  const [limit, setLimit] = useState(20);
  const [revision, setRevision] = useState(0);
  const all = useMemo(() => rankLeaders(demoLeaders.map(entry => entry.user_id === 28 ? {...entry, username:data.name} : entry)), [data.name]);
  const me = all.find(entry => entry.user_id === 28)!;
  const loadMore = useCallback(() => setLimit(old => Math.min(old + 20, demoLeaders.length)), []);
  return <div className="py-6 space-y-10">
    <div className="flex items-center justify-between gap-2"><h1 className="text-2xl font-semibold tracking-tight">全局排行榜</h1><div className="flex items-center gap-2">
      <Dialog><DialogTrigger asChild><Button variant="ghost" size="sm" className="h-8 gap-1.5 text-muted-foreground"><CircleHelp className="size-4" />规则</Button></DialogTrigger><DialogContent><DialogHeader><DialogTitle>排行榜如何运作</DialogTitle><DialogDescription>当前展示 60 位本地示例用户。</DialogDescription></DialogHeader><div className="space-y-3 text-sm text-muted-foreground"><p>沿用 Credit 原版的前三名领奖台、积分背景条和虚拟滚动榜单，按可用积分从高到低排列。</p><p>“我的位置”置顶展示当前演示用户，完整榜单保留真实名次。向下滚动或点击“加载更多”继续查看。</p></div></DialogContent></Dialog>
      <Button variant="ghost" size="icon" className="size-8 text-muted-foreground" aria-label="刷新排行榜" onClick={() => { setLimit(20); setRevision(old => old + 1); toast.success('示例榜单已刷新'); }}><RefreshCw className="size-4" /></Button>
    </div></div>
    <LeaderboardPodium items={all.slice(0,3)} />
    <section><div className="flex items-center justify-between gap-3 mb-4"><h2 className="font-semibold">完整榜单</h2><Badge variant="secondary" className="font-normal">{all.length} 位示例用户</Badge></div>
      <LeaderboardTable key={revision} items={all.slice(0,limit)} currentUserId={me.user_id} currentUserEntry={me} currentUserRank={me.rank} onLoadMore={loadMore} hasMore={limit < all.length} startRank={1} />
      <div className="mt-4 flex justify-between items-center gap-3"><span className="text-xs text-muted-foreground">已载入 {Math.min(limit,all.length)} / {all.length} 位</span><Button variant="ghost" size="sm" onClick={loadMore} disabled={limit >= all.length} className="text-xs">{limit < all.length ? '加载更多' : '已加载全部'}</Button></div>
    </section>
  </div>;
}
