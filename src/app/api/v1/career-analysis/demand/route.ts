import { profileFromRow } from "@/lib/account/schemas";
import { skillDemand } from "@/lib/career-analysis/demand";
import { currentListings } from "@/lib/career-analysis/demand-server";
import { careerDemandHandlers } from "@/lib/career-analysis/handlers";
import { signedInClient } from "@/lib/cv-analysis/server";
import { roadmaps, roleRoadmaps } from "@/lib/roadmaps/catalog";

export const { GET } = careerDemandHandlers(async () => {
  const session = await signedInClient();
  if (!session) return null;
  return {
    demand: async (careerId, filters) => {
      const roadmap = roleRoadmaps.find(item => item.id === careerId);
      if (!roadmap) return null;
      const [listings, row] = await Promise.all([
        currentListings(session.client),
        session.client.from("profiles").select("full_name,headline,location,bio,education_summary,project_summary,self_reported_skills").eq("id", session.userId).single()
      ]);
      if (row.error) throw new Error("Profile unavailable");
      const topics = roadmap.sections.flatMap(section => section.topics.map(topic => ({ title: topic.title, href: `/learning-roadmap/${roadmap.id}?topic=${topic.id}` })));
      return skillDemand(listings, { id: roadmap.id, topics }, filters, profileFromRow(row.data).skills, roadmaps);
    }
  };
});
