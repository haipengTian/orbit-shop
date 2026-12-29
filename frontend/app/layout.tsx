import type { Metadata } from "next";
import "./fonts.css";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/layout/theme-provider";
import { CustomThemeProvider } from "@/lib/theme";
import { BellRingProvider } from "@/contexts/bell-ring-context";
import { NotificationSettingsProvider } from "@/contexts/notification-settings-context";

import "./globals.css";

export const metadata: Metadata = {
  title: "瓜皮发卡 · AI 会员自助直充与数字卡密商城",
  description:
    "瓜皮发卡提供 24 小时全自动发卡与 AI 会员自助直充服务，支持 ChatGPT、Gemini、Claude、Grok、Hermes、opencode 与静态住宅家宽 IP，免注册付款秒发。",
  openGraph: {
    title: "瓜皮发卡 · AI 会员自助直充与数字卡密商城",
    description:
      "免注册下单秒发卡密，支持 ChatGPT、Gemini、Claude、Grok 等主流 AI 会员独立虚拟卡自助直充，失败自动退码。",
    type: "website",
    locale: "zh_CN",
  },
  icons: {
    icon: [{ url: "/brand-logo.png?v=3", type: "image/png" }],
    shortcut: [{ url: "/brand-logo.png?v=3", type: "image/png" }],
    apple: [{ url: "/brand-logo.png?v=3", type: "image/png" }],
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="zh-CN" className="hide-scrollbar font-sans" suppressHydrationWarning>
      <body className="hide-scrollbar font-sans antialiased">
        <ThemeProvider
          attribute="class"
          defaultTheme="light"
          enableSystem
          disableTransitionOnChange
        >
          <CustomThemeProvider>
            <NotificationSettingsProvider>
              <BellRingProvider>
                {children}
                <Toaster position="top-center" richColors />
              </BellRingProvider>
            </NotificationSettingsProvider>
          </CustomThemeProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
