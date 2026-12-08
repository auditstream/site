// The facts that several pages name: the current versions and the headline benchmark figures.
// Pages write {{cli}} or {{bench.lookup}}; the build fills them in from src/data/facts.json, so a release
// or a new benchmark run changes one file. GitHub expressions such as ${{ secrets.X }} are left alone. scripts/check-facts.mjs checks the versions against the registries.
import facts from "../data/facts.json" with { type: "json" };

export { facts };

const PLACEHOLDER = /(?<!\$)\{\{\s*([\w.]+)\s*\}\}/g;

/** Replaces every {{key}} in a text; an unknown key fails the build. */
export function fill(text, where = "a page") {
  return text.replace(PLACEHOLDER, (_, key) => {
    const value = key.split(".").reduce((node, part) => node?.[part], facts);
    if (typeof value !== "string") throw new Error(`${where}: unknown fact {{${key}}}`);
    return value;
  });
}

/** Remark plugin: fills the placeholders in text, code, HTML and link targets. */
export function remarkFacts() {
  return (tree, file) => {
    const where = file?.path ?? "a page";
    const visit = (node) => {
      for (const field of ["value", "url", "title"]) {
        if (typeof node[field] === "string" && node[field].includes("{{")) node[field] = fill(node[field], where);
      }
      node.children?.forEach(visit);
    };
    visit(tree);
  };
}
