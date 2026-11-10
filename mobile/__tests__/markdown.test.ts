import { parseMarkdown } from "@/lib/markdown";

describe("parseMarkdown", () => {
  it("reads bold, lists and a table", () => {
    const blocks = parseMarkdown("Ton déjeuner : **380 kcal**\n\n| Aliment | kcal |\n|---|---|\n| Riz | ~195 |\n\n- une boîte de **thon**\n2. viande");
    expect(blocks[0]).toEqual({ kind: "p", inline: [{ text: "Ton déjeuner : ", bold: false }, { text: "380 kcal", bold: true }] });
    expect(blocks.filter((b) => b.kind === "row")).toHaveLength(2);
    expect(blocks[1]).toMatchObject({ kind: "row", head: true });
    expect(blocks[2]).toMatchObject({ kind: "row", head: false });
    expect(blocks[3]).toMatchObject({ kind: "li", marker: "•" });
    expect(blocks[4]).toMatchObject({ kind: "li", marker: "2." });
  });

  it("keeps an unclosed ** as plain text and drops heading hashes", () => {
    expect(parseMarkdown("## Titre **ok")).toEqual([{ kind: "p", inline: [{ text: "Titre **ok", bold: false }] }]);
  });
});
