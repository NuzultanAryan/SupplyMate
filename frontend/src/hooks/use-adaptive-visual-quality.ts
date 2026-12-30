"use client";

import { useEffect, useState } from "react";

export type VisualQuality = "full" | "balanced" | "lightweight";

type NavigatorWithMemory = Navigator & { deviceMemory?: number };

export type AdaptiveVisualQuality = {
  quality: VisualQuality;
  resolved: boolean;
};

function resolveQuality(): VisualQuality {
  if (typeof window === "undefined") return "full";

  const width = window.innerWidth;
  const navigatorWithMemory = navigator as NavigatorWithMemory;
  const lowCapability =
    (navigator.hardwareConcurrency > 0 && navigator.hardwareConcurrency <= 4) ||
    (typeof navigatorWithMemory.deviceMemory === "number" && navigatorWithMemory.deviceMemory <= 4);

  if (width < 768 || (width < 1024 && lowCapability)) return "lightweight";
  if (width < 1024 || lowCapability) return "balanced";
  return "full";
}

export function useAdaptiveVisualQualityState(): AdaptiveVisualQuality {
  const [quality, setQuality] = useState<VisualQuality>("full");
  const [resolved, setResolved] = useState(false);

  useEffect(() => {
    const update = () => {
      setQuality(resolveQuality());
      setResolved(true);
    };
    update();

    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);

  return { quality, resolved };
}

export function useAdaptiveVisualQuality(): VisualQuality {
  return useAdaptiveVisualQualityState().quality;
}
