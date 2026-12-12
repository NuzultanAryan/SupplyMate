import { Boxes } from "lucide-react";

export function Brand({ className = "" }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2.5 text-lg font-semibold tracking-tight text-navy ${className}`}>
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand text-white shadow-soft"><Boxes className="h-5 w-5" /></span>
      SUPPLYMATE
    </div>
  );
}
