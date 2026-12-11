import type { Metadata } from "next";
import { Inter, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { MotionProvider } from "@/components/motion/provider";
import { Toaster } from "sonner";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter", display: "swap" });
const mono = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap" });

export const metadata: Metadata = {
  title: "ShootStack",
  description: "Pro camera gear for creators, funded through brand deals.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" data-theme="dark" className={`${inter.variable} ${mono.variable}`}>
      <body style={{ ["--font-heading" as string]: '"General Sans", var(--font-inter)' }}>
        <MotionProvider>{children}</MotionProvider>
        <Toaster position="bottom-right" theme="system" />
      </body>
    </html>
  );
}
