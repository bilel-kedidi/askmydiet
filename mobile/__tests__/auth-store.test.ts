import { queryClient } from "@/api/queryClient";
import { configureClient } from "@/api/client";
import { tokenStorage } from "@/lib/tokenStorage";
import { useAuth } from "@/stores/auth";

const user = { id: "u1", email: "a@b.co", name: null, time_zone: "UTC", unit_system: "metric" };
const json = (status: number, body?: unknown) => ({ status, ok: status < 400, text: async () => (body === undefined ? "" : JSON.stringify(body)) });

beforeEach(async () => {
  await tokenStorage.clear();
  configureClient({ token: null });
  useAuth.setState({ status: "loading", user: null });
});

it("hydrates as signed out without a stored token", async () => {
  await useAuth.getState().hydrate();
  expect(useAuth.getState().status).toBe("signedOut");
});

it("hydrates as signed in with a valid stored token", async () => {
  await tokenStorage.set("tok");
  globalThis.fetch = jest.fn().mockResolvedValue(json(200, user)) as never;
  await useAuth.getState().hydrate();
  expect(useAuth.getState()).toMatchObject({ status: "signedIn", user });
});

it("clears an expired token on hydrate", async () => {
  await tokenStorage.set("expired");
  globalThis.fetch = jest.fn().mockResolvedValue(json(401, { error: { code: "unauthorized", message: "x" } })) as never;
  await useAuth.getState().hydrate();
  expect(useAuth.getState().status).toBe("signedOut");
  expect(await tokenStorage.get()).toBeNull();
});

it("keeps the token when the server is unreachable at launch", async () => {
  await tokenStorage.set("tok");
  globalThis.fetch = jest.fn().mockRejectedValue(new TypeError("offline")) as never;
  await useAuth.getState().hydrate();
  expect(useAuth.getState().status).toBe("signedOut");
  expect(await tokenStorage.get()).toBe("tok");
});

it("logs in, stores the token, and logs out", async () => {
  globalThis.fetch = jest.fn().mockResolvedValueOnce(json(200, { user, token: "new" })).mockResolvedValueOnce(json(204)) as never;

  await useAuth.getState().login("a@b.co", "password123");
  expect(useAuth.getState().status).toBe("signedIn");
  expect(await tokenStorage.get()).toBe("new");

  await useAuth.getState().logout();
  expect(useAuth.getState()).toMatchObject({ status: "signedOut", user: null });
  expect(await tokenStorage.get()).toBeNull();
});

it("sends the device time zone on signup", async () => {
  const fetchMock = jest.fn().mockResolvedValue(json(201, { user, token: "t" }));
  globalThis.fetch = fetchMock as never;
  await useAuth.getState().signup({ email: "a@b.co", password: "password123" });
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).user.time_zone).toBeTruthy();
});

it("empties the query cache when a different account signs in or out", async () => {
  queryClient.setQueryData(["coach"], { messages: ["from the previous user"] });
  globalThis.fetch = jest.fn().mockResolvedValue(json(201, { user, token: "tok" })) as never;
  await useAuth.getState().signup({ email: "new@b.co", password: "password123", name: "" });
  expect(queryClient.getQueryData(["coach"])).toBeUndefined();

  queryClient.setQueryData(["coach"], { messages: ["from this user"] });
  globalThis.fetch = jest.fn().mockResolvedValue(json(204)) as never;
  await useAuth.getState().logout();
  expect(queryClient.getQueryData(["coach"])).toBeUndefined();
});

it("saves the plan with the new token before switching to the signed-in screens", async () => {
  globalThis.fetch = jest.fn().mockResolvedValue(json(201, { user, token: "fresh" })) as never;
  let statusDuringSave: string | undefined;
  let tokenDuringSave: string | null = null;
  await useAuth.getState().signup({
    email: "a@b.co", password: "password123", unitSystem: "imperial",
    beforeStart: async () => {
      statusDuringSave = useAuth.getState().status;
      tokenDuringSave = await tokenStorage.get();
    },
  });
  expect(statusDuringSave).toBe("loading");
  expect(tokenDuringSave).toBe("fresh");
  expect(useAuth.getState().status).toBe("signedIn");
  const body = JSON.parse((globalThis.fetch as jest.Mock).mock.calls[0][1].body);
  expect(body.user.unit_system).toBe("imperial");
});
