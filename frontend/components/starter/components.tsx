'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTheme } from 'next-themes';
import { Home, Layers, Palette, Sun, Moon, Sparkles } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import { FloatingDock } from '@/components/cdk/floating-dock';
import { ProjectCard } from '@/components/cdk/ProjectCard';
import * as Flip from '@/components/cdk/dialog';
import { initialWorkspace } from '@/lib/starter/model';

export function Components() {
  const router = useRouter();
  const { resolvedTheme, setTheme } = useTheme();
  const [enabled, setEnabled] = useState(true);
  const [open, setOpen] = useState(false);
  const [replay, setReplay] = useState(0);
  return <div className="py-6 pb-24 space-y-8">
    <div className="space-y-1.5"><h1 className="text-2xl font-bold tracking-tight">组件与动效</h1><p className="text-sm text-muted-foreground">直接使用原组件，体验相同的交互细节。</p></div>
    <Tabs defaultValue="components"><TabsList><TabsTrigger value="components">基础组件</TabsTrigger><TabsTrigger value="motion">动画交互</TabsTrigger></TabsList>
      <TabsContent value="components" className="space-y-8 pt-6">
        <section className="space-y-4"><h2 className="font-medium text-sm border-b pb-3">按钮与反馈 <span className="text-muted-foreground font-normal ml-2">Credit</span></h2><div className="flex flex-wrap items-center gap-3"><Button onClick={() => toast.success('操作已完成')}>主要操作</Button><Button variant="secondary" onClick={() => toast('这是一条提示')}>次要操作</Button><Button variant="outline" onClick={() => setOpen(true)}>打开弹窗</Button><Button variant="ghost" onClick={() => toast.info('轻量操作反馈')}>轻量操作</Button><Button disabled>不可用</Button></div><div className="flex flex-wrap gap-2"><Badge>默认标签</Badge><Badge variant="secondary">次要标签</Badge><Badge variant="outline">描边标签</Badge></div></section>
        <section className="space-y-4 max-w-lg"><h2 className="font-medium text-sm border-b pb-3">表单与偏好</h2><div className="space-y-2"><Label htmlFor="example-input">项目名称</Label><Input id="example-input" placeholder="为你的下一个想法起个名字" /></div><div className="flex items-center justify-between rounded-lg border p-4"><Label htmlFor="example-switch">启用消息提醒</Label><Switch id="example-switch" checked={enabled} onCheckedChange={setEnabled} /></div><p className="text-xs text-muted-foreground">当前状态：{enabled ? '已开启' : '已关闭'}（组件示例）</p></section>
        <section className="space-y-4"><h2 className="font-medium text-sm border-b pb-3">项目卡片 <span className="text-muted-foreground font-normal ml-2">CDK</span></h2><div className="max-w-md"><ProjectCard project={initialWorkspace.projects[0]} onClick={() => router.push('/projects')} /></div></section>
      </TabsContent>
      <TabsContent value="motion" className="space-y-8 pt-6">
        <section className="space-y-4"><h2 className="font-medium text-sm border-b pb-3">弹簧翻转弹窗</h2><p className="text-sm text-muted-foreground">CDK 原版的透视翻转、缩放与弹簧过渡。</p><Button onClick={() => setOpen(true)} className="rounded-full"><Sparkles className="size-4" />体验弹窗</Button></section>
        <section className="space-y-4"><div className="flex items-center justify-between border-b pb-3"><h2 className="font-medium text-sm">卡片错峰入场</h2><Button size="sm" variant="secondary" onClick={() => setReplay(v => v + 1)}>重播动画</Button></div><div key={replay} className="grid sm:grid-cols-2 xl:grid-cols-3 gap-4">{initialWorkspace.projects.slice(0, 3).map((p, i) => <ProjectCard key={p.id} project={p} delay={i * .08} onClick={() => router.push('/projects')} />)}</div></section>
        <section className="space-y-4"><h2 className="font-medium text-sm border-b pb-3">Floating Dock</h2><p className="text-sm text-muted-foreground">将鼠标移过底部图标，体验距离感应放大；手机上点击按钮展开。</p></section>
      </TabsContent>
    </Tabs>
    <Flip.Dialog open={open} onOpenChange={setOpen}><Flip.DialogContent><Flip.DialogHeader><Flip.DialogTitle>细节让界面生动</Flip.DialogTitle><Flip.DialogDescription>来自 CDK 的原版 Motion 弹窗</Flip.DialogDescription></Flip.DialogHeader><div className="px-6 py-4 text-sm leading-7 text-muted-foreground">24px 圆角、轻柔的遮罩，以及带透视的弹簧过渡。按 Esc、点击遮罩或关闭按钮，都可以回到页面。</div><Flip.DialogFooter><Button onClick={() => setOpen(false)}>知道了</Button></Flip.DialogFooter></Flip.DialogContent></Flip.Dialog>
    <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-30"><FloatingDock items={[
      { title:'首页', icon:<Home className="size-full text-muted-foreground" />, onClick:() => router.push('/home') },
      { title:'项目', icon:<Layers className="size-full text-muted-foreground" />, onClick:() => router.push('/projects') },
      { title:'外观', icon:<Palette className="size-full text-muted-foreground" />, onClick:() => router.push('/settings/appearance') },
      { title:'divider', icon:null },
      { title:'切换明暗', icon:resolvedTheme === 'dark' ? <Sun className="size-full text-muted-foreground" /> : <Moon className="size-full text-muted-foreground" />, onClick:() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark') },
      { title:'体验弹窗', icon:<Sparkles className="size-full text-muted-foreground" />, onClick:() => setOpen(true) },
    ]} /></div>
  </div>;
}
