// Self-check for the SKILL.md parser: pnpm tsx scripts/check-skills.ts
import assert from "node:assert/strict";
import { parseSkill } from "../src/lib/skills.ts";

assert.deepEqual(
  parseSkill(
    "---\r\nname: db-transactions-acid\r\ndescription: Write correct database transactions. Use when code changes rows (e.g. transfers).\r\n---\r\n\r\n# Body",
  ),
  {
    name: "db-transactions-acid",
    summary: "Write correct database transactions.",
  },
);
assert.deepEqual(
  parseSkill('---\nname: "x"\ndescription: No full stop here\n---\n'),
  {
    name: "x",
    summary: "No full stop here",
  },
);
assert.throws(() => parseSkill("# no frontmatter"), /missing name/);
console.log("skills parser OK");
