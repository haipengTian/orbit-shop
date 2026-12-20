'use client';
import Link from 'next/link';
import { DataPanel } from '@/components/common/home/data-panel';
import { Card, CardHeader, CardTitle, CardContent, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { ArrowUpRight, Layers, Palette, Sparkles } from 'lucide-react';
import { useWorkspace } from '@/contexts/workspace-context';
export function Home() {
  const { data } = useWorkspace();
  return <div className="py-6 space-y-12">
    <section className="space-y-6"><div className="flex justify-between items-center pb-3 border-b"><h1 className="font-semibold">今天</h1><span className="text-xs text-muted-foreground">示例数据</span></div><DataPanel /></section>
    <section className="space-y-6"><h2 className="font-semibold pb-3 border-b">近期概览</h2><div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
      <Card className="bg-background border-0 shadow-none rounded-lg min-h-[200px] flex flex-col h-full"><CardHeader className="pb-2"><CardTitle className="text-sm font-medium">近期项目 <span className="ml-3 text-muted-foreground">{data.projects.length}</span></CardTitle></CardHeader><CardContent className="relative flex-1 -mt-4"><div className="divide-y divide-border/60">{data.projects.slice(0, 4).map(p => <Link key={p.id} href="/projects" className="flex items-center justify-between gap-3 rounded-md py-3 text-sm hover:bg-muted/50"><span className="truncate">{p.name}</span><span className="text-xs text-muted-foreground shrink-0">{p.total_items} 项内容</span></Link>)}{!data.projects.length && <p className="text-sm text-muted-foreground py-4">还没有项目，创建一个开始吧。</p>}</div></CardContent><CardFooter className="border-t h-8 flex justify-between"><span className="text-xs text-muted-foreground">保存在当前浏览器</span><Button asChild variant="link" className="h-4 px-0 text-xs text-blue-600"><Link href="/projects">查看全部</Link></Button></CardFooter></Card>
      <Card className="bg-background border-0 shadow-none rounded-lg min-h-[200px] flex flex-col h-full"><CardHeader className="pb-2"><CardTitle className="text-sm font-medium">开始构建</CardTitle></CardHeader><CardContent className="relative flex-1 -mt-4 space-y-1">{[
        { title:'组件与动效', text:'原版弹窗、卡片与 Floating Dock', href:'/components', icon:Layers },
        { title:'外观设置', text:'挑选适合产品的配色与明暗模式', href:'/settings/appearance', icon:Palette },
        { title:'使用文档', text:'查看来源、结构和扩展入口', href:'/docs/how-to-use', icon:Sparkles },
      ].map(item => <Link key={item.href} href={item.href} className="flex items-center gap-3 rounded-md p-2.5 transition-colors hover:bg-muted/50"><item.icon className="size-4 text-muted-foreground" /><div className="flex-1"><div className="text-sm">{item.title}</div><p className="text-xs text-muted-foreground mt-1">{item.text}</p></div><ArrowUpRight className="size-3.5 text-muted-foreground" /></Link>)}</CardContent><CardFooter className="border-t h-8 text-xs text-muted-foreground">Credit 布局 · CDK 交互</CardFooter></Card>
    </div></section>
  </div>;
}
