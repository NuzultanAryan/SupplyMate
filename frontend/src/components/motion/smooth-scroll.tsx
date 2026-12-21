"use client";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";

gsap.registerPlugin(ScrollTrigger);

/**
 * Diagnostic isolation: Lenis and the GSAP ticker integration are intentionally
 * disabled here. Native browser scrolling remains active while GSAP ScrollTrigger
 * remains registered for native-scroll animations.
 */
export function SmoothScrollProvider({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
