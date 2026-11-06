import { parseInviteToken } from "@/lib/invite";

describe("parseInviteToken", () => {
  it("reads the token from the app's join link", () => {
    expect(parseInviteToken("askmydiet://join?token=AbC123xyz789QrStUvWx")).toBe("AbC123xyz789QrStUvWx");
    expect(parseInviteToken("  askmydiet://join?label=x&token=AbC123xyz789 ")).toBe("AbC123xyz789");
  });

  it("ignores anything else", () => {
    for (const data of ["", "hello", "https://example.com/join?token=AbC123xyz789", "askmydiet://join?token=", "askmydiet://join?token=a/../b", "askmydiet://other?token=AbC123xyz789"]) {
      expect(parseInviteToken(data)).toBeNull();
    }
  });
});
