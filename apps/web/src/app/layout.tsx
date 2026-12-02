import type { Metadata, Viewport } from "next";
import { Big_Shoulders, Onest } from "next/font/google";
import { defineStrings } from "@tread/core/i18n";
import { paletteCss } from "@tread/core/palette";
import { requestLanguage } from "@/lib/server/locale";
import "./globals.css";

// Onest for what is read, Big Shoulders (its display cut) for what is looked at:
// titles, headings and the figures a page leads with, as on the phone.
const text = Onest({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-text",
});
// Variable with its optical size axis, so large titles and figures take the
// display cut on their own, as the phone's Big Shoulders Display does.
const display = Big_Shoulders({
  subsets: ["latin"],
  weight: "variable",
  axes: ["opsz"],
  variable: "--font-display",
});

const strings = defineStrings({
  fr: { description: "Tes courses, ton programme et tes parcours, sur grand écran." },
  en: { description: "Your runs, your plan and your routes, on a large screen." },
});

export async function generateMetadata(): Promise<Metadata> {
  // Private pages behind an account: nothing here is for a search engine.
  return { title: "Tread", description: strings(await requestLanguage()).description, robots: { index: false, follow: false } };
}

export const viewport: Viewport = { width: "device-width", initialScale: 1, viewportFit: "cover" };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang={await requestLanguage()} className={`${text.variable} ${display.variable}`}>
      <head>
        <style>{paletteCss()}</style>
      </head>
      <body>{children}</body>
    </html>
  );
}
