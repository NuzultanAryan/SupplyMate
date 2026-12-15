import type { Metadata } from "next";
import "./globals.css";
import { ToastProvider } from "@/components/ui/kit";
import { AuthProvider } from "@/lib/auth";

export const metadata: Metadata = {
  title: "SUPPLYMATE",
  description: "Your Intelligent Partner in Every Supply Chain Decision.",
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id"><body><AuthProvider><ToastProvider>{children}</ToastProvider></AuthProvider></body></html>
  );
}
