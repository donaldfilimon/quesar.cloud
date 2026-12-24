import { afterEach, beforeEach, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({ staticSite: false }));
vi.mock("@/lib/static-site", () => ({
  get staticSite() {
    return state.staticSite;
  },
}));
import { ApiError, serverFn } from "./client";

const fetchMock = vi.fn<typeof fetch>();
beforeEach(() => vi.stubGlobal("fetch", fetchMock));
afterEach(() => {
  state.staticSite = false;
  vi.unstubAllGlobals();
  fetchMock.mockReset();
});

it("posts the input itself and returns the result", async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ ok: true, result: null }));
  await expect(serverFn("workspace.deleteNote")({ data: 7 })).resolves.toBeNull();
  expect(fetchMock).toHaveBeenCalledWith(
    "/api/fn/workspace.deleteNote",
    expect.objectContaining({ method: "POST", body: "7", credentials: "same-origin" }),
  );
});

it("sends null for a function without input", async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ ok: true, result: [] }));
  await serverFn("workspace.listNotes")();
  expect(fetchMock.mock.calls[0][1]?.body).toBe("null");
});

it("rejects with the server's refusal", async () => {
  fetchMock.mockResolvedValueOnce(
    Response.json(
      { ok: false, error: { name: "UnauthorizedError", code: "UNAUTHORIZED", message: "No" } },
      { status: 401 },
    ),
  );
  await expect(serverFn("workspace.listNotes")()).rejects.toMatchObject({
    name: "UnauthorizedError",
    code: "UNAUTHORIZED",
    status: 401,
    message: "No",
  });
});

it.each(["<html>502</html>", "null", '{"ok":true}', '{"ok":false,"error":null}'])(
  "names a reply that is not the API's: %s",
  async (body) => {
    fetchMock.mockResolvedValueOnce(new Response(body, { status: 502 }));
    const error = await serverFn("workspace.listNotes")().catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({ code: "BAD_REPLY", status: 502 });
  },
);

it("never calls out from the static copy of the site", async () => {
  state.staticSite = true;
  await expect(serverFn("workspace.listNotes")()).rejects.toThrow("no server");
  expect(fetchMock).not.toHaveBeenCalled();
});
