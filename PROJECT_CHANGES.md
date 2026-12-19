# BizYako Insurance Workspace — Project Changes

## Project overview

BizYako is a responsive insurance workspace for agent and customer demo flows. The interface combines policy and client views, claims intake and tracking, lead management, renewals, quotes, commissions, notifications, reports, and agent/customer messaging.

## Technology stack

- **Frontend:** HTML5, CSS3, vanilla JavaScript using native ES modules.
- **Runtime and local development:** Node.js for the built-in test runner; Python's static HTTP server for `npm run dev` on port 5173.
- **Persistence:** Browser `localStorage` under `bizyako-workspace-v1` for the demo workspace state.
- **Spreadsheet imports:** SheetJS `xlsx` 0.18.5 loaded from jsDelivr for XLS/XLSX parsing; CSV parsing is implemented in the project.
- **Installable/offline shell:** Web App Manifest and a service worker using the browser Cache API.
- **Deployment:** Static application assets served through the GitHub `main` branch and connected Vercel deployment.
- **External application dependencies:** No bundled npm runtime dependencies. No server framework or database package is configured.

## Frontend modules

### `src/app.mjs`

Single-page application shell and interactions. Renders route views, binds form and navigation events, restores and persists workspace state, and connects the customer/agent claim and messaging flows.

### `src/insuranceCore.mjs`

Reusable domain logic and seeded demo data. Exports route normalization, Kenyan shilling and date formatting, renewal calculations, commission ledger calculations, quote comparison, lead stage movement and import normalization, dashboard metrics, notifications, phone normalization/contact links, tasks, settings, agent reports, and profile updates.

### `src/styles.css`

Application styling for the dashboard, claims desk, forms, cards, navigation, responsive layouts, profile and login surfaces, customer portal, notifications, and assistant panel.

### `index.html`

Application document, stylesheet and module entry points, install metadata links, and the SheetJS CDN script.

### PWA and visual assets

`manifest.webmanifest` defines the installable application metadata and icons. `sw.js` caches the same-origin application shell and serves cached files when available. `app-icon.svg`, `app-icon-192.png`, and `app-icon-512.png` provide application icons.

### Tests

`test/insuranceCore.test.mjs` covers domain calculations and data transformations. `test/appRendering.test.mjs` covers selected rendered interface controls and views. The package script for the suite is `npm test`.

## Implemented product areas

- Agent dashboard with operational metrics, pipeline chart, renewal summary, and follow-up tasks.
- Claims desk with first notice of loss intake, claim queue, filtering, status timeline, claim details, documents, and history.
- Customer portal with policy and claim visibility, claim submission, agent assignment, and claim updates.
- Agent directory and selectable demo profiles.
- Lead list and pipeline with stage movement, manual entry, and CSV/XLS/XLSX import.
- Renewal tracking and reminders, quote estimates and insurer comparison, commission ledger, notifications, reports, and settings.
- Kenyan phone normalization and generated call, SMS, and WhatsApp contact links.
- Browser-persisted demo workspace records, including customer profiles, claims, profile assignments, chat messages, and claim notices.
- Responsive layouts for desktop and mobile, installable PWA metadata, and application shell caching.
- PACIS-inspired navy and blue interface palette across the sidebar, actions, claims controls, pipeline chart, assistant, and application icon. Red and green remain available for semantic states such as alerts and availability.
- Back/Next section navigation, reporting period control, and notification access in the application header.
- Session-aware header action: **Log out** for an active demo session and **Log in** after sign-out.

## Assistant and chat design

The assistant is a fixed floating control in the lower-right corner. The updated launcher icon combines a conversation bubble with a sparkle mark. Opening it reveals a collapsible panel with **Notifications** and **Chat** tabs and notification counts.

The notifications view surfaces claim notices and updates. The chat view renders a message transcript and composer. Agent mode selects a customer thread; customer mode displays the assigned agent and supports changing the assigned demo agent. Customer claim submissions create claim records and corresponding notices for the agent workspace. Messages and notices are saved in the current browser's local workspace.

## Backend and integration scope

The repository contains no application server, API routes, database, authentication provider, real-time messaging service, AI model client, or external claims platform integration. Sign-in, sign-out, agent selection, claims, notifications, and chat run as browser-side demo flows backed by local storage. A message entered in one browser is not delivered to another browser or user. The assistant panel is a notification and agent-chat interface; it does not call an AI chatbot service.

Guidewire ClaimCenter/InsuranceSuite, Gartner Peer Insights, Duck Creek Claims/Suite, Sapiens ClaimsPro, ServiceNow Financial Services Operations, Snapsheet, Mitchell International, ClaimVantage, TriZetto, and Origami Risk were supplied as product references. No vendor API, package, connector, or live data integration for those platforms is present in the codebase.

The sign-in modal identifies its profiles as demo sign-in and notes that secure accounts require a connected authentication service. Production use of shared accounts, server-backed messaging, AI assistance, or claims platform integrations requires corresponding backend services and credentials.

## Change history during this project

- Added an insurance-agent workspace with dashboard metrics, leads, renewal reminders, quote estimates, commissions, notifications, reports, tasks, settings, and contact actions.
- Added CSV lead parsing, spreadsheet upload controls, and lead import normalization.
- Refined dashboard charts, typography, date and notification controls, card spacing, side navigation, route controls, and responsive mobile layouts.
- Added the claims desk, first notice of loss forms, claim status updates, history, and customer-facing claim submission and notifications.
- Added the customer portal, selectable agent profiles, browser-persisted agent/customer chat threads, and a collapsible assistant panel with notification and chat tabs.
- Added installable PWA metadata, app icons, service worker shell caching, login/profile surfaces, and session-aware login/logout labels.
- Applied the PACIS-inspired blue theme and refreshed the floating assistant launcher icon.
