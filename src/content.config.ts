import { defineCollection } from "astro:content";
import { validateTagSlugs } from "@lib/utils";
import type { Tag } from "@tags";
import * as TAGS from "@tags";
import { file, glob } from "astro/loaders";
import { z } from "astro/zod";

// Derive Zod enum from tags.ts — adding a tag constant there automatically
// makes it valid in frontmatter. astro check will fail on unknown tags.
const tagValues = Object.values(TAGS);
validateTagSlugs(tagValues);
if (tagValues.length === 0 || new Set(tagValues).size !== tagValues.length) {
  throw new Error("Tags must have unique values and at least one entry");
}
const tagEnum = z.enum(tagValues as [Tag, ...Tag[]]);

// Custom date schema that accepts dd/mm/yyyy format
const ddmmyyyyDate = z.string().transform((val, ctx) => {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(val);
  if (match) {
    const [, day, month, year] = match.map(Number);
    const date = new Date(year, month - 1, day);
    if (
      date.getDate() === day &&
      date.getMonth() === month - 1 &&
      date.getFullYear() === year
    ) {
      return date;
    }
  }
  ctx.addIssue({ code: "custom", message: "Invalid date. Use dd/mm/yyyy" });
  return z.NEVER;
});

const dateEnd = z.union([ddmmyyyyDate, z.literal("Present")]);
const endsAfterStart = (data: { dateStart: Date; dateEnd: Date | "Present" }) =>
  data.dateEnd === "Present" || data.dateEnd >= data.dateStart;
const endsAfterStartError = {
  message: "End date must not precede start date",
  path: ["dateEnd"],
};

const positionSchema = z
  .object({
    type: z.literal("position"),
    role: z.string(),
    dateStart: ddmmyyyyDate,
    dateEnd,
    description: z.string(),
    tags: z.array(tagEnum).optional(),
  })
  .refine(endsAfterStart, endsAfterStartError);

const blog = defineCollection({
  loader: glob({ pattern: "**/index.{md,mdx}", base: "./src/content/blog" }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    draft: z.boolean().default(false),
    tags: z.array(tagEnum).optional(),
  }),
});

const work = defineCollection({
  loader: glob({ pattern: "**/*.md", base: "./src/content/work" }),
  schema: z.discriminatedUnion("type", [
    z.object({
      type: z.literal("company"),
      company: z.string(),
      url: z.url().optional(),
      description: z.string().optional(),
      logo: z.string().optional(),
    }),
    positionSchema,
  ]),
});

const education = defineCollection({
  loader: glob({
    pattern: "**/index.{md,mdx}",
    base: "./src/content/education",
  }),
  schema: z
    .object({
      degree: z.string(),
      institution: z.string(),
      url: z.url().optional(),
      dateStart: ddmmyyyyDate,
      dateEnd,
      grade: z.string().optional(),
    })
    .refine(endsAfterStart, endsAfterStartError),
});

const projects = defineCollection({
  loader: glob({
    pattern: "**/index.{md,mdx}",
    base: "./src/content/projects",
  }),
  schema: z.object({
    title: z.string(),
    description: z.string(),
    date: z.coerce.date(),
    draft: z.boolean().default(false),
    demoURL: z.url().optional(),
    repoURL: z.url().optional(),
    /** Show the latest GitHub release of repoURL under the title */
    latestRelease: z.boolean().default(false),
    tags: z.array(tagEnum).optional(),
    workPosition: z
      .string()
      .regex(/^[a-z0-9-]+\/[a-z0-9-]+$/)
      .optional(),
    /** Folder slug of the education entry this project was made for */
    education: z.string().optional(),
  }),
});

// Self-hosted services running on the homelab; one entry per service in services.yaml.
const services = defineCollection({
  loader: file("./src/content/homelab/services.yaml"),
  schema: z.object({
    name: z.string(),
    description: z.string(),
    url: z.url().optional(),
    repoURL: z.url().optional(),
    tags: z.array(z.string()).default([]),
  }),
});

export const collections = { blog, work, education, projects, services };
