import type { Metadata, Viewport } from "next";
import "./globals.css";
import "./visual-system.css";
import "./feature-system.css";
import "./supplied-builder.css";
import "./profile-history.css";
import "./experience.css";
import "./profile-start.css";
import "./trust.css";
import "./forms.css";
import "./assistant.css";
import "./profile.css";
import "./slider.css";
import "./checks.css";
import "./forge.css";
import "./admin.css";
import "./calm.css";
import "./shell.css";
import "./jobs.css";
import "./account.css";
import "./guide.css";
import localFont from "next/font/local";
import { connection } from "next/server";
import { Toaster } from "@/components/ui/sonner";
import { AmbientBackground } from "@/components/ambient-background";
import { SelfDiagnoseProvider } from "@/components/self-diagnose-provider";
import { siteOrigin } from "@/lib/site-url";
import { themeColor, themeScript } from "@/lib/theme";

// Instrument Sans (SIL Open Font License, src/app/fonts). Served from our own site: no request to a font service.
const sans = localFont({ src: "./fonts/instrument-sans-latin-wght-normal.woff2", variable: "--font-sans", weight: "400 700", display: "swap" });

const title = "CareerForge: prove your skills, find the job that fits";
const description = "The free career workspace for students and new graduates. Check your skills, make a CV, follow a roadmap and see which real jobs fit you, and why.";
const googleVerification = process.env.GOOGLE_SITE_VERIFICATION?.trim();

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title,
  description,
  applicationName: "CareerForge",
  openGraph: { title, description, type: "website", siteName: "CareerForge", url: siteOrigin, locale: "en_US" },
  twitter: { card: "summary_large_image", title, description },
  verification: googleVerification && googleVerification !== "[GOOGLE_VERIFICATION_CODE]"
    ? { google: googleVerification }
    : undefined
};

export const viewport: Viewport = { themeColor: themeColor.dark, colorScheme: "dark light" };

/** Every page is made for its visit, never ahead of time: its scripts must carry that visit's number (src/lib/security-policy.ts). */
export default async function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  await connection();
  return (
    // Extensions can add document-wrapper attributes; app descendants keep hydration checks.
    <html lang="en" className={sans.variable} suppressHydrationWarning data-scroll-behavior="smooth">
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body suppressHydrationWarning>
        <div className="site-layer">{children}</div>
        <SelfDiagnoseProvider />
        <Toaster />
        {/* After the page in the DOM so the skip link stays first in the tab order; it is fixed-position, so it still paints behind the page. */}
        <AmbientBackground />
      </body>
    </html>
  );
}
