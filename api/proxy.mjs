import { Readable } from "node:stream";

const json = (res, status, error) => {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.setHeader("Cache-Control", "no-store");
  res.end(JSON.stringify({ error }));
};

export default async function handler(req, res) {
  const incoming = new URL(req.url || "/", "https://vercel.invalid");
  const route = incoming.searchParams.get("route") || "";
  if (!route || route.startsWith("/") || route.split("/").some(part => part === "." || part === "..")) {
    return json(res, 404, "API route not found.");
  }

  const configuredUrl = process.env.BACKEND_URL;
  if (!configuredUrl) {
    return json(res, 503, "The claims backend is not connected. Set BACKEND_URL in the Vercel project settings and redeploy.");
  }

  let backend;
  try {
    backend = new URL(configuredUrl);
    if (backend.protocol !== "https:" || backend.pathname !== "/" || backend.search || backend.hash || backend.username || backend.password) throw new Error();
  } catch {
    return json(res, 503, "BACKEND_URL must be the HTTPS origin of the deployed claims backend.");
  }

  const headers = new Headers(req.headers);
  for (const name of ["host", "connection", "content-length", "transfer-encoding", "accept-encoding"]) headers.delete(name);
  const upstreamUrl = new URL(`/api/${route.split("/").map(encodeURIComponent).join("/")}`, backend.origin);
  for (const [key, value] of incoming.searchParams) if (key !== "route") upstreamUrl.searchParams.append(key, value);

  try {
    const hasBody = !["GET", "HEAD"].includes((req.method || "GET").toUpperCase());
    const upstream = await fetch(upstreamUrl, {
      method: req.method,
      headers,
      body: hasBody ? req : undefined,
      ...(hasBody ? { duplex: "half" } : {}),
      redirect: "manual",
      cache: "no-store",
    });

    res.statusCode = upstream.status;
    upstream.headers.forEach((value, name) => {
      if (!["connection", "transfer-encoding", "content-encoding"].includes(name.toLowerCase())) res.setHeader(name, value);
    });
    const setCookies = upstream.headers.getSetCookie?.();
    if (setCookies?.length) res.setHeader("Set-Cookie", setCookies);
    if (!upstream.body || req.method === "HEAD") return res.end();
    Readable.fromWeb(upstream.body).pipe(res);
  } catch (error) {
    console.error("Claims backend proxy failed", error);
    json(res, 502, "The claims backend could not be reached. Check that its deployment is running and BACKEND_URL is correct.");
  }
}

export const config = { api: { bodyParser: false }, maxDuration: 60 };
