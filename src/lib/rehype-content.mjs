// Build-time rehype steps for the docs Markdown: tables that read on a phone, and notes and warnings.
// Both run at build time and ship no client JS.

/** The text of a hast node and its descendants. */
export function textOf(node) {
  if (!node) return "";
  if (node.type === "text") return node.value || "";
  if (Array.isArray(node.children)) return node.children.map(textOf).join("");
  return "";
}

const isElement = (node, tag) => node?.type === "element" && (!tag || node.tagName === tag);
const isBlank = (node) => node?.type === "text" && !node.value.trim();
const elements = (node, tag) => (node?.children ?? []).filter((child) => isElement(child, tag));
const squash = (text) => text.replace(/\s+/g, " ").trim();

/**
 * Tables. Each Markdown table is wrapped in a keyboard-scrollable `.table-wrap` region named after the
 * heading above it. The first cell of each body row becomes a row header (`<th scope="row">`), and every
 * other cell gets its column header in `data-label`, so that below 640px a table of three or more columns
 * (`.table-stack`) shows each row as a card: the row header, then each value next to its label.
 * Explicit ARIA roles keep the table semantics when CSS changes the display of its parts.
 */
export function rehypeTables() {
  return (tree) => {
    let heading = "";
    const visit = (node) => {
      if (!Array.isArray(node?.children)) return;
      node.children.forEach((child, i) => {
        if (!isElement(child)) return;
        if (/^h[1-6]$/.test(child.tagName)) {
          heading = squash(textOf(child));
          return;
        }
        if (child.tagName === "table") {
          node.children[i] = wrapTable(child, heading);
          return;
        }
        visit(child);
      });
    };
    visit(tree);
  };
}

function wrapTable(table, heading) {
  const head = elements(table, "thead")[0];
  const headRow = elements(head, "tr")[0];
  const labels = elements(headRow).map((cell) => squash(textOf(cell)));
  table.properties = { ...table.properties, role: "table" };

  for (const group of elements(table).filter((el) => el.tagName === "thead" || el.tagName === "tbody")) {
    group.properties = { ...group.properties, role: "rowgroup" };
    for (const row of elements(group, "tr")) {
      row.properties = { ...row.properties, role: "row" };
      elements(row).forEach((cell, col) => {
        if (group.tagName === "thead") {
          cell.properties = { ...cell.properties, scope: "col", role: "columnheader" };
        } else if (col === 0) {
          cell.tagName = "th";
          cell.properties = { ...cell.properties, scope: "row", role: "rowheader" };
        } else {
          cell.properties = { ...cell.properties, role: "cell", dataLabel: labels[col] ?? "" };
          // One child, so that the label and the value sit in two grid columns on a phone.
          if (cell.children.some((c) => !isBlank(c))) {
            cell.children = [{ type: "element", tagName: "span", properties: { className: ["cell-value"] }, children: cell.children }];
          }
        }
      });
    }
  }

  const className = ["table-wrap"];
  if (labels.length >= 3) className.push("table-stack");
  return {
    type: "element",
    tagName: "div",
    properties: {
      className,
      tabIndex: 0,
      role: "region",
      "aria-label": heading ? `${heading} table` : "Table",
    },
    children: [table],
  };
}

const CALLOUTS = {
  note: {
    label: "Note",
    // Circle with an "i".
    icon: ["M12 16v-4", "M12 8h.01"],
    circle: true,
  },
  warning: {
    label: "Warning",
    // Triangle with a "!".
    icon: ["m21.73 18-8-14a2 2 0 0 0-3.48 0l-8 14A2 2 0 0 0 4 21h16a2 2 0 0 0 1.73-3", "M12 9v4", "M12 17h.01"],
    circle: false,
  },
};

const MARKER = /^\s*\[!([A-Za-z]+)\][ \t]*\n?/;

/**
 * Notes and warnings. In Markdown:
 *
 *   > **Label:** text            a note: a blockquote that opens with bold text
 *   > [!WARNING]                 a warning: the marker on the first line, then the text
 *   > **Label:** text
 *
 * `[!NOTE]` is also accepted; any other marker fails the build. A blockquote that opens with neither
 * stays a quotation. The result is `<aside class="callout callout-note|callout-warning" role="note">`
 * with a visible "Note" or "Warning" label and an icon. llms.txt keeps the Markdown as written.
 */
export function rehypeCallouts() {
  return (tree, file) => {
    const visit = (node) => {
      if (!Array.isArray(node?.children)) return;
      node.children.forEach((child, i) => {
        if (!isElement(child)) return;
        visit(child);
        if (child.tagName === "blockquote") {
          const aside = toCallout(child, file?.path ?? "a page");
          if (aside) node.children[i] = aside;
        }
      });
    };
    visit(tree);
  };
}

function toCallout(quote, where) {
  const first = quote.children.find((c) => !isBlank(c));
  if (!isElement(first, "p")) return null;

  let kind = null;
  const lead = first.children[0];
  const marker = lead?.type === "text" ? MARKER.exec(lead.value) : null;
  if (marker) {
    kind = marker[1].toLowerCase();
    if (!CALLOUTS[kind]) {
      throw new Error(`${where}: unknown callout marker [!${marker[1]}]; use [!NOTE] or [!WARNING]`);
    }
    lead.value = lead.value.slice(marker[0].length);
    if (!lead.value) first.children.shift();
    if (first.children.every(isBlank)) quote.children.splice(quote.children.indexOf(first), 1);
  } else if (isElement(first.children.find((c) => !isBlank(c)), "strong")) {
    kind = "note";
  } else {
    return null;
  }

  const { label, icon, circle } = CALLOUTS[kind];
  const paths = icon.map((d) => ({ type: "element", tagName: "path", properties: { d }, children: [] }));
  if (circle) paths.unshift({ type: "element", tagName: "circle", properties: { cx: 12, cy: 12, r: 10 }, children: [] });
  return {
    type: "element",
    tagName: "aside",
    properties: { className: ["callout", `callout-${kind}`], role: "note" },
    children: [
      {
        type: "element",
        tagName: "p",
        properties: { className: ["callout-label"], dataPagefindIgnore: "" },
        children: [
          {
            type: "element",
            tagName: "svg",
            properties: {
              viewBox: "0 0 24 24",
              width: 16,
              height: 16,
              fill: "none",
              stroke: "currentColor",
              strokeWidth: 2,
              strokeLinecap: "round",
              strokeLinejoin: "round",
              ariaHidden: "true",
              focusable: "false",
            },
            children: paths,
          },
          { type: "text", value: label },
        ],
      },
      ...quote.children,
    ],
  };
}
