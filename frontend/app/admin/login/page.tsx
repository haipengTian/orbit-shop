"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { motion } from "motion/react";
import { Lock, User, ArrowRight, Store, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { apiRequest } from "@/lib/api";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export default function AdminLoginPage() {
  const router = useRouter();
  const [username, setUsername] = useState("admin");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!username.trim() || !password) {
      toast.error("请输入管理员账号和密码");
      return;
    }
    setLoading(true);
    try {
      await apiRequest("/api/v1/admin/auth/login", {
        method: "POST",
        body: JSON.stringify({ username: username.trim(), password }),
      });
      toast.success("登录成功");
      router.replace("/admin");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "登录失败");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div
      className="min-h-screen flex items-center justify-center p-4"
      style={{
        background:
          "radial-gradient(60% 420px at 20% 0%, rgba(99, 102, 241, 0.12), transparent 70%), radial-gradient(50% 420px at 80% 100%, rgba(16, 185, 129, 0.08), transparent 70%), var(--background)",
      }}
    >
      <motion.div
        initial={{ opacity: 0, y: 14, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 320, damping: 28 }}
        className="w-full max-w-md space-y-6"
      >
        <div className="flex flex-col items-center text-center space-y-2.5">
          <motion.div
            whileHover={{ rotate: -6, scale: 1.06 }}
            transition={{ type: "spring", stiffness: 380, damping: 20 }}
            className="h-14 w-14 rounded-2xl overflow-hidden border border-[#ebb975]/35 shadow-[0_0_24px_rgba(235,185,117,0.22)]"
          >
            <img
              src="/brand-logo.png?v=3"
              alt="瓜皮发卡"
              className="h-full w-full object-cover"
            />
          </motion.div>
          <h1 className="text-2xl font-bold tracking-tight">瓜皮发卡 管理后台</h1>
          <p className="text-xs text-muted-foreground">
            Orbitcard 卡务资金、CDK 库存与订阅分发控制中心
          </p>
        </div>

        <div className="rounded-2xl border border-border/70 bg-card/95 backdrop-blur p-6 sm:p-7 shadow-xl space-y-5">
          <div>
            <h2 className="text-base font-semibold">管理员登录</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              使用服务端管理员凭据登录（HttpOnly + SameSite 安全会话）
            </p>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="username" className="text-xs">管理员账号</Label>
              <div className="relative">
                <User className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" />
                <Input
                  id="username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="admin"
                  className="pl-9 h-10 rounded-xl"
                  autoComplete="username"
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="password" className="text-xs">登录密码</Label>
              <div className="relative">
                <Lock className="h-4 w-4 text-muted-foreground absolute left-3 top-2.5" />
                <Input
                  id="password"
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="请输入管理员密码"
                  className="pl-9 h-10 rounded-xl"
                  autoComplete="current-password"
                />
              </div>
            </div>

            <Button type="submit" className="w-full h-10 rounded-xl cursor-pointer" disabled={loading}>
              {loading ? "正在验证..." : "登录后台"}
              <ArrowRight className="ml-2 h-4 w-4" />
            </Button>
          </form>
        </div>

        <div className="flex items-center justify-center gap-4 text-xs text-muted-foreground">
          <Link href="/" className="inline-flex items-center gap-1 hover:text-foreground transition-colors">
            <Store className="h-3.5 w-3.5" />
            返回发卡商城
          </Link>
          <span>·</span>
          <Link href="/redeem" className="inline-flex items-center gap-1 hover:text-foreground transition-colors">
            <Sparkles className="h-3.5 w-3.5" />
            前往 CDK 兑换台
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
