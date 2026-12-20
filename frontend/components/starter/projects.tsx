'use client';
import { useEffect, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { Plus, Search, FolderOpen } from 'lucide-react';
import { toast } from 'sonner';
import { ProjectCard } from '@/components/cdk/ProjectCard';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from '@/components/cdk/surface-dialog';
import { AlertDialog, AlertDialogContent, AlertDialogHeader, AlertDialogTitle, AlertDialogDescription, AlertDialogFooter, AlertDialogCancel, AlertDialogAction } from '@/components/ui/alert-dialog';
import { useWorkspace } from '@/contexts/workspace-context';
import { filterProjects, initialWorkspace, ProjectListItem, removeProject, saveProject } from '@/lib/starter/model';

export function Projects() {
  const { data, ready, update } = useWorkspace();
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [form, setForm] = useState<ProjectListItem | null>(null);
  const [detail, setDetail] = useState<ProjectListItem | null>(null);
  const [deleting, setDeleting] = useState<ProjectListItem | null>(null);
  const [error, setError] = useState('');
  const params = useSearchParams();
  const router = useRouter();
  const create = () => { setError(''); setForm({ ...initialWorkspace.projects[0], id: crypto.randomUUID(), name: '', description: '', tags: [], total_items: 0 }); };
  useEffect(() => {
    if (params.get('new') === '1') {
      setForm({ ...initialWorkspace.projects[0], id: crypto.randomUUID(), name: '', description: '', tags: [], total_items: 0 });
      router.replace('/projects', { scroll: false });
    }
  }, [params, router]);
  const projects = filterProjects(data.projects, query, status);
  const onSave = (event: React.FormEvent) => {
    event.preventDefault();
    if (!form) return;
    if (!form.name.trim()) { setError('请填写项目名称'); return; }
    if (update(old => ({ ...old, projects: saveProject(old.projects, form) }))) { setForm(null); toast.success('项目已保存'); }
  };
  return <div className="py-6 flex min-h-0 flex-1 flex-col gap-6">
    <div className="space-y-1.5">
      <div className="flex items-start justify-between gap-3">
        <h1 className="truncate text-2xl font-bold tracking-tight text-foreground">我的项目</h1>
        <Button onClick={create} disabled={!ready} className="rounded-full"><Plus className="size-4" />新建项目</Button>
      </div>
      <p className="text-muted-foreground text-sm">查看和管理您的项目与内容</p>
    </div>
    <div className="h-px w-full bg-black/6 dark:bg-white/[0.06]" />
    <div className="flex flex-col sm:flex-row gap-3 sm:items-center justify-between">
      <div className="relative sm:w-72"><Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" /><Input aria-label="搜索项目" placeholder="搜索项目名称、描述或标签" value={query} onChange={e => setQuery(e.target.value)} className="pl-9 rounded-full bg-muted/50 border-0" /></div>
      <div className="flex items-center gap-3"><span className="text-xs text-muted-foreground">{projects.length} 个项目</span><Select value={status} onValueChange={setStatus}><SelectTrigger aria-label="项目状态" className="w-32 rounded-full"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="all">全部状态</SelectItem><SelectItem value="active">进行中</SelectItem><SelectItem value="upcoming">即将开始</SelectItem><SelectItem value="ended">已结束</SelectItem></SelectContent></Select></div>
    </div>
    {projects.length ? <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3 sm:gap-4">{projects.map((project, i) => <ProjectCard key={project.id} project={project} delay={i * .05} onClick={setDetail} onEdit={p => { setError(''); setForm({ ...p }); }} onDelete={setDeleting} />)}</div> : <div className="flex flex-col items-center gap-3 py-20 text-muted-foreground"><FolderOpen className="size-8" /><p className="text-sm">{data.projects.length ? '没有匹配的项目' : '还没有项目'}</p><Button variant="secondary" onClick={() => { setQuery(''); setStatus('all'); if (!data.projects.length) create(); }}>{data.projects.length ? '清除筛选' : '创建第一个项目'}</Button></div>}
    <p className="text-xs text-muted-foreground">本地演示 · 修改仅保存在当前浏览器</p>
    <Dialog open={!!form} onOpenChange={open => { if (!open) setForm(null); }}><DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col"><DialogHeader className="shrink-0 pr-12 break-words"><DialogTitle>{data.projects.some(p => p.id === form?.id) ? '编辑项目' : '新建项目'}</DialogTitle><DialogDescription>使用 CDK 原版圆角弹窗，本地保存项目内容。</DialogDescription></DialogHeader>
      {form && <form onSubmit={onSave} className="flex min-h-0 flex-col"><div className="min-h-0 space-y-4 px-6 py-5 overflow-y-auto">
        <div className="space-y-2"><Label htmlFor="project-name">项目名称</Label><Input id="project-name" value={form.name} maxLength={80} autoFocus required onChange={e => setForm({ ...form, name: e.target.value })} aria-invalid={!!error} />{error && <p role="alert" className="text-xs text-destructive">{error}</p>}</div>
        <div className="space-y-2"><Label htmlFor="project-description">项目描述</Label><Textarea id="project-description" value={form.description} maxLength={500} onChange={e => setForm({ ...form, description: e.target.value })} rows={3} /></div>
        <div className="space-y-2"><Label htmlFor="project-tags">标签</Label><Input id="project-tags" placeholder="使用逗号分隔，例如：设计,组件" value={form.tags.join(',')} onChange={e => setForm({ ...form, tags: e.target.value.split(/[,，]/).slice(0, 8) })} /></div>
        <div className="space-y-2"><Label htmlFor="project-count">内容数量</Label><Input id="project-count" type="number" min={0} max={999999} required value={form.total_items} onChange={e => setForm({ ...form, total_items: Number(e.target.value) })} /></div>
      </div><DialogFooter className="shrink-0"><Button type="button" variant="secondary" onClick={() => setForm(null)}>取消</Button><Button type="submit">保存项目</Button></DialogFooter></form>}
    </DialogContent></Dialog>
    <Dialog open={!!detail} onOpenChange={open => { if (!open) setDetail(null); }}><DialogContent className="flex max-h-[calc(100dvh-2rem)] flex-col"><DialogHeader className="shrink-0 pr-12 break-words"><DialogTitle>{detail?.name}</DialogTitle><DialogDescription>项目详情</DialogDescription></DialogHeader><div className="min-h-0 overflow-y-auto px-6 py-5 space-y-4"><p className="text-sm leading-7 whitespace-pre-wrap break-words">{detail?.description || '暂无描述'}</p><div className="flex flex-wrap gap-2">{detail?.tags.map((tag, i) => <span key={i} className="rounded-full bg-muted px-3 py-1 text-xs">#{tag}</span>)}</div><p className="text-xs text-muted-foreground">{detail?.total_items} 项内容 · {detail?.distribution_type === 'random' ? '随机发放' : '顺序发放'}</p></div><DialogFooter className="shrink-0"><Button onClick={() => { setError(''); setForm(detail); setDetail(null); }}>编辑项目</Button></DialogFooter></DialogContent></Dialog>
    <AlertDialog open={!!deleting} onOpenChange={open => { if (!open) setDeleting(null); }}><AlertDialogContent><AlertDialogHeader><AlertDialogTitle>删除项目？</AlertDialogTitle><AlertDialogDescription>“{deleting?.name}”将从本地项目列表中删除，此操作无法撤销。</AlertDialogDescription></AlertDialogHeader><AlertDialogFooter><AlertDialogCancel>取消</AlertDialogCancel><AlertDialogAction className="bg-destructive text-white hover:bg-destructive/90" onClick={() => { if (deleting && update(old => ({ ...old, projects: removeProject(old.projects, deleting.id) }))) toast.success('项目已删除'); setDeleting(null); }}>确认删除</AlertDialogAction></AlertDialogFooter></AlertDialogContent></AlertDialog>
  </div>;
}
