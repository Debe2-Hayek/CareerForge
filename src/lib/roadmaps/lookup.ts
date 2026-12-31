import { getRoadmap } from "./catalog";
import { coursesFor, hostOf, type OpenCourse } from "./open-catalog";

/** Server-side details a roadmap view needs about the other roadmaps it links to. `courses`: the list with the admins' changes. */
export const lookupWith = (courses?: readonly OpenCourse[]) => ({
  titleOf: (id: string) => getRoadmap(id)?.title ?? id,
  coursesOf(id: string) {
    const topics = getRoadmap(id)?.courseTopics.slice(0, 1) ?? [];
    return coursesFor({ courseTopics: topics }, 2, courses).map(course => ({ title: course.title, by: course.by || hostOf(course.url), url: course.url }));
  }
});
export const roadmapLookup = lookupWith();
