import { EmailLinkStep } from "@/components/email-link-step";
import { privatePageMetadata } from "@/lib/seo";

export const metadata = { ...privatePageMetadata, title: "Continue from your email | CareerForge" };
export default function EmailLinkPage() { return <EmailLinkStep />; }
