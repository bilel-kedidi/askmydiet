import { ApiError } from "@/api/client";
import { createOfflineQueue } from "@/lib/offlineQueue";

const memory = () => {
  let value: string | null = null;
  return { read: async () => value, write: async (v: string) => void (value = v), peek: () => value };
};

describe("offline queue", () => {
  it("keeps meals across restarts and sends them oldest first", async () => {
    const storage = memory();
    const first = createOfflineQueue(storage);
    await first.add({ name: "Toast" });
    await first.add({ name: "Soup" });

    const afterRestart = createOfflineQueue(storage);
    expect(await afterRestart.size()).toBe(2);
    const sent: unknown[] = [];
    expect(await afterRestart.flush(async (p) => void sent.push(p.name))).toBe(2);
    expect(sent).toEqual(["Toast", "Soup"]);
    expect(await afterRestart.size()).toBe(0);
    expect(JSON.parse(storage.peek()!)).toEqual([]);
  });

  it("stops and keeps the rest while still offline or on a server error", async () => {
    const q = createOfflineQueue(memory());
    await q.add({ name: "A" });
    await q.add({ name: "B" });

    expect(await q.flush(async () => { throw new ApiError(0, "network_error", "offline"); })).toBe(0);
    expect(await q.flush(async () => { throw new ApiError(503, "unavailable", "down"); })).toBe(0);
    expect(await q.size()).toBe(2);
  });

  it("drops a meal the server will never accept and carries on", async () => {
    const q = createOfflineQueue(memory());
    await q.add({ name: "" });
    await q.add({ name: "Good" });
    const sent: unknown[] = [];

    const n = await q.flush(async (p) => {
      if (!p.name) throw new ApiError(422, "validation_failed", "invalid");
      sent.push(p.name);
    });

    expect(n).toBe(1);
    expect(sent).toEqual(["Good"]);
    expect(await q.size()).toBe(0);
  });

  it("keeps meals when the session expired (401) and notifies listeners", async () => {
    const q = createOfflineQueue(memory());
    const changed = jest.fn();
    q.subscribe(changed);
    await q.add({ name: "A" });
    expect(changed).toHaveBeenCalled();

    await q.flush(async () => { throw new ApiError(401, "unauthorized", "no"); });
    expect(await q.size()).toBe(1);
    await q.clear();
    expect(await q.size()).toBe(0);
  });
});
