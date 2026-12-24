import { execFileSync } from "child_process";
import { readFileSync } from "fs";
import { createServer, type Server } from "https";
import type { IncomingMessage, ServerResponse } from "http";
import type { AddressInfo } from "net";
import { join } from "path";

interface MockRoute {
  status: number;
  body: unknown;
  cors: boolean;
  hold: boolean;
  openRequests: number;
  capturedRequests: (Record<string, unknown> | null)[];
}

export interface MockRouteOptions {
  /** Whether responses carry headers that allow cross-origin requests */
  cors?: boolean;

  /** Never respond, so each request stays open until the client disconnects */
  hold?: boolean;
}

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "*",
};

// URLs requested by Obsidian (mocked with 404s, since tests don't need them)
const IGNORED_URLS = [
  // Obsidian update checks
  "https://raw.githubusercontent.com/obsidianmd/obsidian-releases/",
  "https://releases.obsidian.md/desktop",
  // Chromium spellcheck dictionary (Linux)
  "https://redirector.gvt1.com/edgedl/chrome/dict/",
];

/** Local HTTPS server that receives every request made during a test */
export class HttpMock {
  readonly unexpectedRequests: string[] = [];

  private readonly routes = new Map<string, MockRoute>();
  private readonly server: Server;

  constructor(certificateDir: string) {
    this.server = createServer(
      createCertificate(certificateDir),
      (request, response) => void this.handleRequest(request, response),
    );

    this.server.on("tlsClientError", () => {
      this.unexpectedRequests.push("Connection without TLS (http:// URL?)");
    });
  }

  get port() {
    return (this.server.address() as AddressInfo).port;
  }

  async start() {
    await new Promise<void>((resolve) =>
      this.server.listen(0, "127.0.0.1", resolve),
    );
  }

  async stop() {
    this.server.closeAllConnections();
    await new Promise((resolve) => this.server.close(resolve));
  }

  register(
    method: string,
    url: string,
    status: number,
    body: unknown,
    { cors = true, hold = false }: MockRouteOptions = {},
  ) {
    this.routes.set(this.key(method, url), {
      status,
      body,
      cors,
      hold,
      openRequests: 0,
      capturedRequests: [],
    });
  }

  openRequests(method: string, url: string) {
    return this.routes.get(this.key(method, url))?.openRequests ?? 0;
  }

  requests(method: string, url: string) {
    return this.routes.get(this.key(method, url))?.capturedRequests ?? [];
  }

  private async handleRequest(
    request: IncomingMessage,
    response: ServerResponse,
  ) {
    const method = request.method ?? "";
    const url = `https://${request.headers.host}${request.url}`;
    const isPreflight = method === "OPTIONS";
    const route = this.routes.get(
      this.key(
        isPreflight
          ? String(request.headers["access-control-request-method"])
          : method,
        url,
      ),
    );

    if (!route) {
      if (IGNORED_URLS.some((prefix) => url.startsWith(prefix))) {
        response.writeHead(404).end();
        return;
      }

      this.unexpectedRequests.push(`${method} ${url}`);
      response.writeHead(500).end("Unexpected request");
      return;
    }

    const corsHeaders = route.cors ? CORS_HEADERS : {};

    if (isPreflight) {
      response.writeHead(204, corsHeaders).end();
      return;
    }

    const chunks: Buffer[] = [];
    for await (const chunk of request) chunks.push(chunk as Buffer);
    const body = Buffer.concat(chunks).toString();

    route.capturedRequests.push(
      body ? (JSON.parse(body) as Record<string, unknown>) : null,
    );

    if (route.hold) {
      route.openRequests++;
      response.on("close", () => route.openRequests--);
      return;
    }

    response.writeHead(route.status, {
      ...corsHeaders,
      "Content-Type": "application/json",
    });
    response.end(JSON.stringify(route.body));
  }

  private key(method: string, url: string) {
    return `${method.toUpperCase()}:${url}`;
  }
}

function createCertificate(dir: string) {
  const key = join(dir, "http-mock-key.pem");
  const cert = join(dir, "http-mock-cert.pem");

  const options =
    "req -x509 -newkey ec -pkeyopt ec_paramgen_curve:prime256v1 -nodes -days 1 -subj /CN=http-mock";

  execFileSync(
    "openssl",
    [...options.split(" "), "-keyout", key, "-out", cert],
    {
      stdio: "ignore",
    },
  );

  return { key: readFileSync(key), cert: readFileSync(cert) };
}
