import { INTRO, docsBySection, text, url } from "../lib/llms";

export async function GET(): Promise<Response> {
  const sections = (await docsBySection()).map(
    ([section, docs]) =>
      `## ${section}\n\n${docs
        .map((doc) => `- [${doc.data.title}](${url(doc)}): ${doc.data.description}`)
        .join("\n")}\n`,
  );
  const optional =
    "## Optional\n\n- [All pages in one file](https://auditstream.dev/llms-full.txt): the pages above as Markdown\n" +
    "- [Agent Skill](https://github.com/auditstream/auditstream/blob/main/skills/auditstream/SKILL.md): instructions for coding agents\n" +
    "- [Specification](https://github.com/auditstream/auditstream/tree/main/spec): the contract that every implementation follows\n";
  return text([INTRO, ...sections, optional].join("\n"));
}
