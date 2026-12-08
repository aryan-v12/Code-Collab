import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";

const geistSans = localFont({
  src: "./fonts/geist-latin.woff2",
  weight: "400 700",
  variable: "--font-geist-sans",
  display: "swap",
});

const jetbrainsMono = localFont({
  src: "./fonts/jetbrains-mono-latin.woff2",
  weight: "400 700",
  variable: "--font-jetbrains-mono",
  display: "swap",
});

function resolveSiteUrl(): URL {
  const configured =
    process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL.trim()}`
      : "") ||
    (process.env.VERCEL_URL?.trim()
      ? `https://${process.env.VERCEL_URL.trim()}`
      : "");

  try {
    return new URL(configured || "http://localhost:3000");
  } catch {
    return new URL("http://localhost:3000");
  }
}

const SITE_TITLE =
  "CodeCollab — Real-Time Collaborative Coding & AI Code Reviews";
const SITE_DESCRIPTION =
  "Multiplayer Monaco code editor with live cursors, instant sandboxed terminal execution, Gemini AI code reviews, and lag-free audio-only voice for interviews and pair programming.";

export const metadata: Metadata = {
  metadataBase: resolveSiteUrl(),
  title: {
    default: SITE_TITLE,
    template: "%s | CodeCollab",
  },
  description: SITE_DESCRIPTION,
  applicationName: "CodeCollab",
  keywords: [
    "collaborative code editor",
    "pair programming",
    "DSA mock interviews",
    "live technical interview",
    "online compiler",
    "Monaco editor",
    "Gemini AI code review",
    "CodeCollab",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    url: "/",
    siteName: "CodeCollab",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  twitter: {
    card: "summary_large_image",
    title: SITE_TITLE,
    description: SITE_DESCRIPTION,
  },
  robots: {
    index: true,
    follow: true,
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${jetbrainsMono.variable} h-full antialiased`}
    >
      <body
        suppressHydrationWarning
        className="flex min-h-full flex-col bg-[#0A0A0B] font-sans text-[#F4F4F5] selection:bg-[#3B82F6]/30 selection:text-[#F4F4F5]"
      >
        {children}
      </body>
    </html>
  );
}
