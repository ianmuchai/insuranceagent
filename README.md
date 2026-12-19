# BizYako Insurance Workspace

Insurance claims and agency workspace with a Node.js backend, SQLite persistence, authenticated staff/customer accounts, server-backed messaging, claim documents, notifications, and configurable integrations.

## Requirements

- Node.js 24 or later, or Docker with Docker Compose.
- HTTPS and a persistent data volume for production.
- `APP_ORIGIN` set to the exact public application origin in production.

## Run locally

```powershell
Copy-Item .env.example .env
npm run setup-admin
npm run dev
```

The local development database defaults to `./data/bizyako.sqlite`. Without `NODE_ENV=production`, the server seeds sample data for local evaluation. The sample profile names and records are not production identities.

On a fresh development database, the server also creates demo sign-in accounts for the sample administrator, agents, and customers. Use the **Use a demo account** list on the sign-in page to select an account. The shared demo password is `DemoPass123!`. These accounts are created only when no workspace users exist and are never seeded when `NODE_ENV=production`. For production, create the first administrator with `npm run setup-admin`; customer and staff accounts are then provisioned from Settings.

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

The repository can serve the complete app and API from a persistent Node.js host or Docker service. Static-only deployment on Vercel does not run this SQLite backend. A Vercel frontend requires an independently hosted persistent backend and a same-origin proxy arrangement; no backend host or credentials are configured in this repository.

## Data and security

Production startup does not insert demo customers, claims, leads, or tasks. The first admin bootstrap creates an account for a neutral workspace profile. Passwords are hashed with scrypt. Sessions use HttpOnly cookies, CSRF validation, origin checks, expiry, and failed-login throttling. Claim evidence has a 10 MB size limit and remains behind authenticated download routes. Service-worker caching excludes API and PDF responses so account data and claim records are not stored in the browser cache.

Agent accounts must allow browser notifications before entering the workspace. New claim alerts are delivered to the assigned agent through the live application connection and displayed as browser notifications on the device where the workspace is open. This implementation does not send Web Push while the browser or app is closed. Customer claim submission requires incident details and contact information; the contact values are stored with that claim and visible to its assigned agent.

See [Project Changes](PROJECT_CHANGES.md) and [Project Updates PDF](Project%20Updates.pdf) for the implemented feature and module inventory.
