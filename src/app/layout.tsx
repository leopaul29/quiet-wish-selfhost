import type { Metadata, Viewport } from "next";
import { Shippori_Mincho } from "next/font/google";
import localFont from "next/font/local";
import { DocumentLang } from "@/components/LangToggle";
import "./globals.css";

const shippori = Shippori_Mincho({
  variable: "--font-shippori",
  weight: ["500", "800"],
  subsets: ["latin"],
  // Next preloads all 124 files of a Japanese font (3.8 MB), whatever `subsets` says.
  // Without it the browser fetches only the ranges a page uses.
  preload: false,
});

// Zen Kaku Gothic New, Latin only: the full Japanese set adds 60 KB of CSS to every
// page, and interface text falls back to the phone's own Japanese font
const kaku = localFont({
  variable: "--font-kaku",
  src: [
    { path: "../fonts/zen-kaku-gothic-new-latin-400.woff2", weight: "400" },
    { path: "../fonts/zen-kaku-gothic-new-latin-700.woff2", weight: "700" },
  ],
});

export const metadata: Metadata = {
  title: "Quiet Wish",
  description: "New Year cards for your private group, delivered together at midnight on January 1st.",
};

export const viewport: Viewport = { themeColor: "#c8281e" };

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${shippori.variable} ${kaku.variable} antialiased`}>
        {children}
        <DocumentLang />
      </body>
    </html>
  );
}
