export type Inline = { text: string; bold: boolean };
export type Block =
  | { kind: "p"; inline: Inline[] }
  | { kind: "li"; marker: string; inline: Inline[] }
  | { kind: "row"; cells: Inline[][]; head: boolean };

/** Splits "a **b** c" into runs; an unclosed ** stays as plain text. */
export function inline(text: string): Inline[] {
  const runs: Inline[] = [];
  text.split(/(\*\*[^*]+\*\*)/g).forEach((part) => {
    if (!part) return;
    const m = /^\*\*([^*]+)\*\*$/.exec(part);
    runs.push({ text: m ? m[1] : part, bold: !!m });
  });
  return runs;
}

/**
 * The little Markdown the coach writes: **bold**, "-" / "*" / "1." lists and | tables |. Headings lose their #, everything else
 * is plain text. Kept tiny on purpose (no dependency) and total: any string renders.
 */
export function parseMarkdown(src: string): Block[] {
  const blocks: Block[] = [];
  let tableRow = 0;
  for (const raw of src.split("\n")) {
    const line = raw.trim();
    if (!line) { tableRow = 0; continue; }
    if (line.startsWith("|")) {
      const cells = line.replace(/^\||\|$/g, "").split("|").map((c) => c.trim());
      if (cells.every((c) => /^:?-{2,}:?$/.test(c))) continue; // the |---|---| separator
      blocks.push({ kind: "row", cells: cells.map(inline), head: tableRow === 0 });
      tableRow++;
      continue;
    }
    tableRow = 0;
    const li = /^([-*•]|\d+[.)])\s+(.*)$/.exec(line);
    if (li) blocks.push({ kind: "li", marker: /\d/.test(li[1]) ? li[1] : "•", inline: inline(li[2]) });
    else blocks.push({ kind: "p", inline: inline(line.replace(/^#{1,6}\s+/, "")) });
  }
  return blocks;
}
