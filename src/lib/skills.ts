// Lists the agent skills in paugarcia32/skills at build time, so new skills show up on the next deploy.

export const SKILLS_REPO = "paugarcia32/skills";

export type Skill = { name: string; summary: string; url: string };

/** Reads name and description from a SKILL.md frontmatter; summary is the description's first sentence. */
export function parseSkill(source: string): { name: string; summary: string } {
  const frontmatter = /^---\r?\n([\s\S]*?)\r?\n---/.exec(source)?.[1] ?? "";
  const field = (key: string) =>
    new RegExp(`^${key}:\\s*(.+)$`, "m")
      .exec(frontmatter)?.[1]
      .trim()
      .replace(/^["']|["']$/g, "");
  const name = field("name");
  const description = field("description");
  if (!name || !description)
    throw new Error("SKILL.md is missing name or description");
  return {
    name,
    summary: /^.*?[.!?](?=\s|$)/.exec(description)?.[0] ?? description,
  };
}

export async function getSkills(): Promise<Skill[]> {
  // Optional token: Vercel build machines share IPs, and the anonymous API limit is 60 requests/hour.
  const headers: Record<string, string> = process.env.GITHUB_TOKEN
    ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` }
    : {};
  const res = await fetch(
    `https://api.github.com/repos/${SKILLS_REPO}/git/trees/HEAD?recursive=1`,
    {
      headers,
    },
  );
  // Fail the build instead of publishing an empty list; the previous deploy stays live.
  if (!res.ok)
    throw new Error(`Could not list skills (${res.status}) in ${SKILLS_REPO}`);
  const { tree }: { tree: { path: string }[] } = await res.json();

  const paths = tree
    .map((t) => t.path)
    .filter((p) => /^skills\/[^/]+\/SKILL\.md$/.test(p));
  return Promise.all(
    paths.map(async (path) => {
      const raw = await fetch(
        `https://raw.githubusercontent.com/${SKILLS_REPO}/HEAD/${path}`,
      );
      if (!raw.ok) throw new Error(`Could not fetch ${path} (${raw.status})`);
      const dir = path.replace(/\/SKILL\.md$/, "");
      return {
        ...parseSkill(await raw.text()),
        url: `https://github.com/${SKILLS_REPO}/tree/HEAD/${dir}`,
      };
    }),
  );
}
