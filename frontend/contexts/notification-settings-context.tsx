"use client"

import { toast } from "sonner"

import { createContext, useContext, useState, useEffect, ReactNode, useMemo } from "react"

interface NotificationSettingsContextType {
  showBell: boolean
  isMounted: boolean
  setShowBell: (value: boolean) => void
}

const NotificationSettingsContext = createContext<NotificationSettingsContextType | undefined>(undefined)

const STORAGE_KEY = "notification-settings"

interface StoredSettings {
  showBell: boolean
}

export function NotificationSettingsProvider({ children }: { children: ReactNode }) {
  const [showBell, setShowBellState] = useState(true)
  const [mounted, setMounted] = useState(false)

  useEffect(() => {
    try {
      const stored = localStorage.getItem(STORAGE_KEY)
      if (stored) {
        const settings: StoredSettings = JSON.parse(stored)
        if (typeof settings.showBell === "boolean") {
          setShowBellState(settings.showBell)
        }
      }
    } catch { /* 无存储权限时保留本次内存偏好 */ }
    setMounted(true)
  }, [])

  const setShowBell = (value: boolean) => {
    setShowBellState(value)
    const settings: StoredSettings = { showBell: value }
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(settings)) } catch { toast.warning("无法保存通知偏好，仅在本次打开期间生效。") }
  }

  // Memoize context value to prevent unnecessary re-renders
  const contextValue = useMemo<NotificationSettingsContextType>(() => ({
    showBell,
    isMounted: mounted,
    setShowBell,
  }), [showBell, mounted])

  return (
    <NotificationSettingsContext.Provider value={contextValue}>
      {children}
    </NotificationSettingsContext.Provider>
  )
}

export function useNotificationSettings() {
  const context = useContext(NotificationSettingsContext)
  if (context === undefined) {
    throw new Error("useNotificationSettings must be used within a NotificationSettingsProvider")
  }
  return context
}
