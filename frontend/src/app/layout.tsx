import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { SmoothScrollProvider } from "@/components/motion/smooth-scroll";
import { ToastProvider } from "@/components/ui/kit";
import { AuthProvider } from "@/lib/auth";

const inter = localFont({
  src: "../../public/fonts/inter-latin-wght-normal.woff2",
  variable: "--font-inter",
  weight: "100 900",
  style: "normal",
  display: "swap",
});

export const metadata: Metadata = {
  title: "SUPPLYMATE",
  description: "Your Intelligent Partner in Every Supply Chain Decision.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" className={inter.variable}>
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
