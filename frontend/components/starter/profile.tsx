'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { useWorkspace } from '@/contexts/workspace-context';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
export function Profile() {
  const { data, ready, update } = useWorkspace();
  const [name, setName] = useState(data.name);
  const [bio, setBio] = useState(data.bio);
  useEffect(() => { if (ready) { setName(data.name); setBio(data.bio); } }, [ready, data.name, data.bio]);
  return <div className="py-6 space-y-6"><h1 className="text-base font-semibold"><Link href="/settings" className="text-primary">设置</Link><span className="text-muted-foreground mx-3">/</span>个人资料</h1><form className="max-w-lg space-y-6" onSubmit={e => { e.preventDefault(); if (!name.trim()) return; if (update(old => ({ ...old, name:name.trim(), bio }))) toast.success('资料已保存'); }}><p className="text-xs text-muted-foreground">修改本地演示的显示名称和简介。</p><div className="space-y-2"><Label htmlFor="profile-name">显示名称</Label><Input id="profile-name" required maxLength={40} value={name} onChange={e => setName(e.target.value)} /></div><div className="space-y-2"><Label htmlFor="profile-bio">个人简介</Label><Textarea id="profile-bio" maxLength={200} value={bio} onChange={e => setBio(e.target.value)} /></div><Button type="submit" disabled={!ready || !name.trim()}>保存资料</Button></form></div>;
}
