import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import { AppProviders } from "@/components/layout/theme-provider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: {
    default: "VerdictIQ — Precision before publication.",
    template: "%s | VerdictIQ",
  },
  description:
    "Pre-publication quality-assurance, constraint & complexity verification, and heuristic difficulty calibration platform for competitive programming problem setters.",
  applicationName: "VerdictIQ",
  keywords: [
    "competitive programming",
    "problem setting",
    "difficulty calibration",
    "editorial audit",
    "complexity verification",
    "HOLOCRON 2026",
  ],
  openGraph: {
    title: "VerdictIQ — Precision before publication.",
    description:
      "Publish better problems. Build fairer contests. Every constraint, every edge case, every detail audited before publication.",
    type: "website",
    siteName: "VerdictIQ",
  },
  twitter: {
    card: "summary_large_image",
    title: "VerdictIQ — Precision before publication.",
    description:
      "Integrated competitive programming problem design, difficulty calibration, and editorial auditing platform.",
  },
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="en"
      data-theme="light"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
      suppressHydrationWarning
    >
      <body className="min-h-full bg-[var(--bg-main)] text-[var(--text-primary)] selection:bg-[var(--btn-primary-bg)] selection:text-[var(--btn-primary-fg)]">
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
