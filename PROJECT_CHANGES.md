# BizYako Insurance Workspace — Project Changes

## Overview

Responsive insurance operations workspace for staff and policyholders. The application now includes a same-origin Node.js backend, persistent SQLite records, authenticated sessions, role-scoped APIs, server-backed customer messaging, claim evidence storage, notification and delivery records, an AI assistant integration point, and configurable claims-system connectors.

## Technology stack

- Frontend: HTML, CSS, vanilla JavaScript, and native ES modules.
- Backend: Node.js 24 HTTP server using built-in `node:http`, `node:crypto`, and `node:sqlite` modules.
- Database: SQLite with WAL mode, foreign keys, busy timeout, and a persistent `/data` volume in the Docker deployment.
- Authentication: scrypt password hashes, opaque server-side sessions, HttpOnly/Secure/SameSite cookies, CSRF tokens, account lockout, role checks, and administrator audit events.
- Realtime: same-origin Server-Sent Events for claim and chat changes.
- File storage: private local claim-document storage with MIME allowlist, file-signature checks, 10 MB upload limit, SHA-256 records, and authenticated download routes.
- Customer delivery: optional Twilio SMS/WhatsApp and Resend email integrations.
- AI: optional server-side OpenAI Responses API client for customer general guidance and staff workflow help. No API key is sent to the browser. Requests use `store: false`; the assistant cannot make policy or claim decisions.
- Deployment: Docker and Docker Compose with persistent SQLite and upload storage. Node.js 24 or later is required.
- PWA: Web App Manifest, application icons, and a service worker shell cache.

## Frontend modules

- `src/app.mjs`: single-page application, login gate, customer and staff views, API hydration, live updates, profile and account forms, chat, assistant, notifications, evidence uploads, and application navigation.
- `src/api.mjs`: same-origin fetch wrapper, CSRF token handling, sign-in/out, session restoration, and administrator agent-view controls.
- `src/insuranceCore.mjs`: insurance domain calculations, dashboard metrics, renewals, quote estimates, commission calculations, lead parsing/import, notification queue construction, Kenyan phone links, and seeded development data.
- `src/styles.css`: responsive visual system and page, form, card, mobile, and assistant styles.

## Backend modules

- `server/server.mjs`: HTTP server, secure static-file allowlist, API dispatch, CSP/security headers, server lifecycle, session cleanup, and integration outbox worker.
- `server/api.mjs`: authentication, claims, policies, customers, agents, leads, tasks, commissions, reports, settings, notifications, document upload/download, messaging, integrations, reminders, AI, and administrator account routes.
- `server/api-common.mjs`: validation, role and CSRF checks, origin checks, audit and notification helpers, row shaping, and live-event subscriptions.
- `server/auth.mjs`: password hashing and verification, database-backed sessions, CSRF tokens, cookie management, and session expiry.
- `server/database.mjs`: SQLite schema, indexes, organization setup, development fixtures, and account creation.
- `server/demo-accounts.mjs`: development-only seeded administrator, agent, and customer accounts plus sign-in demo status.
- `server/integrations.mjs`: provider catalog, generic bearer-token claims outbox, HMAC webhook verification, and provider status.
- `server/delivery.mjs`: optional Twilio and Resend delivery adapters.
- `scripts/create-admin.mjs`: first administrator bootstrap flow.

## Functional backend areas

- Staff and customer accounts with administrator provisioning, account disable/enable controls, password-change endpoint, secure sign-in/out, failed-login lockout, and role-aware data access.
- Administrator agent-view mode with audit events and a return-to-admin action.
- Persistent customer and policy records, customer agent assignment, leads, claim notices, claim lifecycle updates, claim history, tasks, commission records, and application settings.
- Claim evidence uploads for PDF, JPEG, PNG, and WebP with private downloads restricted to the assigned customer, their account, or an authorized staff account.
- Database-backed chat threads, notifications, notification review state, delivery history, claim updates, and same-origin live event refresh.
- Customer claim intake requires policy, incident type/date/location/details, and contact name/phone/email. Contact details are stored as a claim-time snapshot and shown in the assigned agent's claim view.
- The Help panel offers customers “Get help with AI” and “Chat with Real Agent”; agent accounts get “Chat with AI”. Notification feeds remain on the dedicated Notifications screen, outside Help.
- Agent accounts must grant browser notification permission before entering the workspace. Assigned agents receive operating-system browser notifications for new claims while the workspace is open; opening an alert takes the agent to the submitted claim.
- Optional SMS, WhatsApp, and email delivery. External credentials are only read from backend environment variables.
- Optional OpenAI Responses API assistant for customers and staff. Customer answers are general guidance; the assistant does not determine liability, coverage, medical matters, fraud, legal outcomes, or claim payments.
- SQLite-backed integration outbox with retries and HMAC-verified webhook endpoint support.
- Development uses sample records. Production mode creates a clean workspace and does not insert demo customer, lead, claim, or task records.
- Fresh development databases get shared-password demo accounts for the sample administrator, all three agents, and all seeded customers. The sign-in page lists them and supports one-click account selection. Production mode never seeds demo users.

## Claims platform references and integration boundary

Guidewire ClaimCenter/InsuranceSuite, Duck Creek Claims/Suite, Sapiens ClaimsPro, ServiceNow Financial Services Operations, Snapsheet, Mitchell International, ClaimVantage, TriZetto, and Origami Risk are listed as configurable integration targets. Gartner Peer Insights is a product reference only. Provider status, outbound delivery, webhook verification, retries, and secrets are handled by the integration layer.

The connectors use a generic bearer-token HTTP adapter and a configurable endpoint path. Vendor-specific production integration still requires each customer's API contract, authentication method, tenant URL, data mapping, webhook signature rules, and credentials. No vendor credentials or contracts are included in the repository. Quote comparison continues to use the application's estimate data and is not a live insurer rating integration.

## Local setup and production deployment

1. Install Node.js 24 or later.
2. Copy `.env.example` to `.env` and configure the organization, database, upload directory, and public application origin.
3. Run `npm run setup-admin` to create the first administrator account.
4. Run `npm start` to serve both the frontend and API on port 3000.
5. For Docker, create `.env`, then run `docker compose up --build -d`. The named `bizyako-data` volume stores SQLite and claim documents.
6. Set provider credentials only for enabled integrations. Keep secrets in the hosting provider's encrypted environment configuration.

For local development, fresh databases show the sample account list on the login page. The shared demo password is `DemoPass123!`. Production account setup remains an explicit administrator bootstrap and account-provisioning flow.

A production deployment requires a persistent-volume Node host. Static-only hosting does not run the SQLite backend. SQLite is configured for a single application instance; horizontal multi-instance deployment requires a shared production database and object storage. Back up `/data/bizyako.sqlite` and `/data/uploads` together.

## API groups

- `/api/auth/*`: session status, sign-in, sign-out, password change, administrator agent-view mode.
- `/api/workspace`, `/api/events`: role-scoped workspace hydration and Server-Sent Events.
- `/api/clients`, `/api/agents`, `/api/policies`, `/api/leads`, `/api/claims`: core insurance records and workflows.
- `/api/chat/messages`, `/api/notifications/*`, `/api/reminders`, `/api/communications/send`: messaging and delivery.
- `/api/tasks`, `/api/commissions`, `/api/renewals`, `/api/quotes/compare`, `/api/reports/summary`: operational tools.
- `/api/admin/users`, `/api/settings`, `/api/integrations`: administrator controls.
- `/api/claims/:id/documents`: authenticated evidence upload and download.
- `/api/assistant`: optional customer and staff OpenAI Responses endpoint with role-specific guidance.
- `/api/integrations/:provider/webhook`: HMAC-authenticated provider event receiver.

## Change history

- Added dashboard, claim intake and tracking, client/policy views, lead pipeline, renewals, quotes, commission tracking, notifications, reports, tasks, settings, and staff/customer portal screens.
- Refined typography, card spacing, sidebar, navigation controls, notification/date treatment, pipeline visualization, and mobile layouts.
- Added PACIS-inspired blue styling, refreshed assistant icon, collapsible floating panel, and PWA installation support.
- Added authenticated Node.js APIs, SQLite persistence, account administration, role-scoped access, audit and claim history, CSRF checks, session lockout, and live event delivery.
- Replaced browser-only claims, chat, notifications, profile, lead, task, commission, and settings writes with backend operations.
- Added secure claim file upload/download, customer agent assignment, SMS/email delivery adapters, OpenAI Responses API integration, configurable claims-system outbox and signed webhook support, and Docker deployment configuration.
- Added role-specific Help chat options, customer AI access, required claim contact/intake fields, compulsory agent notification permission, and claim-linked browser alerts.
- Added development-only demo accounts for the sample administrator, agents, and customers, plus a centered translucent, square-cornered sign-in card over a full-viewport carousel of changing photographs with bundled fallbacks, responsive controls, and quick demo-account selection.
- Added readable API connection diagnostics and an in-page retry action for deployments where the application server is unreachable or its API routes are missing.
