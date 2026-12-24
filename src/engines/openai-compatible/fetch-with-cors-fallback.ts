import { requestUrl } from "obsidian";
import { assert } from "es-toolkit";
import { raceAbort } from "../../utils/async";

/**
 * Fetch, retrying with requestUrl if the connection fails (as it does for a
 * server without CORS headers). Fetch is attempted first, because only it
 * closes the connection on abort, which is what stops a local model.
 */
export async function fetchWithCorsFallback(
  input: string | URL | Request,
  init: RequestInit = {},
) {
  try {
    return await window.fetch(input, init);
  } catch (error) {
    if (init.signal?.aborted) throw error;
    return await fetchWithRequestUrl(input, init);
  }
}

async function fetchWithRequestUrl(
  input: string | URL | Request,
  { method, headers, body, signal }: RequestInit,
) {
  assert(
    !(input instanceof Request),
    "The SDK passes a URL with separate options",
  );
  assert(
    body == null || typeof body === "string" || body instanceof ArrayBuffer,
    "The SDK sends JSON text",
  );
  assert(signal, "The SDK passes a signal with every request");

  const response = await raceAbort(
    requestUrl({
      url: String(input),
      method,
      headers: Object.fromEntries(new Headers(headers)),
      body: body ?? undefined,
      throw: false,
    }),
    signal,
  );

  // The request keeps running, since requestUrl can't be stopped
  if (!response) throw new DOMException("Request aborted", "AbortError");

  return new Response(response.arrayBuffer, {
    status: response.status,
    headers: response.headers,
  });
}
