import type { Metadata, Viewport } from "next";
import { Archivo, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { MotionProvider } from "@/components/motion/provider";
import { RevealRoot } from "@/components/motion/reveal";
import { Toaster } from "sonner";

// Display and body are one family: Archivo. Labels and metadata are IBM Plex Mono.
// Variable weight and width, so the wordmark can run condensed across a full-width line.
const archivo = Archivo({ subsets: ["latin"], variable: "--font-display", display: "swap", axes: ["wdth"] });
const plex = IBM_Plex_Mono({ subsets: ["latin"], variable: "--font-mono", display: "swap", weight: ["400", "500"] });

export const metadata: Metadata = {
  title: "ShootStack",
  description: "Your brief in. A shoot-ready kit out. Gear for paid shoots in Bengaluru.",
};
export const viewport: Viewport = { themeColor: "#efefee" }; // colour-ok: the browser chrome needs a literal value

// Reveal animation is an enhancement: the `js` class exists only when motion is welcome, and every reveal rule is
// scoped to it, so the reduced-motion and no-script views are simply the finished page.
const MOTION_GATE = `if(!matchMedia("(prefers-reduced-motion: reduce)").matches)document.documentElement.classList.add("js")`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en-IN" className={`${archivo.variable} ${plex.variable}`} suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: MOTION_GATE }} /></head>
      <body>
        <MotionProvider>{children}</MotionProvider>
        <RevealRoot />
        <Toaster position="bottom-right" theme="light" toastOptions={{ unstyled: false, style: { background: "var(--bg)", color: "var(--fg)", border: "1px solid var(--rule-strong)", borderRadius: 0, boxShadow: "none", fontFamily: "var(--font-mono)", fontSize: 12, letterSpacing: "0.04em" }, descriptionClassName: "!text-[var(--fg-2)]" }} />
      </body>
    </html>
  );
}
