import { fill } from "../lib/facts.mjs";
import { INTRO, docsBySection, plainMarkdown, text, url } from "../lib/llms";

export async function GET(): Promise<Response> {
  const pages = (await docsBySection()).flatMap(([, docs]) =>
    docs.map(
      (doc) =>
        `# ${doc.data.title}\n\nSource: ${url(doc)}\n\n${doc.data.description}\n\n${plainMarkdown(fill(doc.body ?? "", doc.id))}\n`,
    ),
  );
  return text([INTRO, ...pages].join("\n---\n\n"));
}
