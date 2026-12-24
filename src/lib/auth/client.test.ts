import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { authClient, signInWithProvider, signOut } from "./client";

const fetchMock = vi.fn<typeof fetch>();
const reply = (body: unknown, status = 200) =>
  Promise.resolve(new Response(JSON.stringify(body), { status }));
const refusal = (code: string, message: string, status: number) =>
  reply({ ok: false, error: { name: "Error", code, message } }, status);

beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => {
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

function sent(index = 0) {
  const [path, init] = fetchMock.mock.calls[index];
  return { path, method: init?.method, body: init?.body && JSON.parse(String(init.body)) };
}

it("does not navigate or claim signout when the server rejects it", async () => {
  const location = { href: "/profile" };
  vi.stubGlobal("window", { location });
  fetchMock.mockReturnValueOnce(refusal("AUTH_UNAVAILABLE", "Synthetic unavailable", 503));
  await expect(signOut()).rejects.toThrow("Synthetic unavailable");
  expect(location.href).toBe("/profile");
  fetchMock.mockReturnValueOnce(reply({ ok: true, result: {} }));
  await signOut();
  expect(location.href).toBe("/");
});

it("passes sanitized success and recovery destinations to the provider", async () => {
  const location = { href: "/login" };
  vi.stubGlobal("window", { location });
  fetchMock.mockReturnValueOnce(
    reply({ ok: true, result: { url: "https://provider.example.invalid/authorize" } }),
  );
  await signInWithProvider("google", { callbackURL: "/docs/../profile?tab=sessions" });
  expect(sent()).toEqual({
    path: "/api/auth/oauth/google/start",
    method: "POST",
    body: {
      callbackURL: "/profile?tab=sessions",
      errorCallbackURL: "/login?next=%2Fprofile%3Ftab%3Dsessions",
    },
  });
  expect(location.href).toBe("https://provider.example.invalid/authorize");
});

it("reports a provider start failure instead of leaving the caller busy indefinitely", async () => {
  fetchMock.mockReturnValueOnce(reply({ ok: true, result: {} }));
  await expect(signInWithProvider("google")).rejects.toThrow("Sign-in did not start");
});

it("returns a refusal with its code and status, and rejects only when nothing answered", async () => {
  fetchMock.mockReturnValueOnce(refusal("SESSION_NOT_FRESH", "Sign in again", 403));
  expect((await authClient.listSessions()).error).toMatchObject({
    code: "SESSION_NOT_FRESH",
    status: 403,
    message: "Sign in again",
  });
  fetchMock.mockRejectedValueOnce(new TypeError("offline"));
  await expect(authClient.listSessions()).rejects.toThrow("offline");
});

it("revokes a session by id", async () => {
  fetchMock.mockReturnValueOnce(reply({ ok: true, result: {} }));
  await authClient.revokeSession({ id: "session-1" });
  expect(sent()).toEqual({
    path: "/api/auth/sessions/revoke",
    method: "POST",
    body: { id: "session-1" },
  });
});
