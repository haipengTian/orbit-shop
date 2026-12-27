import type { Metadata } from "next";
import "./fonts.css";
import { Toaster } from "@/components/ui/sonner";
import { ThemeProvider } from "@/components/layout/theme-provider";
import { CustomThemeProvider } from "@/lib/theme";
import { BellRingProvider } from "@/contexts/bell-ring-context";
import { NotificationSettingsProvider } from "@/contexts/notification-settings-context";

import "./globals.css";

export const metadata: Metadata = {
  title: "瓜皮发卡 · 数字卡密商城与 AI 订阅激活控制台",
  description: "瓜皮发卡 · 集客户端发卡商城、CDK 自助订阅激活控制台与 Orbitcard 资金卡务管理后台于一体的安全平台",
  icons: {
    icon: [
      { url: "/brand-logo.png?v=3", type: "image/png" },
    ],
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
