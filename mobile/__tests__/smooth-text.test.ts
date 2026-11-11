import { nextLength } from "@/lib/useSmoothText";

describe("nextLength", () => {
  it("advances at least one character and never passes the target", () => {
    expect(nextLength(0, 3)).toBe(1);
    expect(nextLength(3, 3)).toBe(3);
    expect(nextLength(5, 3)).toBe(3);
  });
  it("catches up faster when far behind", () => {
    expect(nextLength(0, 600)).toBe(100);
  });
});
