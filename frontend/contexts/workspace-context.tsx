'use client';
import { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { toast } from 'sonner';
import { initialWorkspace, readWorkspace, updateWorkspace, Workspace, STORAGE_KEY } from '@/lib/starter/model';
const Context = createContext<{ data: Workspace; ready: boolean; update: (fn: (old: Workspace) => Workspace) => boolean } | null>(null);
export function WorkspaceProvider({ children }: { children: ReactNode }) {
  const [data, setData] = useState(initialWorkspace);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const load = () => { const result = readWorkspace(() => window.localStorage); setData(result.data); if (result.warning) toast.warning(result.warning); setReady(true); };
    load();
    const sync = (event: StorageEvent) => { if (event.key === STORAGE_KEY || event.key === null) load(); };
    window.addEventListener('storage', sync);
    return () => window.removeEventListener('storage', sync);
  }, []);
  const update = (fn: (old: Workspace) => Workspace) => {
    try { setData(updateWorkspace(localStorage, fn)); return true; }
    catch { toast.error('保存失败，请检查浏览器是否允许本地存储。'); return false; }
  };
  return <Context.Provider value={{ data, ready, update }}>{children}</Context.Provider>;
}
export function useWorkspace() { const value = useContext(Context); if (!value) throw new Error('WorkspaceProvider is required'); return value; }
