import type { Metadata, Viewport } from "next";
import { Great_Vibes, Inter, JetBrains_Mono, Sora } from "next/font/google";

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

const greatVibes = Great_Vibes({
  subsets: ["latin"],
  weight: "400",
  variable: "--font-great-vibes",
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "Personal",
    template: "%s — Personal",
  },
  description:
    "A personal corner of the internet: music, games, photographs, notes and the people who stop by.",
  applicationName: "Personal",
};

export const viewport: Viewport = {
  themeColor: "#050508",
  colorScheme: "dark",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${sora.variable} ${inter.variable} ${jetbrains.variable} ${greatVibes.variable}`}
    >
      <body className="min-h-dvh bg-[#050508] font-sans text-white/90 antialiased">
        {children}
      </body>
    </html>
  );
}
