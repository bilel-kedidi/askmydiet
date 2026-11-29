import { api, ApiError, configureClient } from "@/api/client";

const respond = (status: number, body?: unknown) =>
  jest.fn().mockResolvedValue({ status, ok: status < 400, text: async () => (body === undefined ? "" : JSON.stringify(body)) });

afterEach(() => configureClient({ token: null, onUnauthorized: null }));

it("sends the bearer token and JSON body", async () => {
  const fetchMock = respond(200, { ok: true });
  globalThis.fetch = fetchMock as never;
  configureClient({ token: "abc" });

  await api.post("/meal_logs", { meal_log: { name: "x" } });

  const [url, init] = fetchMock.mock.calls[0];
  expect(url).toMatch(/\/api\/v1\/meal_logs$/);
  expect(init.headers.Authorization).toBe("Bearer abc");
  expect(init.body).toBe(JSON.stringify({ meal_log: { name: "x" } }));
});

it("builds query strings and skips undefined values", async () => {
  const fetchMock = respond(200, { data: [] });
  globalThis.fetch = fetchMock as never;
  await api.get("/meal_logs", { from: "2026-10-01", to: undefined });
  expect(fetchMock.mock.calls[0][0]).toMatch(/\/meal_logs\?from=2026-10-01$/);
});

it("returns undefined for 204", async () => {
  globalThis.fetch = respond(204) as never;
  await expect(api.delete("/auth/logout")).resolves.toBeUndefined();
});

it("turns API errors into ApiError with field messages", async () => {
  globalThis.fetch = respond(422, { error: { code: "validation_failed", message: "Validation failed", details: { calories: ["must be greater than or equal to 0"] } } }) as never;

  const err = (await api.post("/meal_logs", {}).catch((e: ApiError) => e)) as ApiError;
  expect(err).toBeInstanceOf(ApiError);
  expect(err.status).toBe(422);
  expect(err.fieldError("calories")).toBe("Calories must be greater than or equal to 0");
});

it("calls onUnauthorized on 401 when a token was sent", async () => {
  const onUnauthorized = jest.fn();
  configureClient({ token: "stale", onUnauthorized });
  globalThis.fetch = respond(401, { error: { code: "unauthorized", message: "Invalid or missing token" } }) as never;

  await expect(api.get("/account")).rejects.toMatchObject({ status: 401 });
  expect(onUnauthorized).toHaveBeenCalledTimes(1);
});

it("does not treat a failed login as a session expiry", async () => {
  const onUnauthorized = jest.fn();
  configureClient({ token: "stale", onUnauthorized });
  globalThis.fetch = respond(401, { error: { code: "invalid_credentials", message: "Google sign-in failed" } }) as never;

  await expect(api.post("/auth/google", {}, false)).rejects.toMatchObject({ code: "invalid_credentials" });
  expect(onUnauthorized).not.toHaveBeenCalled();
});

it("maps network failures", async () => {
  globalThis.fetch = jest.fn().mockRejectedValue(new TypeError("Network request failed")) as never;
  await expect(api.get("/account")).rejects.toMatchObject({ code: "network_error" });
});

it("keeps the status when a proxy answers with an HTML error page", async () => {
  for (const status of [429, 502]) {
    globalThis.fetch = jest.fn().mockResolvedValue({ status, ok: false, text: async () => "<html><body>error</body></html>" }) as never;
    const err = await api.get("/account").catch((e: ApiError) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status, code: "unknown" });
  }
});
