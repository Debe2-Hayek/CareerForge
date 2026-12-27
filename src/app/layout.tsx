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
import localFont from "next/font/local";
import { AmbientBackground } from "@/components/ambient-background";
import { SelfDiagnoseProvider } from "@/components/self-diagnose-provider";
import { siteOrigin } from "@/lib/site-url";
import { themeColor, themeScript } from "@/lib/theme";

// Instrument Sans (SIL Open Font License, src/app/fonts). Served from our own site: no request to a font service.
const sans = localFont({ src: "./fonts/instrument-sans-latin-wght-normal.woff2", variable: "--font-sans", weight: "400 700", display: "swap" });

const title = "CareerForge — Build a career you can stand behind";
const description = "Build a private, evidence-first career profile, complete supported skill checks, create your CV and track your next opportunities with CareerForge.";
const googleVerification = process.env.GOOGLE_SITE_VERIFICATION?.trim();

export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin),
  title,
  description,
  applicationName: "CareerForge",
  openGraph: { title, description, type: "website", siteName: "CareerForge", url: siteOrigin, locale: "en_US" },
  twitter: { card: "summary", title, description },
  verification: googleVerification && googleVerification !== "[GOOGLE_VERIFICATION_CODE]"
    ? { google: googleVerification }
    : undefined
};

export const viewport: Viewport = { themeColor: themeColor.dark, colorScheme: "dark light" };

export default function RootLayout({
  children
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    // Extensions can add document-wrapper attributes; app descendants keep hydration checks.
    <html lang="en" className={sans.variable} suppressHydrationWarning data-scroll-behavior="smooth">
      <head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head>
      <body suppressHydrationWarning>
        <div className="site-layer">{children}</div>
        <SelfDiagnoseProvider />
        {/* After the page in the DOM so the skip link stays first in the tab order; it is fixed-position, so it still paints behind the page. */}
        <AmbientBackground />
      </body>
    </html>
  );
}
