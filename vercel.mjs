const backendUrl = process.env.BACKEND_URL;

const rewrites = [];
if (backendUrl) {
  const backend = new URL(backendUrl);
  if (backend.protocol !== "https:" || backend.pathname !== "/" || backend.search || backend.hash) {
    throw new Error("BACKEND_URL must be the HTTPS origin of the persistent claims backend, for example https://bizyako-claims-backend.onrender.com");
  }
  rewrites.push({
    source: "/api/:path*",
    destination: `${backend.origin}/api/:path*`,
  });
}

export const config = { rewrites };
