/**
 * The browser's client for the Rust server (server/): `serverFn(name)` is one
 * function of the contract, typed by the generated `ServerFunctions` map, and
 * `apiRequest` is the call under it, shared with the auth client.
 *
 * Wire: `POST /api/fn/<name>` with the input itself as the JSON body. The reply is
 * `{"ok":true,"result"}` or `{"ok":false,"error":{name,code,message}}`. Input
 * validation, sign-in and authorization all happen on the server.
 */
import { staticSite } from "@/lib/static-site";
import type { ErrorBody, ServerFunctionName, ServerFunctions } from "./generated";

/** A refusal from the server, or a reply that was not the API's JSON (`code: "BAD_REPLY"`). */
export class ApiError extends Error {
  readonly code: string;
  readonly status: number;
  constructor(error: ErrorBody, status: number) {
    super(error.message);
    this.name = error.name;
    this.code = error.code;
    this.status = status;
  }
}

type Reply<T> = { ok: true; result: T } | { ok: false; error: ErrorBody };

function isReply(value: unknown): value is Reply<unknown> {
  if (!value || typeof value !== "object" || !("ok" in value)) return false;
  if (value.ok === true) return "result" in value;
  const error = "error" in value ? (value.error as Partial<ErrorBody> | null) : null;
  return value.ok === false && typeof error?.message === "string";
}

export interface ApiRequest {
  method?: "GET" | "POST";
  /** Sent as JSON. A POST without one sends `null`, the contract's "no input". */
  body?: unknown;
  signal?: AbortSignal;
}

/** Call an enveloped `/api/*` route. Rejects with `ApiError`, or as `fetch` does when offline. */
export async function apiRequest<T>(
  path: string,
  { method = "POST", body = null, signal }: ApiRequest = {},
): Promise<T> {
  // Static pages show a notice instead of calling (src/lib/static-site.ts); one that
  // slips through must not reach for a server that does not exist.
  if (staticSite) throw new Error("This static copy of the site has no server to call.");
  const response = await fetch(path, {
    method,
    headers: {
      Accept: "application/json",
      ...(method === "POST" ? { "Content-Type": "application/json" } : {}),
    },
    ...(method === "POST" ? { body: JSON.stringify(body) } : {}),
    credentials: "same-origin",
    signal,
  });
  const reply: unknown = await response.json().catch(() => null);
  if (!isReply(reply))
    throw new ApiError(
      {
        name: "Error",
        code: "BAD_REPLY",
        message: `The server did not answer (${response.status}). Try again.`,
      },
      response.status,
    );
  if (!reply.ok) throw new ApiError(reply.error, response.status);
  return reply.result as T;
}

type Input<N extends ServerFunctionName> = ServerFunctions[N]["input"];
type CallArgs<N extends ServerFunctionName> =
  Input<N> extends null
    ? [options?: { signal?: AbortSignal }]
    : [options: { data: Input<N>; signal?: AbortSignal }];

/** One contract function as a typed call: `serverFn("workspace.addNote")({ data })`. */
export function serverFn<N extends ServerFunctionName>(name: N) {
  return (...[options]: CallArgs<N>): Promise<ServerFunctions[N]["result"]> =>
    apiRequest(`/api/fn/${name}`, {
      body: options && "data" in options ? options.data : null,
      signal: options?.signal,
    });
}
