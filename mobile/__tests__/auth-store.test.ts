import { queryClient } from "@/api/queryClient";
import { configureClient } from "@/api/client";
import { tokenStorage } from "@/lib/tokenStorage";
import { useAuth } from "@/stores/auth";

jest.mock("@/lib/googleSignIn", () => ({ getGoogleIdToken: jest.fn().mockResolvedValue("google-id-token") }));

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

it("signs in with Google, stores the token, and logs out", async () => {
  globalThis.fetch = jest.fn().mockResolvedValueOnce(json(200, { user, token: "new" })).mockResolvedValueOnce(json(204)) as never;

  await useAuth.getState().signInWithGoogle();
  expect(useAuth.getState().status).toBe("signedIn");
  expect(await tokenStorage.get()).toBe("new");
  expect((globalThis.fetch as jest.Mock).mock.calls[0][0]).toContain("/auth/google");
  expect(JSON.parse((globalThis.fetch as jest.Mock).mock.calls[0][1].body).id_token).toBe("google-id-token");

  await useAuth.getState().logout();
  expect(useAuth.getState()).toMatchObject({ status: "signedOut", user: null });
  expect(await tokenStorage.get()).toBeNull();
});

it("sends the device time zone with the Google token", async () => {
  const fetchMock = jest.fn().mockResolvedValue(json(201, { user, token: "t" }));
  globalThis.fetch = fetchMock as never;
  await useAuth.getState().signInWithGoogle();
  expect(JSON.parse(fetchMock.mock.calls[0][1].body).time_zone).toBeTruthy();
});

it("stays signed out when the Google sheet is closed", async () => {
  const { getGoogleIdToken } = jest.requireMock("@/lib/googleSignIn");
  getGoogleIdToken.mockRejectedValueOnce(new Error("cancelled"));
  globalThis.fetch = jest.fn() as never;
  await expect(useAuth.getState().signInWithGoogle()).rejects.toThrow("cancelled");
  expect(globalThis.fetch).not.toHaveBeenCalled();
  expect(useAuth.getState().status).toBe("loading");
});

it("empties the query cache when a different account signs in or out", async () => {
  queryClient.setQueryData(["coach"], { messages: ["from the previous user"] });
  globalThis.fetch = jest.fn().mockResolvedValue(json(201, { user, token: "tok" })) as never;
  await useAuth.getState().signInWithGoogle();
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
  await useAuth.getState().signInWithGoogle({
    unitSystem: "imperial",
    beforeStart: async () => {
      statusDuringSave = useAuth.getState().status;
      tokenDuringSave = await tokenStorage.get();
    },
  });
  expect(statusDuringSave).toBe("loading");
  expect(tokenDuringSave).toBe("fresh");
  expect(useAuth.getState().status).toBe("signedIn");
  const body = JSON.parse((globalThis.fetch as jest.Mock).mock.calls[0][1].body);
  expect(body.unit_system).toBe("imperial");
});
