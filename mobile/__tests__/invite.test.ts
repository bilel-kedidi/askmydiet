import { parseInviteToken } from "@/lib/invite";

describe("parseInviteToken", () => {
  it("reads the token from the app's join link", () => {
    expect(parseInviteToken("coachdiet://join?token=AbC123xyz789QrStUvWx")).toBe("AbC123xyz789QrStUvWx");
    expect(parseInviteToken("  coachdiet://join?label=x&token=AbC123xyz789 ")).toBe("AbC123xyz789");
  });

  it("ignores anything else", () => {
    for (const data of ["", "hello", "https://example.com/join?token=AbC123xyz789", "coachdiet://join?token=", "coachdiet://join?token=a/../b", "coachdiet://other?token=AbC123xyz789"]) {
      expect(parseInviteToken(data)).toBeNull();
    }
  });
});
