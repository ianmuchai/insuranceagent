# BizYako Insurance Workspace

Insurance claims and agency workspace with a Node.js backend, SQLite persistence, authenticated staff/customer accounts, server-backed messaging, claim documents, notifications, and configurable integrations.

## Requirements

- Node.js 24 or later, or Docker with Docker Compose.
- HTTPS and a persistent data volume for production.
- `APP_ORIGIN` set to the exact public application origin in production.

## Run the local demo

```powershell
npm run demo
```

Open `http://localhost:3001`. The demo starts the frontend and API together, needs no hosting account or environment configuration, and uses its own database at `./data/demo.sqlite` so it does not alter any other workspace data. The demo seeds sample claims, policies, agents, customers, and sign-in accounts on its first run. The sample profile names and records are not production identities.

Use the **Use a demo account** list on the sign-in page to select an account. The shared demo password is `DemoPass123!`. Demo accounts are enabled only by the local demo command; production deployments must provision real users.

To use a different local port, set `PORT` before starting the command. For example, `$env:PORT=3002; npm run demo` in PowerShell.

## Run a configured local server

```powershell
Copy-Item .env.example .env
npm run setup-admin
npm run dev
```

This path is for configuring an administrator and integrations. The default database path is `./data/bizyako.sqlite`.

## Production with Docker

1. Copy `.env.example` to `.env`.
2. Set `APP_ORIGIN` to the public HTTPS URL and configure a strong administrator password during bootstrap.
3. Start the server with `docker compose up --build -d`.
4. Create the first administrator with `docker compose exec bizyako npm run setup-admin`.
5. Open the public URL and sign in. Add staff profiles, customers, policies, and user accounts from **Settings**.

SQLite and uploaded evidence are stored together under the named Docker volume mounted at `/data`. Back up the SQLite database and `uploads` directory together. The container runs one server instance. Multiple replicas require a shared production database and object storage; SQLite local volumes are not a multi-instance database.

## Optional provider configuration

Set credentials in the hosting provider's encrypted environment settings. Do not commit `.env` or credentials. Restart the service after changing them.

- AI assistant: `OPENAI_API_KEY`, optionally `OPENAI_MODEL`.
- SMS/WhatsApp: Twilio account, auth token, phone number, and WhatsApp sender.
- Email: Resend API key and verified sender address.
- Claims platform adapters: provider base URL, API token, contract-specific claims path, and webhook secret.

Provider adapters use a generic bearer-token HTTP request and generic HMAC webhook format. The listed claims vendors have different tenant configurations, authentication methods, data contracts, and webhook signatures. A live vendor connection requires customer credentials and a vendor-approved field mapping. Gartner Peer Insights remains a reference entry. Quote comparisons use estimate data and do not retrieve live insurer pricing.

## Hosting note

The repository includes a Render blueprint (`render.yaml`) for the Docker backend, with a persistent disk for SQLite and uploaded claim evidence. Deploy the blueprint from this repository, set `APP_ORIGIN` to the exact production Vercel site origin (for example, `https://your-project.vercel.app`), and wait for `/api/health` to report `status: ok` and `database: true`.

Set the Vercel project environment variable `BACKEND_URL` to the backend's HTTPS origin only (for example, `https://bizyako-claims-backend.onrender.com`) and redeploy. `vercel.json` routes `/api/*` requests through the Vercel function in `api/proxy.mjs`, preserving session cookies and CSRF checks on the application domain. Without a running backend and `BACKEND_URL`, sign-in and other API features remain unavailable. Do not use an ephemeral filesystem or multiple SQLite replicas for this backend.

Production does not create demo accounts. After the backend is live, run `npm run setup-admin` in a secure shell attached to the backend's persistent disk and create the initial administrator. Create customer and staff accounts from Settings after signing in. Never use the development demo password in production.

## Data and security

Production startup does not insert demo customers, claims, leads, or tasks. The first admin bootstrap creates an account for a neutral workspace profile. Passwords are hashed with scrypt. Sessions use HttpOnly cookies, CSRF validation, origin checks, expiry, and failed-login throttling. Claim evidence has a 10 MB size limit and remains behind authenticated download routes. Service-worker caching excludes API and PDF responses so account data and claim records are not stored in the browser cache.

Agent accounts must allow browser notifications before entering the workspace. New claim alerts are delivered to the assigned agent through the live application connection and displayed as browser notifications on the device where the workspace is open. This implementation does not send Web Push while the browser or app is closed. Customer claim submission requires incident details and contact information; the contact values are stored with that claim and visible to its assigned agent.

See [Project Changes](PROJECT_CHANGES.md) and [Project Updates PDF](Project%20Updates.pdf) for the implemented feature and module inventory.
