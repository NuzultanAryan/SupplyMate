"use client";

/**
 * Diagnostic isolation: Lenis and the GSAP ticker integration are intentionally
 * disabled here. Native browser scrolling remains active while GSAP ScrollTrigger
 * is registered by components that actually use it.
 */
export function SmoothScrollProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
