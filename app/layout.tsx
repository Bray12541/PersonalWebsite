import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Nunito, Sora } from "next/font/google";

import "./globals.css";

const sora = Sora({
  subsets: ["latin"],
  variable: "--font-sora",
  display: "swap",
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const jetbrains = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-jetbrains",
  display: "swap",
});

// Rounded type for the bunny theme.
const nunito = Nunito({
  subsets: ["latin"],
  variable: "--font-nunito",
  display: "swap",
});

function siteOrigin() {
  try {
    return process.env.APP_URL ? new URL(process.env.APP_URL).origin : null;
  } catch {
    return null;
  }
}

const SITE_ORIGIN = siteOrigin();

export const metadata: Metadata = {
  title: {
    default: "Personal",
    template: "%s — Personal",
  },
  description:
    "A personal corner of the internet: music, games, photographs, notes and the people who stop by.",
  applicationName: "Personal",
  // Absolute URLs for link-preview images on every page.
  ...(SITE_ORIGIN ? { metadataBase: new URL(SITE_ORIGIN) } : {}),
};

export const viewport: Viewport = {
  themeColor: "#0a1630",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${sora.variable} ${inter.variable} ${jetbrains.variable} ${nunito.variable}`}
      // The profile's boot script sets data-boot on <html> before React loads.
      suppressHydrationWarning
    >
      <body className="min-h-dvh bg-[#050508] font-sans text-white/90 antialiased">
        {children}
      </body>
    </html>
  );
}
