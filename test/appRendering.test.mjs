import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const app = readFileSync(new URL("../src/app.mjs", import.meta.url), "utf8");
const api = readFileSync(new URL("../server/api.mjs", import.meta.url), "utf8");
const auth = readFileSync(new URL("../server/auth.mjs", import.meta.url), "utf8");
const server = readFileSync(new URL("../server/server.mjs", import.meta.url), "utf8");
const vercelRouter = readFileSync(new URL("../api/router.mjs", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

test("renewal rows render a real days remaining cell between date and status", () => {
  assert.match(app, /table\(\["Client", "Policy", "Insurer", "Premium", "Renews", "Days", "Status", "Reminder"\]/);
  assert.match(app, /row\.daysLeft < 0 \? `\$\{Math\.abs\(row\.daysLeft\)\} days overdue`/);
});

test("lead intake accepts CSV and Excel files", () => {
  assert.match(app, /class="lead-upload" type="file" accept="\.csv,\.xls,\.xlsx"/);
  assert.match(app, /apiRequest\("\/api\/leads\/import"/);
});

test("page history controls are labeled and visually distinguish back and next", () => {
  assert.match(app, /data-history="back" aria-label="Go to previous section"/);
  assert.match(app, /data-history="next" aria-label="Go to next section"/);
  assert.match(css, /\.route-controls \.back-btn/);
  assert.match(css, /\.route-controls \.next-btn/);
});

test("the navigation palette assigns distinct colors to the current tab set", () => {
  const declarations = [...css.matchAll(/\.nav-([a-z]+) \{ --tab-color: (#(?:[0-9a-fA-F]{6})); \}/g)];
  const colors = new Map(declarations.map(([_, route, color]) => [route, color.toLowerCase()]));
  assert.equal(colors.size, 12);
  assert.equal(new Set(colors.values()).size, colors.size);
  for (const route of ["dashboard", "claims", "leads", "pipeline", "renewals", "clients", "quotes", "commissions", "notifications", "tasks", "reports", "settings"]) {
    assert.ok(colors.has(route), `missing sidebar color for ${route}`);
  }
});

test("pipeline movement has accessible backward and forward controls", () => {
  assert.match(app, /data-dir="-1" aria-label="Move lead back"/);
  assert.match(app, /data-dir="1" aria-label="Move lead forward"/);
  assert.match(app, /data-move="\$\{escapeHtml\(lead\.id\)\}"/);
});

test("history controls stay off the dashboard and appear on agent modules", () => {
  assert.match(app, /state\.session\.role === "agent" && state\.active !== "dashboard"/);
});

test("customer claim submission supports attached forms and an agent tag", () => {
  assert.match(app, /name="agentId" required/);
  assert.match(app, /name="claimFiles" type="file"[^>]+multiple/);
  assert.match(app, /agentId: data\.agentId/);
  assert.match(app, /uploadClaimDocument\(result\.claim\.id, file\)/);
  assert.match(api, /Choose a valid agent to tag/);
  assert.match(api, /UPDATE customers SET agent_id=\?/);
});

test("customer portal has responsive claim, agent, document, and update cards", () => {
  for (const name of ["portal-claim-card", "portal-agent-card", "portal-claim-documents", "portal-updates-list"]) {
    assert.ok(app.includes(name), `missing customer portal section ${name}`);
    assert.ok(css.includes(`.${name}`), `missing customer portal styling ${name}`);
  }
  assert.match(css, /@media \(max-width: 720px\)[\s\S]*?\.portal-welcome/);
});

test("customer dashboard welcome banner is independent from claim portal layout", () => {
  assert.match(app, /<section class="user-dashboard-welcome">/);
  assert.match(css, /\.user-dashboard-welcome \{ display:flex/);
  assert.match(css, /@media \(max-width:720px\)[\s\S]*?\.user-dashboard-welcome/);
});

test("agents restore notification service when returning to an already authorized device", () => {
  assert.match(app, /async function restoreAgentNotificationSetup\(\)/);
  assert.match(app, /void restoreAgentNotificationSetup\(\)/);
  assert.match(app, /navigator\.serviceWorker\.ready/);
});

test("sessions survive page reloads and expire after eight hours idle on client and server", () => {
  assert.doesNotMatch(app, /navigationType === "reload"/);
  assert.match(app, /const user = await restoreSession\(\);[\s\S]*?state\.session = \{ \.\.\.user/);
  assert.match(app, /startSessionTracking\(\);/);
  assert.match(app, /sessionRestored = true;[\s\S]*?state\.loginOpen = false;[\s\S]*?void apiRequest\("\/api\/health"\)/);
  assert.match(app, /if \(sessionRestored\) \{[\s\S]*?state\.loginOpen = false/);
  assert.match(app, /"pointermove"/);
  assert.match(app, /let signedIn = false;[\s\S]*?signedIn = true;[\s\S]*?state\.loginOpen = false/);
  assert.match(app, /SESSION_IDLE_MS = 8 \* 60 \* 60 \* 1000/);
  assert.match(app, /setTimeout\(logoutForInactivity, SESSION_IDLE_MS\)/);
  assert.match(app, /apiRequest\("\/api\/auth\/me"\)/);
  assert.match(auth, /SESSION_TTL_SECONDS = 8 \* 60 \* 60/);
  assert.match(auth, /UPDATE sessions SET expires_at=\?/);
  assert.match(server, /setSessionCookie\(res,parseCookie\(req\.headers\.cookie\),SESSION_TTL_SECONDS\)/);
  assert.match(vercelRouter, /auth\.setSessionCookie\(response\.stream, sessionToken, auth\.SESSION_TTL_SECONDS\)/);
});

test("the header date control is removed while report date filters remain available", () => {
  assert.doesNotMatch(app, /class="date-btn"/);
  assert.match(app, /name="reportFrom"/);
  assert.match(app, /name="reportTo"/);
  assert.match(app, /data-logout aria-label="Log out"[^>]*>\$\{icon\.logout\}/);
  assert.match(app, /data-install-app aria-label="Get the app"[^>]*>\$\{icon\.install\}/);
});

test("dashboard header omits the greeting, subtitle, and connected notice", () => {
  assert.match(app, /state\.active === "dashboard" \? "" : `<div><h1>/);
  assert.doesNotMatch(app, /Welcome back, \$\{escapeHtml\(profile\.name/);
  assert.doesNotMatch(app, /Here is what is happening with your insurance business today\./);
  assert.doesNotMatch(app, /Connected to the secure workspace\./);
  assert.doesNotMatch(app, /Signed in\. Loading your workspace/);
  assert.match(app, /state\.notice \? `<div class="notice" role="status">/);
  assert.match(css, /\.main \.install-app-button:hover > span/);
  assert.match(css, /\.main \.login-button:focus-visible > span/);
});
