/**
 * Cross-language contract for the invoices `commerce.server.ts` and
 * `server/crates/quesar-services/src/commerce/repository.rs` write: how an
 * invoice id is derived, and the exact JSON that is sealed.
 *
 * Checks `server/contract/commerce-vectors.json`, or rewrites it with
 * `GEN_CONTRACT_VECTORS=1`. It needs no `wdbx` binary: the ledger is a map.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CommerceRepository } from "./commerce.server";
import type { WdbxCommerceStore } from "./commerce-wdbx.server";
import { open } from "./crypto.server";

vi.mock("./admin.server", () => ({ adminDecisionFor: async () => ({ admin: true }) }));

const FILE = new URL("../../../server/contract/commerce-vectors.json", import.meta.url);
const KEY = "6f1c3c1e-0f5e-4c57-9d0a-3f1a51a0b001";

beforeEach(() => {
  vi.stubEnv("APP_ENCRYPTION_KEY", Buffer.alloc(32, 1).toString("base64"));
  vi.useFakeTimers({ now: new Date("2026-12-24T12:00:00.000Z"), toFake: ["Date"] });
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.useRealTimers();
});

type Change = (value: string | null) => { value: string | null; result: unknown };

async function vectors() {
  const ledgers = new Map<string, string>();
  const states: string[] = [];
  const repo = new CommerceRepository({
    async update(id: string, change: Change) {
      const { value, result } = change(ledgers.get(id) ?? null);
      if (value !== null && value !== ledgers.get(id)) {
        ledgers.set(id, value);
        states.push(open(value, `commerce:${id}`));
      }
      return result;
    },
    withAccountLock: (_: string, run: () => unknown) => run(),
    accountDeleted: async () => false,
    ids: async () => [...ledgers.keys()],
  } as unknown as WdbxCommerceStore);

  const identities = [];
  for (const [userId, key] of [
    ["buyer", KEY],
    ["buyer", KEY.toUpperCase()],
    ['quote " slash \\ newline \n control \u0001 é 😀', KEY],
  ]) {
    identities.push({ userId, key, id: (await repo.create(userId, key)).id });
  }
  await repo.settle("admin", identities[0].id, 'wire "1" é');
  await repo.cancel("buyer", identities[1].id);
  await repo.unlinkAccount("buyer");
  await repo.unlinkAccount("admin");
  return { identities, states };
}

it("matches the vectors the Rust server is tested with", async () => {
  const fresh = await vectors();
  if (process.env.GEN_CONTRACT_VECTORS === "1") {
    writeFileSync(FILE, `${JSON.stringify(fresh, null, 2)}\n`);
  }
  expect(JSON.parse(readFileSync(FILE, "utf8"))).toEqual(fresh);
});
