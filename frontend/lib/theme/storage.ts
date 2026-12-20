"use client"

import { toast } from "sonner"
import { THEME_CONFIG } from "./config"

/**
 * 客户端主题存储工具
 * 用于在 localStorage 中保存和读取用户的主题偏好
 */

/**
 * 获取存储的主题 ID
 */
export function getStoredThemeId(): string | null {
  if (typeof window === "undefined") return null
  try { return localStorage.getItem(THEME_CONFIG.storageKey) } catch { return null }
}

/**
 * 保存主题 ID 到本地存储
 */
export function setStoredThemeId(themeId: string): void {
  if (typeof window === "undefined") return
  try { localStorage.setItem(THEME_CONFIG.storageKey, themeId) } catch { toast.warning("无法保存主题偏好，仅在本次打开期间生效。") }
}

/**
 * 移除存储的主题 ID
 */
export function removeStoredThemeId(): void {
  if (typeof window === "undefined") return
  try { localStorage.removeItem(THEME_CONFIG.storageKey) } catch { /* 存储不可用时无需清除 */ }
}
