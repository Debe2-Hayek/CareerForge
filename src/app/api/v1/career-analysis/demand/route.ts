import { profileFromRow } from "@/lib/account/schemas";
import { skillDemand } from "@/lib/career-analysis/demand";
import { currentListings } from "@/lib/career-analysis/demand-server";
import { careerDemandHandlers } from "@/lib/career-analysis/handlers";
import { signedInClient } from "@/lib/cv-analysis/server";
import { roadmaps } from "@/lib/roadmaps/catalog";
import { learnSkill } from "@/lib/taxonomy/model";
import { readTaxonomy } from "@/lib/taxonomy/server";

export const { GET } = careerDemandHandlers(async () => {
  const session = await signedInClient();
  if (!session) return null;
  return {
    demand: async (careerId, filters) => {
      const { careers, courses } = await readTaxonomy(session.client), career = careers.find(item => item.id === careerId);
      if (!career) return null;
      const topics = career.sections.flatMap(section => section.topics);
      const [listings, row] = await Promise.all([
        currentListings(session.client, careers.filter(item => !item.roadmap).map(item => ({ id: item.id, titles: item.titles, skills: item.sections.flatMap(section => section.topics.map(topic => topic.title)) }))),
        session.client.from("profiles").select("full_name,headline,location,bio,education_summary,project_summary,self_reported_skills").eq("id", session.userId).single()
      ]);
      if (row.error) throw new Error("Profile unavailable");
      return skillDemand(listings, { id: career.id, topics, learn: career.roadmap ? undefined : skill => learnSkill(skill, courses) }, filters, profileFromRow(row.data).skills, roadmaps);
    }
  };
});
