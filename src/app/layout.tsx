import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Literata } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const ui = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-ui", display: "swap" });
const writing = Literata({ subsets: ["latin"], variable: "--font-writing", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Garden, a growth journal", template: "%s · Garden" },
  description: "A private journal where every kind of entry grows its own flower.",
  appleWebApp: { capable: true, title: "Garden", statusBarStyle: "default" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#bfe3f5" },
    { media: "(prefers-color-scheme: dark)", color: "#1b2450" },
  ],
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${ui.variable} ${writing.variable}`}>
      <body>
        <a className="skip" href="#main">Skip to content</a>
        {children}
      </body>
    </html>
  );
}
