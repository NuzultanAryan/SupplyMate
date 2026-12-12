import { Brand } from "./brand";
import { IsoScene } from "../dashboard/iso-scene";

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <main className="relative grid min-h-screen place-items-center overflow-hidden p-4">
      <div aria-hidden className="pointer-events-none absolute inset-0 opacity-70"><IsoScene /></div>
      <div className="relative w-full max-w-md space-y-6 rounded-card border border-white bg-white/90 p-8 shadow-soft backdrop-blur">
        <Brand />
        <div><h1 className="text-2xl font-semibold">{title}</h1><p className="mt-1 text-sm text-ink-muted">{subtitle}</p></div>
        {children}
        <p className="text-xs text-ink-muted">Your Intelligent Partner in Every Supply Chain Decision.</p>
      </div>
    </main>
  );
}
