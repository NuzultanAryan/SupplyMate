import { PackageCheck, ShieldCheck, Sparkles } from "lucide-react";
import { Brand } from "./brand";
import { IsoScene } from "../dashboard/iso-scene";

const HIGHLIGHTS = [
  {
    icon: PackageCheck,
    title: "Stok & Pasokan Terpantau",
    desc: "Deteksi cepat produk di bawah batas minimum beserta riwayat pergerakan.",
  },
  {
    icon: Sparkles,
    title: "AI Supply Chain Assistant",
    desc: "Analisis risiko pesanan dan susun draf Purchase Order otomatis berbasis data.",
  },
  {
    icon: ShieldCheck,
    title: "Human-in-the-Loop Approval",
    desc: "Setiap keputusan pengadaan tetap melalui persetujuan dan audit tim Anda.",
  },
];

export function AuthShell({ title, subtitle, children }: { title: string; subtitle: string; children: React.ReactNode }) {
  return (
    <main className="min-h-screen lg:grid lg:grid-cols-[1.1fr_1fr]">
      {/* Panel kiri: showcase produk (desktop) */}
      <section className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-navy via-[#1b2f72] to-[#1e40af] p-10 text-white lg:flex xl:p-14">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-40"
          style={{
            background:
              "radial-gradient(640px 420px at 15% 15%, rgba(56,189,248,0.28), transparent 65%), radial-gradient(520px 380px at 90% 85%, rgba(37,99,235,0.45), transparent 65%)",
          }}
        />

        <div className="relative z-10 flex items-center justify-between">
          <Brand className="text-white" />
          <span className="rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-medium text-sky-soft backdrop-blur">
            AI Supply Chain UMKM
          </span>
        </div>

        <div className="relative z-10 my-auto space-y-5 py-5 xl:py-6">
          <div className="space-y-3">
            <h2 className="max-w-lg text-3xl font-semibold leading-tight tracking-tight xl:text-[34px]">
              Kendalikan stok, pengadaan, dan pengiriman dalam satu pusat komando.
            </h2>
            <p className="max-w-md text-sm leading-relaxed text-white/75">
              Dirancang untuk tim operasional UMKM agar keputusan restock lebih cepat, terukur, dan tetap dalam kendali Anda.
            </p>
          </div>

          <ul className="space-y-3.5">
            {HIGHLIGHTS.map(({ icon: Icon, title: itemTitle, desc }) => (
              <li key={itemTitle} className="flex items-start gap-3.5 rounded-2xl border border-white/10 bg-white/[0.06] p-3.5 backdrop-blur-sm">
                <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-white/10 text-accent">
                  <Icon className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-sm font-medium text-white">{itemTitle}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-white/70">{desc}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>

        <div className="relative z-10 overflow-hidden rounded-2xl border border-white/20 bg-gradient-to-b from-white via-[#F8FBFF] to-[#EAF1FF] p-2 shadow-2xl">
          <div className="pointer-events-none aspect-[21/10] w-full overflow-hidden rounded-xl">
            <IsoScene />
          </div>
        </div>
      </section>

      {/* Panel kanan: form autentikasi */}
      <section className="relative flex min-h-screen flex-col items-center justify-center p-5 sm:p-8 lg:p-12">
        <div className="w-full max-w-[440px] space-y-6 rounded-[24px] border border-white/90 bg-white/95 p-7 shadow-soft backdrop-blur sm:p-9">
          <div className="lg:hidden">
            <Brand />
          </div>

          <div className="space-y-1.5">
            <h1 className="text-2xl font-semibold tracking-tight text-navy">{title}</h1>
            <p className="text-sm leading-relaxed text-ink-muted">{subtitle}</p>
          </div>

          {children}
        </div>

        <p className="mt-6 text-center text-xs text-ink-muted">
          Your Intelligent Partner in Every Supply Chain Decision.
        </p>
      </section>
    </main>
  );
}
