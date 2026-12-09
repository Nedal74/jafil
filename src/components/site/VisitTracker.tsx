"use client";

import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

import { visitSource, type VisitSource } from "@/lib/visits";

type Visit = { id: string; source: VisitSource; activeAt: number; sent: boolean };
const key = "aljafil-visit";
const timeout = 30 * 60_000;

export function VisitTracker() {
  const pathname = usePathname();
  const pending = useRef<string>(null);
  const landingSource = useRef<VisitSource>(null);

  useEffect(() => {
    landingSource.current ??= visitSource(new URL(location.href), document.referrer);

    function record() {
      try {
        if (localStorage.getItem("aljafil-consent") !== "granted") return;
        const now = Date.now();
        const previous = JSON.parse(sessionStorage.getItem(key) ?? "null") as Visit | null;
        const visit: Visit = previous && now - previous.activeAt < timeout
          ? { ...previous, activeAt: now }
          : { id: crypto.randomUUID(), source: previous ? visitSource(new URL(location.href), "") : landingSource.current ?? "direct", activeAt: now, sent: false };
        sessionStorage.setItem(key, JSON.stringify(visit));
        if (visit.sent || pending.current === visit.id) return;
        pending.current = visit.id;
        void fetch("/api/visits", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ id: visit.id, source: visit.source }),
          keepalive: true,
        }).then((response) => {
          if (!response.ok) return;
          const current = JSON.parse(sessionStorage.getItem(key) ?? "null") as Visit | null;
          if (current?.id === visit.id) sessionStorage.setItem(key, JSON.stringify({ ...current, sent: true }));
        }).catch(() => {}).finally(() => {
          if (pending.current === visit.id) pending.current = null;
        });
      } catch {
        // Analytics should never block navigation.
      }
    }

    record();
    window.addEventListener("aljafil-consent-change", record);
    return () => window.removeEventListener("aljafil-consent-change", record);
  }, [pathname]);

  return null;
}
