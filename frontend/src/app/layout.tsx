import type { Metadata } from "next";
import "./globals.css";
import { SmoothScrollProvider } from "@/components/motion/smooth-scroll";
import { ToastProvider } from "@/components/ui/kit";
import { AuthProvider } from "@/lib/auth";

export const metadata: Metadata = {
  title: "SUPPLYMATE",
  description: "Your Intelligent Partner in Every Supply Chain Decision.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>
        <SmoothScrollProvider>
          <AuthProvider>
            <ToastProvider>{children}</ToastProvider>
          </AuthProvider>
        </SmoothScrollProvider>
      </body>
    </html>
  );
}
