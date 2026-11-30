import { backgroundResult } from "@/api/aiRequests";
import { api, ApiError } from "@/api/client";
import { estimateMeal, generateRecipes } from "@/api/meals";
import { recipePhotoPath } from "@/lib/recipePhoto";

jest.mock("@/api/client", () => {
  const actual = jest.requireActual("@/api/client");
  return { ...actual, api: { get: jest.fn(), post: jest.fn(), upload: jest.fn() } };
});
jest.mock("expo-file-system", () => ({ File: class { uri: string; constructor(uri: string) { this.uri = uri; } } }));
const mockApi = api as unknown as { get: jest.Mock; post: jest.Mock; upload: jest.Mock };

beforeEach(() => { jest.useFakeTimers(); mockApi.get.mockReset(); mockApi.post.mockReset(); mockApi.upload.mockReset(); });
afterEach(() => jest.useRealTimers());

async function run<T>(promise: Promise<T>): Promise<T> {
  let outcome: { ok: true; value: T } | { ok: false; error: unknown } | undefined;
  promise.then((value) => { outcome = { ok: true, value }; }, (error) => { outcome = { ok: false, error }; });
  while (!outcome) await jest.advanceTimersByTimeAsync(500);
  if (!outcome.ok) throw outcome.error;
  return outcome.value;
}

const pending = { id: "a1", kind: "meal_estimate", status: "pending" as const };
const estimate = { estimate: { name: "Oatmeal", calories: 250 }, photo_signed_id: null };

it("asks for a background estimate and polls until it is done", async () => {
  mockApi.upload.mockResolvedValue(pending);
  mockApi.get.mockResolvedValueOnce(pending).mockResolvedValueOnce({ id: "a1", status: "done", result: estimate });

  await expect(run(estimateMeal({ description: "porridge" }))).resolves.toEqual(estimate);
  expect(mockApi.upload.mock.calls[0][1].get("background")).toBe("1");
  expect(mockApi.get).toHaveBeenCalledWith("/ai_requests/a1");
});

it("takes the answer directly from a server without background requests", async () => {
  mockApi.upload.mockResolvedValue(estimate);
  await expect(estimateMeal({ description: "porridge" })).resolves.toEqual(estimate);

  mockApi.post.mockResolvedValue({ data: [], dropped: 0 });
  await expect(generateRecipes()).resolves.toEqual({ data: [], dropped: 0 });
  expect(mockApi.get).not.toHaveBeenCalled();
});

it("sends the meal type with a recipe batch", async () => {
  mockApi.post.mockResolvedValue(pending);
  mockApi.get.mockResolvedValue({ id: "a1", status: "done", result: { data: [], dropped: 1 } });

  await expect(run(generateRecipes("lunch"))).resolves.toEqual({ data: [], dropped: 1 });
  expect(mockApi.post).toHaveBeenCalledWith("/recipe_catalog", { background: true, meal_type: "lunch" });
});

it("throws the server's failure as the error the direct call would give", async () => {
  mockApi.get.mockResolvedValue({ id: "a1", status: "failed", error: { code: "rate_limited", message: "limit", status: 429, details: { reason: "daily_recipe_catalog", upgrade: true } } });

  const error = (await run(backgroundResult(pending)).catch((e) => e)) as ApiError;
  expect(error).toBeInstanceOf(ApiError);
  expect(error).toMatchObject({ status: 429, code: "rate_limited" });
  expect(error.upgradeRequired).toBe(true);
});

it("uses the server's own words for a code the app has no text for", async () => {
  mockApi.get.mockResolvedValue({ id: "a1", status: "failed", error: { code: "something_new", message: "Server says no", status: 503 } });
  await expect(run(backgroundResult(pending))).rejects.toMatchObject({ message: "Server says no" });
});

it("survives brief errors and a rate limit, and gives up after three errors in a row", async () => {
  mockApi.get
    .mockRejectedValueOnce(new ApiError(0, "network_error", "offline"))
    .mockRejectedValueOnce(new ApiError(429, "rate_limited", "slow down"))
    .mockResolvedValueOnce({ id: "a1", status: "done", result: 1 });
  await expect(run(backgroundResult<number>(pending))).resolves.toBe(1);

  mockApi.get.mockReset();
  mockApi.get.mockRejectedValue(new ApiError(0, "network_error", "offline"));
  await expect(run(backgroundResult(pending))).rejects.toMatchObject({ code: "network_error" });
  expect(mockApi.get).toHaveBeenCalledTimes(3);
});

it("times out, and stops at once when aborted", async () => {
  mockApi.get.mockResolvedValue(pending);
  await expect(run(backgroundResult(pending, { timeoutMs: 5_000 }))).rejects.toMatchObject({ code: "timeout" });

  mockApi.get.mockClear();
  const controller = new AbortController();
  const outcome = expect(backgroundResult(pending, { signal: controller.signal })).rejects.toMatchObject({ code: "aborted" });
  controller.abort();
  await jest.advanceTimersByTimeAsync(0);
  await outcome;
  expect(mockApi.get).not.toHaveBeenCalled();
});

it("builds photo URLs with the photo's version when the server gives one", () => {
  const photo = { photo_path: "/api/v1/recipes/r1/photo" };
  expect(recipePhotoPath(photo)).toBe("/api/v1/recipes/r1/photo");
  expect(recipePhotoPath(photo, { thumb: true })).toBe("/api/v1/recipes/r1/photo?size=thumb");
  expect(recipePhotoPath({ ...photo, photo_version: "b2" }, { thumb: true })).toBe("/api/v1/recipes/r1/photo?size=thumb&v=b2");
  expect(recipePhotoPath({ ...photo, photo_version: "b2" })).toBe("/api/v1/recipes/r1/photo?v=b2");
});
