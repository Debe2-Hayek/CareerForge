import type { Metadata } from "next";
import { PublicHome, questions } from "@/components/public-home";
import { openJobs } from "@/lib/home-server";
import { siteOrigin } from "@/lib/site-url";

/** The page is prepared ahead of time and renewed every hour, for the number of open jobs. */
export const revalidate = 3600;

export const metadata: Metadata = {
  alternates: { canonical: "/" },
  robots: {
    index: true,
    follow: true,
    googleBot: { index: true, follow: true, noimageindex: false }
  }
};

const facts = {
  "@context": "https://schema.org",
  "@graph": [
    { "@type": "WebApplication", name: "CareerForge", url: siteOrigin, applicationCategory: "BusinessApplication", operatingSystem: "Any", audience: { "@type": "Audience", audienceType: "Students and new graduates" }, offers: { "@type": "Offer", price: "0", priceCurrency: "USD" } },
    { "@type": "FAQPage", mainEntity: questions.map(item => ({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } })) }
  ]
};

export default async function Home() {
  return <>
    <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(facts).replace(/</g, "\\u003c") }} />
    <PublicHome open={await openJobs()} />
  </>;
}
