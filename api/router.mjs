import { mkdirSync } from "node:fs";
import { EventEmitter } from "node:events";
import { PassThrough, Readable } from "node:stream";

process.env.NODE_ENV = "production";
process.env.DATABASE_PATH ||= "/tmp/bizyako-demo.sqlite";
process.env.UPLOAD_DIR ||= "/tmp/bizyako-demo-uploads";
process.env.SEED_DEMO_DATA = "true";
mkdirSync(process.env.UPLOAD_DIR, { recursive: true });

const initialized = (async () => {
  const [{ seedDatabase }, { seedDemoAccounts }, { handleApi }, auth, common] = await Promise.all([
    import("../server/database.mjs"),
    import("../server/demo-accounts.mjs"),
    import("../server/api.mjs"),
    import("../server/auth.mjs"),
    import("../server/api-common.mjs"),
  ]);
  seedDatabase();
  await seedDemoAccounts();
  return { handleApi, auth, common };
})();

function createNodeResponse() {
  const stream = new PassThrough();
  const headers = new Headers({
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "DENY",
    "X-Permitted-Cross-Domain-Policies": "none",
    "Cross-Origin-Opener-Policy": "same-origin",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Cache-Control": "no-store",
  });
  let statusCode = 200;
  let headersSent = false;
  stream.setHeader = (name, value) => {
    if (Array.isArray(value) && name.toLowerCase() === "set-cookie") value.forEach(item => headers.append(name, item));
    else headers.set(name, String(value));
  };
  stream.writeHead = (status, values = {}) => {
    statusCode = status;
    headersSent = true;
    for (const [name, value] of Object.entries(values)) stream.setHeader(name, value);
    return stream;
  };
  Object.defineProperties(stream, {
    statusCode: { get: () => statusCode, set: value => { statusCode = value; } },
    headersSent: { get: () => headersSent },
  });
  return { stream, headers, get statusCode() { return statusCode; } };
}

export default {
  async fetch(request) {
    const response = createNodeResponse();
    const req = new EventEmitter();
    const requestUrl = new URL(request.url);
    const headers = Object.fromEntries(request.headers.entries());
    headers.host ||= requestUrl.host;
    headers["x-forwarded-proto"] ||= requestUrl.protocol.slice(0, -1);
    req.method = request.method;
    req.url = `${requestUrl.pathname}${requestUrl.search}`;
    req.headers = headers;
    req.socket = { encrypted: requestUrl.protocol === "https:", remoteAddress: headers["x-forwarded-for"]?.split(",")[0] || "unknown" };
    const input = request.body ? Readable.fromWeb(request.body) : Readable.from([]);
    req[Symbol.asyncIterator] = () => input[Symbol.asyncIterator]();
    request.signal.addEventListener("abort", () => req.emit("close"), { once: true });

    try {
      const { handleApi, auth, common } = await initialized;
      const incoming = new URL(req.url, requestUrl.origin);
      const path = incoming.searchParams.get("__route") || incoming.pathname;
      const url = new URL(path, incoming.origin);
      for (const [key, value] of incoming.searchParams) {
        if (key !== "__route") url.searchParams.append(key, value);
      }
      if (!url.pathname.startsWith("/api/")) {
        common.json(response.stream, 404, { error: "Not found." });
      } else {
        common.origin(req);
        const sessionToken = auth.parseCookie(req.headers.cookie);
        const session = auth.getSession(sessionToken);
        // Vercel serves this router instead of server/server.mjs. Refresh the
        // browser cookie on every valid request so active sessions can slide
        // past the five-minute idle window without losing the cookie itself.
        if (session) auth.setSessionCookie(response.stream, sessionToken, auth.SESSION_TTL_SECONDS);
        try {
          if (request.method === "OPTIONS") {
            response.stream.writeHead(204, {
              "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
              "Access-Control-Allow-Headers": "Content-Type,X-CSRF-Token",
              "Access-Control-Allow-Credentials": "true",
              "Access-Control-Max-Age": "600",
            });
            response.stream.end();
          } else {
            await handleApi(req, response.stream, url, session);
          }
        } catch (error) {
          if (error.status === 401 && url.pathname !== "/api/auth/login") auth.clearSessionCookie(response.stream);
          throw error;
        }
      }
    } catch (error) {
      const status = Number(error.status) || 500;
      if (status >= 500) console.error("Vercel claims API request failed", error);
      if (!response.stream.headersSent) {
        response.stream.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
        response.stream.end(JSON.stringify({ error: status >= 500 ? "The request could not be completed." : error.message }));
      } else {
        response.stream.end();
      }
    }

    const body = request.method === "HEAD" || [204, 304].includes(response.statusCode) ? null : Readable.toWeb(response.stream);
    return new Response(body, { status: response.statusCode, headers: response.headers });
  },
};
