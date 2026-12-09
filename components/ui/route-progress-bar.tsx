"use client";

import { usePathname } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";

export const ROUTE_PROGRESS_START_EVENT = "codecollab-route-start";
export const ROUTE_PROGRESS_STOP_EVENT = "codecollab-route-stop";

export function startRouteProgress() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(ROUTE_PROGRESS_START_EVENT));
  }
}

export function stopRouteProgress() {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new Event(ROUTE_PROGRESS_STOP_EVENT));
  }
}

function RouteProgressBarInner() {
  const pathname = usePathname();
  const [visible, setVisible] = useState(false);
  const [progress, setProgress] = useState(0);
  const prevPathRef = useRef(pathname);
  const trickleTimerRef = useRef<number | null>(null);
  const hideTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const begin = () => {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      if (trickleTimerRef.current !== null) {
        window.clearInterval(trickleTimerRef.current);
      }

      setVisible(true);
      setProgress(28);

      trickleTimerRef.current = window.setInterval(() => {
        setProgress((prev) => (prev < 86 ? prev + (88 - prev) * 0.18 : prev));
      }, 120);
    };

    const stop = () => {
      if (trickleTimerRef.current !== null) {
        window.clearInterval(trickleTimerRef.current);
        trickleTimerRef.current = null;
      }
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      setVisible(false);
      setProgress(0);
    };

    const handleClick = (event: MouseEvent) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const target = (event.target as HTMLElement | null)?.closest("a");
      if (!target) return;
      const href = target.getAttribute("href");
      if (
        !href ||
        href.startsWith("#") ||
        target.target === "_blank" ||
        target.hasAttribute("download")
      ) {
        return;
      }

      try {
        const dest = new URL(href, window.location.href);
        if (
          dest.origin === window.location.origin &&
          dest.pathname !== window.location.pathname
        ) {
          begin();
        }
      } catch {
        // Ignore invalid URL
      }
    };

    window.addEventListener("click", handleClick, true);
    window.addEventListener(ROUTE_PROGRESS_START_EVENT, begin);
    window.addEventListener(ROUTE_PROGRESS_STOP_EVENT, stop);
    return () => {
      window.removeEventListener("click", handleClick, true);
      window.removeEventListener(ROUTE_PROGRESS_START_EVENT, begin);
      window.removeEventListener(ROUTE_PROGRESS_STOP_EVENT, stop);
      if (trickleTimerRef.current !== null) {
        window.clearInterval(trickleTimerRef.current);
      }
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (prevPathRef.current === pathname) {
      return;
    }
    prevPathRef.current = pathname;

    if (trickleTimerRef.current !== null) {
      window.clearInterval(trickleTimerRef.current);
      trickleTimerRef.current = null;
    }

    const completeRaf = window.requestAnimationFrame(() => {
      setProgress(100);
      hideTimerRef.current = window.setTimeout(() => {
        setVisible(false);
        setProgress(0);
      }, 180);
    });

    return () => {
      window.cancelAnimationFrame(completeRaf);
    };
  }, [pathname]);

  if (!visible) {
    return null;
  }

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed left-0 right-0 top-0 z-[100] h-[2px] bg-transparent"
    >
      <div
        className="h-full bg-[#3B82F6] transition-[width,opacity] duration-150 ease-[cubic-bezier(0.2,0,0,1)]"
        style={{ width: `${progress}%` }}
      />
    </div>
  );
}

export function RouteProgressBar() {
  return (
    <Suspense fallback={null}>
      <RouteProgressBarInner />
    </Suspense>
  );
}
