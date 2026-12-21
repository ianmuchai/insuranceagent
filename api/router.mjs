import { mkdirSync } from "node:fs";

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

export default async function handler(req, res) {
  const securityHeaders = {
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "X-Frame-Options": "DENY",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()",
    "Cache-Control": "no-store",
  };
  for (const [name, value] of Object.entries(securityHeaders)) res.setHeader(name, value);

  try {
    const { handleApi, auth, common } = await initialized;
    const incoming = new URL(req.url || "/api/router", `https://${req.headers.host || "localhost"}`);
    const path = incoming.searchParams.get("__route") || incoming.pathname;
    const url = new URL(path, incoming.origin);
    for (const [key, value] of incoming.searchParams) {
      if (key !== "__route") url.searchParams.append(key, value);
    }
    if (!url.pathname.startsWith("/api/")) return common.json(res, 404, { error: "Not found." });
    common.origin(req);
    const session = auth.getSession(auth.parseCookie(req.headers.cookie));
    try {
      if (req.method === "OPTIONS") {
        res.writeHead(204, {
          "Access-Control-Allow-Methods": "GET,POST,PATCH,OPTIONS",
          "Access-Control-Allow-Headers": "Content-Type,X-CSRF-Token",
          "Access-Control-Allow-Credentials": "true",
          "Access-Control-Max-Age": "600",
        });
        return res.end();
      }
      return await handleApi(req, res, url, session);
    } catch (error) {
      if (error.status === 401 && url.pathname !== "/api/auth/login") auth.clearSessionCookie(res);
      throw error;
    }
  } catch (error) {
    const status = Number(error.status) || 500;
    if (status >= 500) console.error("Vercel claims API request failed", error);
    if (!res.headersSent) {
      res.writeHead(status, { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" });
      res.end(JSON.stringify({ error: status >= 500 ? "The request could not be completed." : error.message, diagnostic: req.headers["x-demo-debug"] === "1" ? String(error?.stack || error) : undefined }));
    } else {
      res.end();
    }
  }
}

export const config = { api: { bodyParser: false }, maxDuration: 60 };
