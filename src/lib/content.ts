import { getCollection, type CollectionEntry } from "astro:content";
import { normalizeEntryId } from "@lib/utils";

export async function getVisibleBlog(): Promise<CollectionEntry<"blog">[]> {
  return getCollection("blog", ({ data }) => !data.draft || !import.meta.env.PROD);
}

export async function getVisibleProjects(): Promise<CollectionEntry<"projects">[]> {
  return getCollection("projects", ({ data }) => !data.draft || !import.meta.env.PROD);
}

export function validateEducationReferences(
  projects: CollectionEntry<"projects">[],
  education: CollectionEntry<"education">[],
): void {
  const slugs = new Set(education.map(normalizeEntryId));
  for (const project of projects) {
    if (project.data.education && !slugs.has(project.data.education)) {
      throw new Error(
        `Project ${project.id} references missing education ${project.data.education}`,
      );
    }
  }
}

export function validateWorkReferences(
  projects: CollectionEntry<"projects">[],
  work: CollectionEntry<"work">[],
): void {
  const companies = new Set(
    work.filter((entry) => entry.data.type === "company").map((entry) => entry.id.split("/")[0]),
  );
  const positions = new Set(
    work.filter((entry) => entry.data.type === "position").map((entry) => entry.id),
  );
  for (const position of positions) {
    if (!companies.has(position.split("/")[0])) {
      throw new Error(`Work position ${position} has no company.md`);
    }
  }
  for (const project of projects) {
    if (project.data.workPosition && !positions.has(project.data.workPosition)) {
      throw new Error(
        `Project ${project.id} references missing work position ${project.data.workPosition}`,
      );
    }
  }
}
