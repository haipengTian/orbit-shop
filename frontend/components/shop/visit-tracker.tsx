"use client";

import * as React from "react";
import { usePathname } from "next/navigation";

const VID_KEY = "guapi_vid";

function getOrCreateVisitorId(): string {
  try {
    const existing = window.localStorage.getItem(VID_KEY);
    if (existing && existing.length >= 8) return existing;
    const generated =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID().replace(/-/g, "").slice(0, 24)
        : `v${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(VID_KEY, generated);
    return generated;
  } catch {
    return "";
  }
}

/**
 * Silent, zero-impact storefront pageview & visitor telemetry beacon.
 * Never tracks /admin pages and never includes query parameters (tokens/CDKs).
 */
export function VisitTracker() {
  const pathname = usePathname();
  const lastSentRef = React.useRef<{ path: string; at: number } | null>(null);

  React.useEffect(() => {
    if (!pathname || pathname.startsWith("/admin")) return;

    const now = Date.now();
    if (
      lastSentRef.current &&
      lastSentRef.current.path === pathname &&
      now - lastSentRef.current.at < 2500
    ) {
      return;
    }
    lastSentRef.current = { path: pathname, at: now };

    const visitorId = getOrCreateVisitorId();
    const payload = JSON.stringify({
      path: pathname,
      title: typeof document !== "undefined" ? document.title.slice(0, 120) : "",
      referrer: typeof document !== "undefined" ? document.referrer.slice(0, 250) : "",
      visitor_id: visitorId,
    });

    try {
      void fetch("/api/v1/shop/track", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
        credentials: "omit",
      }).catch(() => {});
    } catch {
      // ignore tracking errors silently
    }
  }, [pathname]);

  return null;
}
