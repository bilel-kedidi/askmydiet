jest.mock("expo-router", () => ({ useRouter: () => ({ push: jest.fn() }) }));

import { ApiError } from "@/api/client";
import { resetsIn } from "@/ui/LimitCard";

describe("rate limit details", () => {
  it("reads the reason, reset time and upgrade flag from the API error", () => {
    const e = new ApiError(429, "rate_limited", "x", { reason: "daily_messages", retry_after: 3600, upgrade: true } as never);
    expect(e.limit).toEqual({ reason: "daily_messages", retryAfter: 3600, upgrade: true });
  });

  it("is null for other errors", () => {
    expect(new ApiError(422, "invalid", "x").limit).toBeNull();
  });

  it("words the reset time in hours or minutes", () => {
    expect(resetsIn(6 * 3600)).toMatch(/6/);
    expect(resetsIn(45 * 60)).toMatch(/45/);
    expect(resetsIn(undefined)).toBeTruthy();
  });
});
