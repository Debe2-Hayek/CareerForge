import { SuppliedDocumentPage } from "@/components/supplied-document-page";

export const dynamic = "force-dynamic";
export const metadata = { title: "CV & Portfolio - CareerForge", robots: { index: false, follow: false } };

export default async function Page({ searchParams }: { searchParams: Promise<{ from?: string | string[] }> }) {
  return <SuppliedDocumentPage make={(await searchParams).from === "profile"} />;
}
