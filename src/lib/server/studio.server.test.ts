import { randomBytes, randomUUID } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { getSql } from "@/lib/db";
import { purgeUserData } from "./account-deletion.server";
import {
  MAX_VERSIONS,
  deleteDocument,
  listDocuments,
  readDocument,
  saveDocument,
  stepDocument,
} from "./studio.server";

const newUser = () => `test-${randomUUID()}`;
const note = (title: string, body = "b") => ({ title, format: "text", body });
beforeEach(() => {
  process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString("base64");
  delete process.env.APP_ENCRYPTION_KEY_PREVIOUS;
});

async function saved(...args: Parameters<typeof saveDocument<"artifact">>) {
  const result = await saveDocument(...args);
  if (!result.ok) throw new Error(result.message);
  return result.document;
}

describe("studio documents", () => {
  it("creates, lists and reads a document without storing its content in the clear", async () => {
    const owner = newUser();
    const doc = await saved(owner, { kind: "artifact", content: note("Plan", "teal-otter-41") });
    expect(doc).toMatchObject({ head: 1, canUndo: false, canRedo: false, projectId: null });
    expect(await listDocuments(owner)).toMatchObject({ documents: [{ id: doc.id, title: "Plan" }] });
    const sql = await getSql();
    const rows = await sql`select * from studio_documents d
      join studio_versions v on v.document_id = d.id where d.id = ${doc.id}`;
    expect(JSON.stringify(rows)).not.toMatch(/teal-otter|Plan/);
  });

  it("undoes, redoes, and drops the abandoned versions on the next save", async () => {
    const owner = newUser();
    const { id } = await saved(owner, { kind: "artifact", content: note("one") });
    await saved(owner, { kind: "artifact", id, head: 1, content: note("two") });
    await saved(owner, { kind: "artifact", id, head: 2, content: note("three") });
    const back = await stepDocument(owner, "artifact", id, 3, "undo");
    expect(back).toMatchObject({ document: { content: { title: "two" }, canRedo: true } });
    const redo = await stepDocument(owner, "artifact", id, 2, "redo");
    expect(redo).toMatchObject({ document: { content: { title: "three" }, canRedo: false } });
    await stepDocument(owner, "artifact", id, 3, "undo");
    const branch = await saved(owner, { kind: "artifact", id, head: 2, content: note("four") });
    expect(branch).toMatchObject({ content: { title: "four" }, canUndo: true, canRedo: false });
    expect(await stepDocument(owner, "artifact", id, branch.head, "undo")).toMatchObject({
      document: { content: { title: "two" } },
    });
  });

  it("refuses a stale save and an invalid one, and keeps the working version", async () => {
    const owner = newUser();
    const { id } = await saved(owner, { kind: "artifact", content: note("good") });
    await saved(owner, { kind: "artifact", id, head: 1, content: note("newer") });
    expect(
      await saveDocument(owner, { kind: "artifact", id, head: 1, content: note("stale") }),
    ).toMatchObject({ ok: false, reason: "conflict" });
    expect(
      await saveDocument(owner, { kind: "artifact", id, head: 2, content: { title: "" } }),
    ).toMatchObject({ ok: false, reason: "invalid" });
    expect(await readDocument(owner, "artifact", id)).toMatchObject({
      document: { head: 2, content: { title: "newer" } },
    });
  });

  it(`keeps the latest ${MAX_VERSIONS} versions`, async () => {
    const owner = newUser();
    let doc = await saved(owner, { kind: "artifact", content: note("v1") });
    for (let i = 2; i <= MAX_VERSIONS + 3; i += 1)
      doc = await saved(owner, {
        kind: "artifact",
        id: doc.id,
        head: doc.head,
        content: note(`v${i}`),
      });
    const sql = await getSql();
    const [row] = await sql<{ n: number; first: number }>`
      select count(*)::int as n, min(version)::int as first from studio_versions
      where document_id = ${doc.id}`;
    expect(row).toEqual({ n: MAX_VERSIONS, first: 4 });
  });

  it("hides, protects and refuses to link another user's documents", async () => {
    const owner = newUser();
    const other = newUser();
    const { id } = await saved(owner, { kind: "artifact", content: note("private") });
    const project = await saveDocument(owner, {
      kind: "project",
      content: { title: "P", description: "" },
    });
    if (!project.ok) throw new Error(project.message);
    const gone = { ok: false, reason: "not_found" };
    expect(await listDocuments(other)).toEqual({ ok: true, documents: [] });
    expect(await readDocument(other, "artifact", id)).toMatchObject(gone);
    expect(
      await saveDocument(other, { kind: "artifact", id, head: 1, content: note("x") }),
    ).toMatchObject(gone);
    expect(await stepDocument(other, "artifact", id, 1, "undo")).toMatchObject(gone);
    expect(await deleteDocument(other, id)).toMatchObject(gone);
    expect(
      await saveDocument(other, {
        kind: "artifact",
        projectId: project.document.id,
        content: note("x"),
      }),
    ).toMatchObject({ ok: false, reason: "invalid" });
    expect(await readDocument(owner, "agent", id)).toMatchObject(gone);
    expect(await readDocument(owner, "artifact", id)).toMatchObject({ ok: true });
  });

  it("keeps a deleted project's documents, unlinked, and purges all with the account", async () => {
    const owner = newUser();
    const project = await saveDocument(owner, {
      kind: "project",
      content: { title: "P", description: "" },
    });
    if (!project.ok) throw new Error(project.message);
    const projectId = project.document.id;
    const { id } = await saved(owner, { kind: "artifact", projectId, content: note("in") });
    expect(await deleteDocument(owner, projectId)).toEqual({ ok: true });
    expect(await readDocument(owner, "artifact", id)).toMatchObject({
      document: { projectId: null },
    });
    expect((await purgeUserData(owner)).deleted.studio_documents).toBe(1);
    const sql = await getSql();
    expect(await sql`select 1 from studio_versions where document_id = ${id}`).toEqual([]);
  });

  it("fails closed without a key and reports a lost one", async () => {
    const owner = newUser();
    const { id } = await saved(owner, { kind: "artifact", content: note("sealed") });
    vi.spyOn(console, "error").mockImplementationOnce(() => {});
    process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    expect(await readDocument(owner, "artifact", id)).toMatchObject({ reason: "unreadable" });
    expect(await listDocuments(owner)).toMatchObject({ documents: [{ id, title: null }] });
    delete process.env.APP_ENCRYPTION_KEY;
    expect(await saveDocument(owner, { kind: "artifact", content: note("x") })).toMatchObject({
      reason: "encryption_not_configured",
    });
  });
});
