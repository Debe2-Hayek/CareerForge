import { notFound } from "next/navigation";
import { AdminPage } from "@/components/admin/admin-page";
import { CareerForm } from "@/components/admin/career-form";
import { topicPriority } from "@/lib/career-analysis/score";
import { getRoadmap } from "@/lib/roadmaps/catalog";
import { readTaxonomy } from "@/lib/taxonomy/server";

export const dynamic = "force-dynamic";
export const metadata = { title: "Edit a career (admin) - CareerForge", robots: { index: false, follow: false } };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params, roadmap = getRoadmap(id), builtIn = roadmap?.kind === "role" ? roadmap : null;
  if (!/^[a-z0-9-]{1,60}$/.test(id)) notFound();
  return <AdminPage name="Edit a career (admin)" title={builtIn?.title ?? "Edit a career"} about={builtIn ? "The first half of a roadmap is Critical by itself. Change a topic when employers in your area see it differently." : "Students who chose it see the new version at once."} path={`/admin/careers/${id}`}>{async ({ client }) => {
    const setting = (await readTaxonomy(client)).settings.find(item => item.id === id);
    if (builtIn) return <CareerForm setting={setting ?? { id, own: false, hidden: false, title: null, tagline: null, field: null, titles: [], skills: [], priorities: {} }} topics={builtIn.sections.map((section, index) => ({ title: section.title, topics: section.topics.map(topic => ({ id: topic.id, title: topic.title, standard: topicPriority(topic.kind, index, builtIn.sections.length) })) }))} />;
    if (!setting) notFound();
    return <CareerForm setting={setting} />;
  }}</AdminPage>;
}
