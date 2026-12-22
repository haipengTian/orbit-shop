"use client"

import { useEffect, useRef } from "react"
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from "lucide-react"
import { usePathname } from "next/navigation"
import { useTheme } from "next-themes"
import { Toaster as Sonner, useSonner, type ToasterProps } from "sonner"
import { useBellRing } from "@/contexts/bell-ring-context"

/**
 * Toast 观察器组件
 * 监听 toast 事件并触发铃铛响铃动画
 */
function ToastObserver() {
  const { toasts } = useSonner()
  const { triggerRing } = useBellRing()
  const prevToastCountRef = useRef(0)

  useEffect(() => {
    // 当 toast 数量增加时触发响铃
    if (toasts.length > prevToastCountRef.current) {
      triggerRing()
    }
    prevToastCountRef.current = toasts.length
  }, [toasts.length, triggerRing])

  return null
}

const Toaster = ({ ...props }: ToasterProps) => {
  const { theme = "system" } = useTheme()
  const pathname = usePathname()
  const isObsidianClient = !pathname?.startsWith("/admin")

  return (
    <>
      <ToastObserver />
      <Sonner
        theme={(isObsidianClient ? "dark" : theme) as ToasterProps["theme"]}
        className="toaster group"
        toastOptions={
          isObsidianClient
            ? {
                classNames: {
                  toast:
                    "!bg-[#0c0f16]/95 !backdrop-blur-xl !border !border-white/[0.12] !text-zinc-100 !rounded-xl !shadow-[0_18px_48px_rgba(0,0,0,0.65)]",
                  title: "!text-xs !font-medium",
                  description: "!text-[11px] !text-zinc-400",
                  success: "!border-emerald-400/30 !bg-[#0a1412]/95 !text-emerald-100",
                  error: "!border-rose-400/35 !bg-[#170c10]/95 !text-rose-100",
                  warning: "!border-amber-400/35 !bg-[#16120a]/95 !text-amber-100",
                  info: "!border-sky-400/30 !bg-[#0a121a]/95 !text-sky-100",
                },
              }
            : undefined
        }
        icons={{
          success: <CircleCheckIcon className="size-4" />,
          info: <InfoIcon className="size-4" />,
          warning: <TriangleAlertIcon className="size-4" />,
          error: <OctagonXIcon className="size-4" />,
          loading: <Loader2Icon className="size-4 animate-spin" />,
        }}
        style={
          (isObsidianClient
            ? {
                "--normal-bg": "#0c0f16",
                "--normal-text": "#f4f4f5",
                "--normal-border": "rgba(255,255,255,0.12)",
                "--border-radius": "12px",
              }
            : {
                "--normal-bg": "var(--popover)",
                "--normal-text": "var(--popover-foreground)",
                "--normal-border": "var(--border)",
                "--border-radius": "var(--radius)",
              }) as React.CSSProperties
        }
        {...props}
      />
    </>
  )
}

export { Toaster }

