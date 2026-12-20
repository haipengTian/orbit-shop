'use client';
import { createContext, useContext, ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { User, TrustLevel, PayLevel } from '@/lib/services/auth/types';
import { useWorkspace } from './workspace-context';
interface UserContextValue {
  user: User | null; loading: boolean; error: string | null; refetch: () => Promise<void>;
  updatePayKey: (key: string) => Promise<void>; logout: () => Promise<void>;
  getTrustLevelLabel: (level: TrustLevel) => string; getPayLevelLabel: (level: PayLevel) => string;
}
const Context = createContext<UserContextValue | null>(null);
export function UserProvider({ children }: { children: ReactNode }) {
  const { data } = useWorkspace();
  const router = useRouter();
  const user: User = { id: 'local-demo', username: 'local-demo', nickname: data.name, avatar_url: '', trust_level: TrustLevel.Member,
    total_receive: '15000', total_payment: '2550', total_community: '0', community_balance: '0', available_balance: '12450',
    pending_balance: '240', pay_score: 100, is_pay_key: false, is_admin: false, remain_quota: '800', pay_level: PayLevel.Ordinary, daily_limit: 1000 };
  return <Context.Provider value={{ user, loading: false, error: null, refetch: async () => {},
    updatePayKey: async () => { throw new Error('本地演示不提供支付功能'); }, logout: async () => { router.push('/login'); },
    getTrustLevelLabel: () => '本地演示', getPayLevelLabel: () => '演示账户' }}>{children}</Context.Provider>;
}
export function useUser() { const value = useContext(Context); if (!value) throw new Error('UserProvider is required'); return value; }
