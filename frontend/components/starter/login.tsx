'use client';
import Link from 'next/link';
import { motion } from 'motion/react';
import { ArrowUpRight } from 'lucide-react';
import { AuroraBackground } from '@/components/ui/aurora-background';
import { Button } from '@/components/ui/button';
export function Login() {
  return <AuroraBackground><motion.div initial={{ opacity:0, y:40 }} whileInView={{ opacity:1, y:0 }} viewport={{ once:true }} transition={{ delay:.3, duration:.8, ease:'easeInOut' }} className="relative z-10 w-full max-w-sm px-4">
    <div className="text-center mb-8 space-y-2"><h1 className="text-3xl font-bold tracking-tight text-foreground">UI <span className="font-serif italic text-primary">Starter</span></h1><p className="text-sm text-muted-foreground font-light">简单、细腻，从好界面开始</p></div>
    <div className="flex flex-col gap-6"><div className="grid gap-4 mx-4"><Button asChild className="w-full h-9 rounded-full tracking-wide bg-primary hover:bg-primary/90 text-primary-foreground text-sm font-bold shadow-lg shadow-primary/20 hover:shadow-primary/30 transition-all active:scale-95"><Link href="/home"><ArrowUpRight className="mr-2 size-4" />进入本地演示</Link></Button></div><p className="text-center text-xs text-muted-foreground px-4">无需登录，项目与偏好仅保存在当前浏览器。</p></div>
    <div className="mt-8 text-center text-xs text-muted-foreground"><Link href="/" className="hover:text-foreground">返回首页</Link><span className="mx-3">·</span>Credit × CDK</div>
  </motion.div></AuroraBackground>;
}
