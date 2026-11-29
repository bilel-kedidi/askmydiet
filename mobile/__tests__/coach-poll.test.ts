import { api, ApiError } from "@/api/client";
import { pollCoachReply, sendCoachMessage } from "@/api/coach";
import type { CoachMessage } from "@/api/types";

jest.mock("@/api/client", () => {
  const actual = jest.requireActual("@/api/client");
  return { ...actual, api: { get: jest.fn(), post: jest.fn(), upload: jest.fn() } };
});
jest.mock("expo-file-system", () => ({ File: class { uri: string; constructor(uri: string) { this.uri = uri; } } }));
const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock; upload: jest.Mock };

const message = (over: Partial<CoachMessage> = {}): CoachMessage => ({
  id: "r1", role: "assistant", kind: "chat", status: "streaming", error_code: null, content: "", tool_events: [], created_at: "2026-10-25T10:00:00Z", proposals: [], recipes: [], ...over,
});

beforeEach(() => { jest.useFakeTimers(); mockApi.get.mockReset(); mockApi.post.mockReset(); });
afterEach(() => jest.useRealTimers());

// Runs the poll to completion, advancing the fake clock whenever it sleeps. The outcome is captured first so a
// rejection is never left unhandled while the clock advances.
async function run<T>(promise: Promise<T>): Promise<T> {
  let outcome: { ok: true; value: T } | { ok: false; error: unknown } | undefined;
  promise.then((value) => { outcome = { ok: true, value }; }, (error) => { outcome = { ok: false, error }; });
  while (!outcome) await jest.advanceTimersByTimeAsync(700);
  if (!outcome.ok) throw outcome.error;
  return outcome.value;
}

describe("sendCoachMessage", () => {
  it("posts the text and returns the saved message with the streaming placeholder", async () => {
    mockApi.post.mockResolvedValue({ message: message({ role: "user", status: "complete", content: "hi" }), reply: message() });
    const res = await sendCoachMessage("hi");
    expect(mockApi.post).toHaveBeenCalledWith("/coach/conversation/messages", { message: "hi" });
    expect(res.reply.status).toBe("streaming");
  });

  it("targets a specific chat when one is open", async () => {
    mockApi.post.mockResolvedValue({ message: message({ role: "user", status: "complete" }), reply: message() });
    await sendCoachMessage("hi", "chat-1");
    expect(mockApi.post).toHaveBeenCalledWith("/coach/conversation/messages", { message: "hi", conversation_id: "chat-1" });
  });
});

describe("sendCoachMessage with a photo", () => {
  it("uploads the picture and text as multipart", async () => {
    mockApi.upload.mockResolvedValue({ message: message({ role: "user", status: "complete" }), reply: message() });
    await sendCoachMessage("is this ok?", "chat-1", "file:///meal.jpg");

    expect(mockApi.post).not.toHaveBeenCalled();
    const [path, form] = mockApi.upload.mock.calls[0];
    expect(path).toBe("/coach/conversation/messages");
    expect(form.get("message")).toBe("is this ok?");
    expect(form.get("conversation_id")).toBe("chat-1");
    expect(form.get("photo")).toBeTruthy();
  });

  it("allows a picture with no text", async () => {
    mockApi.upload.mockResolvedValue({ message: message({ role: "user", status: "complete" }), reply: message() });
    await sendCoachMessage("", null, "file:///meal.jpg");
    expect(mockApi.upload.mock.calls.at(-1)[1].get("message")).toBeNull();
  });
});

describe("pollCoachReply", () => {
  it("reports each update and resolves with the completed reply", async () => {
    mockApi.get
      .mockResolvedValueOnce(message({ content: "Hel" }))
      .mockResolvedValueOnce(message({ content: "Hello", tool_events: [{ name: "log_water", summary: "Logged water: 250 ml" }] }))
      .mockResolvedValueOnce(message({ content: "Hello there", status: "complete" }));
    const updates: string[] = [];

    const final = await run(pollCoachReply("r1", { onUpdate: (m) => updates.push(m.content) }));

    expect(updates).toEqual(["Hel", "Hello", "Hello there"]);
    expect(final).toMatchObject({ status: "complete", content: "Hello there" });
    expect(mockApi.get).toHaveBeenCalledWith("/coach/messages/r1");
  });

  it("resolves (not throws) with a failed reply so the screen can say so", async () => {
    mockApi.get.mockResolvedValueOnce(message({ status: "failed", error_code: "coach_unavailable" }));
    expect(await run(pollCoachReply("r1", { onUpdate: jest.fn() }))).toMatchObject({ status: "failed" });
  });

  it("survives a brief network blip", async () => {
    mockApi.get
      .mockRejectedValueOnce(new ApiError(0, "network_error", "offline"))
      .mockRejectedValueOnce(new ApiError(503, "unavailable", "busy"))
      .mockResolvedValueOnce(message({ status: "complete", content: "ok" }));
    expect(await run(pollCoachReply("r1", { onUpdate: jest.fn() }))).toMatchObject({ content: "ok" });
  });

  it("gives up after three network errors in a row", async () => {
    mockApi.get.mockRejectedValue(new ApiError(0, "network_error", "offline"));
    await expect(run(pollCoachReply("r1", { onUpdate: jest.fn() }))).rejects.toMatchObject({ code: "network_error" });
    expect(mockApi.get).toHaveBeenCalledTimes(3);
  });

  it("does not retry a 404 or a 401", async () => {
    mockApi.get.mockRejectedValue(new ApiError(404, "not_found", "gone"));
    await expect(run(pollCoachReply("r1", { onUpdate: jest.fn() }))).rejects.toMatchObject({ status: 404 });
    expect(mockApi.get).toHaveBeenCalledTimes(1);
  });

  it("times out if the reply never finishes", async () => {
    mockApi.get.mockResolvedValue(message({ content: "..." }));
    await expect(run(pollCoachReply("r1", { onUpdate: jest.fn(), timeoutMs: 3_000 }))).rejects.toMatchObject({ code: "timeout" });
  });

  // Times (ms from the start) at which the app asked for the reply, for a reply that completes after `ms`.
  async function pollTimes(ms: number, reply: (elapsed: number) => Partial<CoachMessage>) {
    const started = Date.now();
    const times: number[] = [];
    mockApi.get.mockImplementation(async () => {
      const elapsed = Date.now() - started;
      times.push(elapsed);
      return message(elapsed >= ms ? { status: "complete", content: "done" } : reply(elapsed));
    });
    await run(pollCoachReply("r1", { onUpdate: jest.fn() }));
    return times;
  }
  const gaps = (times: number[]) => times.slice(1).map((at, i) => at - times[i]);

  it("slows down to 2 s while nothing changes", async () => {
    const times = await pollTimes(30_000, () => ({ content: "" }));
    expect(gaps(times).slice(0, 5)).toEqual([700, 1050, 1575, 2000, 2000]);
    expect(times.length).toBeLessThanOrEqual(18); // every 300 ms would be about 100
  });

  it("stays at 700 ms while text keeps arriving", async () => {
    const times = await pollTimes(7_000, (elapsed) => ({ content: "x".repeat(elapsed + 1) }));
    expect(new Set(gaps(times))).toEqual(new Set([700]));
  });

  it("speeds up again when the reply moves on after a pause", async () => {
    const times = await pollTimes(12_000, (elapsed) => ({ content: elapsed < 6_000 ? "" : "x".repeat(elapsed) }));
    expect(gaps(times)).toContain(2000);
    expect(gaps(times).at(-1)).toBe(700);
  });

  it("waits 10 s and carries on when told there are too many requests, however often", async () => {
    const limited = new ApiError(429, "rate_limited", "slow down");
    const started = Date.now();
    mockApi.get
      .mockRejectedValueOnce(limited).mockRejectedValueOnce(limited).mockRejectedValueOnce(limited).mockRejectedValueOnce(limited)
      .mockResolvedValueOnce(message({ status: "complete", content: "ok" }));

    expect(await run(pollCoachReply("r1", { onUpdate: jest.fn() }))).toMatchObject({ content: "ok" });
    expect(mockApi.get).toHaveBeenCalledTimes(5);
    expect(Date.now() - started).toBeGreaterThanOrEqual(40_000);
  });

  it("still gives up at the timeout if it stays rate limited", async () => {
    mockApi.get.mockRejectedValue(new ApiError(429, "rate_limited", "slow down"));
    await expect(run(pollCoachReply("r1", { onUpdate: jest.fn(), timeoutMs: 25_000 }))).rejects.toMatchObject({ code: "timeout" });
    expect(mockApi.get.mock.calls.length).toBeLessThanOrEqual(4);
  });

  it("stops at once when aborted during a long wait", async () => {
    const controller = new AbortController();
    mockApi.get.mockRejectedValue(new ApiError(429, "rate_limited", "slow down"));
    const outcome = expect(pollCoachReply("r1", { onUpdate: jest.fn(), signal: controller.signal })).rejects.toMatchObject({ code: "aborted" });
    await jest.advanceTimersByTimeAsync(100);
    controller.abort();
    await jest.advanceTimersByTimeAsync(0);
    await outcome;
    expect(mockApi.get).toHaveBeenCalledTimes(1);
  });

  it("stops when aborted", async () => {
    const controller = new AbortController();
    mockApi.get.mockResolvedValue(message());
    const poll = pollCoachReply("r1", { onUpdate: () => controller.abort(), signal: controller.signal });
    await expect(run(poll)).rejects.toMatchObject({ code: "aborted" });
  });
});
