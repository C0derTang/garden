import type { Metadata, Viewport } from "next";
import { Bricolage_Grotesque, Fraunces, Literata } from "next/font/google";
import type { ReactNode } from "react";
import "./globals.css";

const ui = Bricolage_Grotesque({ subsets: ["latin"], variable: "--font-ui", display: "swap" });
const display = Fraunces({ subsets: ["latin"], variable: "--font-display", display: "swap", axes: ["SOFT", "opsz"] });
const writing = Literata({ subsets: ["latin"], variable: "--font-writing", display: "swap" });

export const metadata: Metadata = {
  title: { default: "Garden, a growth journal", template: "%s · Garden" },
  description: "A private journal where every kind of entry grows its own flower.",
  appleWebApp: { capable: true, title: "Garden", statusBarStyle: "black-translucent" },
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  interactiveWidget: "resizes-content",
  // Kept in step with the sky by the Sky component.
  themeColor: "#243566",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${ui.variable} ${display.variable} ${writing.variable}`}>
      <body>
        <a className="skip" href="#main">Skip to content</a>
        {children}
      </body>
    </html>
  );
}
