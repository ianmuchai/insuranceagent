// Start an isolated local demo without reading production .env settings.
process.env.NODE_ENV = "development";
process.env.DATABASE_PATH = process.env.DATABASE_PATH || "./data/demo.sqlite";
process.env.UPLOAD_DIR = process.env.UPLOAD_DIR || "./data/demo-uploads";
process.env.PORT = process.env.PORT || "3001";

await import("../server/server.mjs");
