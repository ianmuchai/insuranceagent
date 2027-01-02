import {
  addLead,
  importLeadRows,
  parseCsvRows,
  buildCommissionLedger,
  buildContactLinks,
  buildDashboardMetrics,
  buildEmployeeReports,
  buildNotificationQueue,
  buildRenewalRows,
  compareQuotes,
  fmtDate,
  insurers,
  markCommissionPaid,
  markReminderSent,
  routeFromUrl,
  renewalStatus,
  fmtKES,
  moveLeadStage,
  pipelineStages,
  seedClients,
  seedEmployees,
  seedLeads,
  toggleTask,
  updateSetting,
} from "./insuranceCore.mjs";
import { apiRequest, restoreSession, setCsrfToken, signIn, signOut, switchAgent } from "./api.mjs";

const state = {
  active: routeFromUrl(globalThis.location?.href || "https://bizyako.local/"),
  clients: structuredClone(seedClients),
  leads: structuredClone(seedLeads),
  ledger: buildCommissionLedger(seedClients),
  reminders: {},
  sentNotifications: {},
  renewalFilter: "30",
  quoteType: "motor",
  quoteSum: 1500000,
  quoteResults: compareQuotes("motor", 1500000),
  clientQuery: "",
  clientPage: 1,
  clientPageSize: 20,
  clientCreateOpen: false,
  clientPolicyCreateOpen: false,
  selectedClientId: seedClients[0].id,
  selectedPolicyId: "",
  claims: [
    { id: "CL-2026-0148", clientId: "c6", policyId: "p6", type: "Motor theft", lossDate: "2026-01-20", reported: "2026-01-21", location: "Nakuru", description: "Vehicle reported stolen overnight. Police abstract received.", status: "Investigation", priority: "High", adjuster: "Mary Wambui", vendor: "Nakuru Auto Assessors", reserve: 680000, paid: 0, documents: ["Police abstract"], history: ["FNOL received · 21 Jan", "Investigation assigned · 22 Jan"] },
    { id: "CL-2026-0142", clientId: "c1", policyId: "p1", type: "Windscreen damage", lossDate: "2026-03-14", reported: "2026-03-14", location: "Nairobi", description: "Front windscreen cracked by road debris.", status: "Payment review", priority: "Normal", adjuster: "Brian Otieno", vendor: "AutoGlass Kenya", reserve: 42000, paid: 0, documents: ["Photos", "Repair estimate"], history: ["FNOL received · 14 Mar", "Assessment completed · 16 Mar"] },
    { id: "CL-2026-0131", clientId: "c3", policyId: "p3", type: "Medical inpatient", lossDate: "2025-11-02", reported: "2025-11-02", location: "Nairobi", description: "Inpatient admission, discharge summary received.", status: "Closed", priority: "Normal", adjuster: "Mary Wambui", vendor: "Aga Khan Hospital", reserve: 185000, paid: 185000, documents: ["Discharge summary", "Invoices"], history: ["FNOL received · 2 Nov", "Approved · 8 Nov", "Payment issued · 10 Nov", "Closed · 11 Nov"] },
  ],
  selectedClaimId: "CL-2026-0148",
  claimQuery: "",
  claimFilter: "All",
  agentProfile: { name: "Peter Agent", role: "Admin" },
  profileOpen: false,
  tasks: [
    { id: "t1", label: "Call Peter Mwangi (Motor Insurance Lead)", time: "10:30 AM", done: false },
    { id: "t2", label: "Send quotation to Kevin Omondi", time: "12:00 PM", done: false },
    { id: "t3", label: "Follow up with Jane Njeri (Medical)", time: "3:00 PM", done: false },
  ],
  settings: {
    whatsappCapture: true,
    smsReminders: true,
    commissionTracking: true,
    quoteSummaries: false,
  },
  notice: "",
  backendError: "",
  uploadSummary: "CSV, XLS, and XLSX lead uploads are ready.",
  session: { role: "agent", profileId: "a1", authenticated: false },
  loginOpen: true,
  installAvailable: false,
  assistantOpen: false,
  assistantTab: "choices",
  assistantHistory: [],
  assistantEnabled: false,
  demoAccess: null,
  employeeReports: [],
  provisionedUsers: [],
  integrationOutbox: [],
  agents: [
    { id: "a1", name: "Peter Agent", role: "Admin", specialty: "Motor & SME", phone: "+254 700 000 101", email: "peter@bizyako.example", available: true },
    { id: "a2", name: "Mary Wambui", role: "Claims handler", specialty: "Medical & life claims", phone: "+254 700 000 102", email: "mary@bizyako.example", available: true },
    { id: "a3", name: "Brian Otieno", role: "Insurance agent", specialty: "Motor claims & renewals", phone: "+254 700 000 103", email: "brian@bizyako.example", available: false },
  ],
  userProfiles: seedClients.map((client, index) => ({ id: client.id, name: client.name, phone: client.phone, agentId: ["a1", "a2", "a3"][index % 3] })),
  selectedChatUserId: seedClients[0].id,
  chatMessages: [],
  claimUpdates: [],
  notificationsExpanded: false,
  reportFrom: new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().slice(0, 10),
  reportTo: new Date().toISOString().slice(0, 10),
};

function restoreWorkspace() {}
function persistWorkspace() {}

function routeUrl(route) {
  const url = new URL(globalThis.location?.href || "https://bizyako.local/");
  if (route === "dashboard") {
    url.searchParams.delete("view");
  } else {
    url.searchParams.set("view", route);
  }
  return `${url.pathname}${url.search}${url.hash}`;
}

function navigateTo(route, options = {}) {
  state.active = route;
  if (globalThis.history) {
    const nextUrl = routeUrl(route);
    if (options.replace) {
      globalThis.history.replaceState({ view: route }, "", nextUrl);
    } else {
      globalThis.history.pushState({ view: route }, "", nextUrl);
    }
  }
  render();
}

if (globalThis.history) {
  globalThis.history.replaceState({ view: state.active }, "", routeUrl(state.active));
}

if (globalThis.addEventListener) {
  globalThis.addEventListener("popstate", () => {
    state.active = routeFromUrl(globalThis.location.href);
    render();
  });
  globalThis.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    globalThis.deferredInstallPrompt = event;
  });
}

if (globalThis.navigator?.serviceWorker && globalThis.location?.protocol !== "file:") {
  globalThis.navigator.serviceWorker.register("./sw.js?v=24").catch(() => {});
}
const navItems = [
  ["dashboard", "Dashboard", "home"],
  ["claims", "Claims", "claims"],
  ["leads", "Leads", "users"],
  ["pipeline", "Pipeline", "pipeline"],
  ["renewals", "Renewals", "calendar"],
  ["clients", "Clients", "clients"],
  ["quotes", "Quotes", "quote"],
  ["commissions", "Commissions", "wallet"],
  ["notifications", "Notifications", "bell"],
  ["tasks", "Tasks", "tasks"],
  ["reports", "Reports", "reports"],
  ["settings", "Settings", "settings"],
  ["agents", "Agent Profiles", "users"],
  ["portal", "My Insurance", "clients"],
];

function stepRoute(direction) {
  const routes = visibleNavigation();
  const index = routes.findIndex(([id]) => id === state.active);
  const nextIndex = (index + direction + routes.length) % routes.length;
  navigateTo(routes[nextIndex][0]);
}
async function saveBackendAction(path, body, success, method = "POST") {
  try { await apiRequest(path,{method,body}); await refreshWorkspace(); state.notice=success; render(); }
  catch(error) { state.notice=error.message; render(); }
}

async function uploadClaimDocument(claimId, file) {
  if (!file.size) throw new Error(`${file.name} is empty.`);
  if (file.size > 3 * 1024 * 1024) throw new Error(`${file.name} is larger than 3 MB.`);
  const extension = file.name.split(".").pop()?.toLowerCase();
  const mimeType = file.type || ({ pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp" })[extension];
  if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(mimeType)) throw new Error(`${file.name} is not a supported PDF or image file.`);
  const dataBase64 = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1]);
    reader.onerror = () => reject(new Error(`${file.name} could not be read.`));
    reader.readAsDataURL(file);
  });
  return apiRequest(`/api/claims/${encodeURIComponent(claimId)}/documents`, { method: "POST", body: { fileName: file.name, mimeType, dataBase64 } });
}

function profileEditor() {
  return `<form class="profile-editor"><label>Display name<input name="name" value="${escapeHtml(currentAgent().name)}" required /></label><label>Role<select name="role"><option value="Admin" ${currentAgent().role === "Admin" ? "selected" : ""}>Admin</option><option value="Claims handler" ${currentAgent().role === "Claims handler" ? "selected" : ""}>Claims handler</option><option value="Insurance agent" ${currentAgent().role === "Insurance agent" ? "selected" : ""}>Insurance agent</option></select></label><button class="primary alt profile-save" type="submit">Save changes</button></form>`;
}

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
}

function currentAgent() { return state.agents.find((agent) => agent.id === state.session?.profileId) || state.agents[0]; }
function currentUser() { return state.userProfiles.find((user) => user.id === state.session?.profileId) || state.userProfiles[0]; }
function currentProfile() { return state.session?.role === "user" ? currentUser() : currentAgent(); }
function isLoggedIn() { return state.session?.authenticated !== false; }
let liveEvents;
let liveEventPoll;
let loginCarouselTimer;
let notificationReady = false;
let notificationSetupMessage = "";
let notificationSetupBusy = false;
const SESSION_IDLE_MS = 8 * 60 * 60 * 1000;
let lastUserActivityAt = 0;
let lastSessionHeartbeatAt = 0;
let idleLogoutTimer;
let sessionHeartbeatTimer;
let activityListenersInstalled = false;
let authGeneration = 0;
const loginSlides = [
  { photo: "/assets/login-hero-welcome.jpg", fallback: "/assets/login-scene-office.svg", alt: "Smiling professional working on a laptop in an office" },
  { photo: "/assets/login-hero-consultation.jpg", fallback: "/assets/login-scene-office.svg", alt: "Advisor meeting with a customer in an office" },
  { photo: "/assets/login-hero-team.jpg", fallback: "/assets/login-scene-office.svg", alt: "Colleagues collaborating around a laptop" },
];
const notifiedClaims = new Set();
function stopSessionTracking() {
  if (idleLogoutTimer) clearTimeout(idleLogoutTimer);
  if (sessionHeartbeatTimer) clearInterval(sessionHeartbeatTimer);
  idleLogoutTimer = null;
  sessionHeartbeatTimer = null;
}
function finishLocalLogout(message) {
  authGeneration += 1;
  stopSessionTracking();
  liveEvents?.close(); liveEvents = null;
  setCsrfToken("");
  state.assistantHistory = []; state.assistantBusy = false;
  state.assistantOpen = false; state.profileOpen = false;
  state.session.authenticated = false; state.active = "dashboard"; state.notice = message;
  globalThis.history?.replaceState({ view: "dashboard" }, "", globalThis.location.pathname);
  render();
}
async function checkCurrentSession() {
  const generation = authGeneration;
  try {
    const result = await apiRequest("/api/auth/me");
    if (generation === authGeneration && !result?.authenticated && isLoggedIn()) finishLocalLogout("Your session expired. Please log in again.");
  } catch {}
}
async function logoutForInactivity() {
  if (!isLoggedIn()) return;
  if (Date.now() - lastUserActivityAt < SESSION_IDLE_MS) {
    idleLogoutTimer = setTimeout(logoutForInactivity, SESSION_IDLE_MS - (Date.now() - lastUserActivityAt));
    return;
  }
  // Change the screen at the exact idle deadline; network latency must not keep
  // an idle user inside the workspace. The server also enforces its own deadline.
  void signOut().catch(() => {});
  finishLocalLogout("Signed out after eight hours of inactivity. Please log in again.");
}
function noteUserActivity() {
  if (!isLoggedIn()) return;
  const now = Date.now();
  lastUserActivityAt = now;
  if (idleLogoutTimer) clearTimeout(idleLogoutTimer);
  idleLogoutTimer = setTimeout(logoutForInactivity, SESSION_IDLE_MS);
  if (now - lastSessionHeartbeatAt >= 60_000) {
    lastSessionHeartbeatAt = now;
    void checkCurrentSession();
  }
}
function startSessionTracking() {
  if (!activityListenersInstalled) {
    activityListenersInstalled = true;
    for (const eventName of ["pointerdown", "pointermove", "keydown", "touchstart", "wheel", "focusin", "input"]) {
      document.addEventListener(eventName, noteUserActivity, { passive: true });
    }
    document.addEventListener("visibilitychange", () => {
      if (document.visibilityState === "visible" && isLoggedIn()) {
        if (Date.now() - lastUserActivityAt >= SESSION_IDLE_MS) void logoutForInactivity();
        else noteUserActivity();
      }
    });
  }
  lastUserActivityAt = Date.now();
  lastSessionHeartbeatAt = 0;
  if (idleLogoutTimer) clearTimeout(idleLogoutTimer);
  idleLogoutTimer = setTimeout(logoutForInactivity, SESSION_IDLE_MS);
  if (sessionHeartbeatTimer) clearInterval(sessionHeartbeatTimer);
  sessionHeartbeatTimer = setInterval(() => {
    if (isLoggedIn() && Date.now() - lastUserActivityAt < SESSION_IDLE_MS - 30_000) {
      lastSessionHeartbeatAt = Date.now();
      void checkCurrentSession();
    }
  }, 60_000);
}
function notifyAgentOfClaim(event) {
  if (state.session.role !== "agent" || event?.type !== "claim.created" || !event.id || notifiedClaims.has(event.id) || !globalThis.Notification || Notification.permission !== "granted") return;
  notifiedClaims.add(event.id);
  const title = `New claim from ${event.customerName || "a customer"}`;
  const claimUrl = new URL(routeUrl("claims"), globalThis.location.href); claimUrl.searchParams.set("claim", event.id);
  const options = { body: `${event.claimType || "Claim"} · ${event.location || "Location not provided"}`, tag: `claim-${event.id}`, data: { url: `${claimUrl.pathname}${claimUrl.search}`, claimId: event.id } };
  if (globalThis.navigator?.serviceWorker) navigator.serviceWorker.ready.then(registration => registration.showNotification(title, options)).catch(() => new Notification(title, options));
  else new Notification(title, options);
}
function applyWorkspace(data) {
  state.session = data.session;
  state.agents = data.agents || [];
  state.clients = data.clients || [];
  state.claims = data.claims || [];
  state.leads = data.leads || [];
  state.tasks = data.tasks || [];
  state.ledger = data.ledger || [];
  state.settings = data.settings || state.settings;
  state.chatMessages = data.chatMessages || [];
  state.claimUpdates = data.claimUpdates || [];
  state.notifications = data.notifications || [];
  state.integrations = data.integrations || [];
  state.assistantEnabled = Boolean(data.assistantEnabled);
  state.reviewedNotifications = data.reviewedNotifications || [];
  state.userProfiles = state.clients.map((client) => ({id:client.id,name:client.name,phone:client.phone,agentId:client.agentId}));
  if (!state.clients.some((client) => client.id === state.selectedClientId)) state.selectedClientId = state.clients[0]?.id || "";
  if (state.session.role === "user") state.selectedChatUserId = state.session.profileId;
  else if (!state.clients.some((client) => client.id === state.selectedChatUserId)) state.selectedChatUserId = state.clients[0]?.id || "";
  if (!state.claims.some((claim) => claim.id === state.selectedClaimId)) state.selectedClaimId = state.claims[0]?.id || "";
}
async function refreshWorkspace() { applyWorkspace(await apiRequest("/api/workspace")); if (state.session.role === "agent") { try { const result=await apiRequest("/api/reports/summary"); state.employeeReports=result.employees||[]; state.reportMetrics=result.metrics; } catch {} if (state.session.isAdmin) { try { state.provisionedUsers=(await apiRequest("/api/admin/users")).users||[]; state.integrationOutbox=(await apiRequest("/api/integrations/outbox")).items||[]; } catch {} } } }
function connectLiveEvents() {
  liveEvents?.close();
  if (liveEventPoll) globalThis.clearInterval(liveEventPoll);
  const knownClaims = new Set(state.claims.map((claim) => claim.id));
  const checkForNewClaims = async () => {
    if (state.session.role !== "agent") return;
    try {
      const result = await apiRequest("/api/claims");
      const latestClaims = result.claims || [];
      let foundNewClaim = false;
      for (const claim of latestClaims) {
        if (!knownClaims.has(claim.id)) {
          foundNewClaim = true;
          notifyAgentOfClaim({ type: "claim.created", id: claim.id, customerName: state.clients.find((client) => client.id === claim.clientId)?.name, claimType: claim.type, location: claim.location });
        }
        knownClaims.add(claim.id);
      }
      if (foundNewClaim) { state.claims = latestClaims; render(); }
    } catch {}
  };
  liveEventPoll = globalThis.setInterval(checkForNewClaims, 15000);
  if (typeof globalThis.EventSource !== "function") return;
  liveEvents = new EventSource("/api/events");
  liveEvents.addEventListener("update", async (event) => { try { const data=JSON.parse(event.data||"{}"); if (data.type === "claim.created") knownClaims.add(data.id); notifyAgentOfClaim(data); await refreshWorkspace(); render(); } catch {} });
  liveEvents.addEventListener("error", () => { if (liveEvents?.readyState === EventSource.CLOSED) liveEvents = null; });
}

async function enableAgentNotifications() {
  notificationSetupMessage = "";
  notificationSetupBusy = true;
  render();
  try {
    if (!globalThis.isSecureContext) throw new Error("Open the site over HTTPS to enable notifications.");
    if (!globalThis.Notification) throw new Error("This browser does not support notifications. Use a supported browser over HTTPS.");
    if (!globalThis.navigator?.serviceWorker) throw new Error("This browser cannot run the notification service worker. Try Chrome, Edge, or Firefox over HTTPS.");
    if (Notification.permission === "default") await Notification.requestPermission();
    if (Notification.permission !== "granted") throw new Error(Notification.permission === "denied" ? "Notifications are blocked for this site. Allow them in the browser's site settings, then choose Retry setup." : "Notification permission was not granted. Choose Allow in the browser prompt.");
    await navigator.serviceWorker.register("/sw.js?v=24", { scope: "/" });
    const readyRegistration = await new Promise((resolve, reject) => {
      const timeout = globalThis.setTimeout(() => reject(new Error("The notification service did not start. Check whether the browser is blocking this site's service worker, then retry.")), 12000);
      navigator.serviceWorker.ready.then((active) => { globalThis.clearTimeout(timeout); resolve(active); }, (error) => { globalThis.clearTimeout(timeout); reject(error); });
    });
    const activeRegistration = readyRegistration || registration;
    if (typeof activeRegistration.showNotification !== "function") throw new Error("The browser granted permission but could not start the notification service. Refresh and retry setup.");
    notificationReady = true;
    notificationSetupMessage = "Claim alerts are enabled on this device. Keep the workspace open to receive new claim alerts.";
    connectLiveEvents();
  } catch (error) {
    notificationReady = false;
    notificationSetupMessage = error instanceof Error ? error.message : "Notifications could not be enabled. Check this site's browser permissions and retry.";
  } finally {
    notificationSetupBusy = false;
    render();
  }
}
async function restoreAgentNotificationSetup() {
  if (state.session.role !== "agent" || !globalThis.isSecureContext || !globalThis.Notification || Notification.permission !== "granted" || !globalThis.navigator?.serviceWorker) return;
  try {
    await navigator.serviceWorker.register("/sw.js?v=24", { scope: "/" });
    const registration = await navigator.serviceWorker.ready;
    notificationReady = typeof registration.showNotification === "function";
    if (notificationReady) connectLiveEvents();
  } catch {
    notificationReady = false;
  }
}
async function initializeBackend() {
  let sessionRestored = false;
  const generation = authGeneration;
  try {
    const user = await restoreSession();
    if (generation !== authGeneration) return;
    if (!user) { state.session.authenticated = false; state.loginOpen = true; render(); return; }
    setCsrfToken(user.csrfToken);
    state.session = { ...user, role: user.role === "customer" ? "user" : "agent", authenticated: true };
    sessionRestored = true;
    state.loginOpen = false;
    state.backendError = "";
    startSessionTracking();
    render();
    void apiRequest("/api/health").then((health) => { state.demoAccess = health.demoAccess || null; render(); }).catch(() => {});
    void restoreAgentNotificationSetup();
    try {
      await refreshWorkspace();
      const claimId = new URL(globalThis.location.href).searchParams.get("claim");
      if (claimId && state.claims.some((claim) => claim.id === claimId)) { state.selectedClaimId = claimId; state.active = "claims"; }
      state.notice = "";
      connectLiveEvents();
    } catch {
      state.notice = "";
    }
  } catch (error) {
    if (generation !== authGeneration) return;
    state.backendError = error instanceof Error ? error.message : "The claims server could not be reached. Check the backend deployment and its /api route.";
    if (sessionRestored) {
      state.loginOpen = false;
      state.notice = "";
    } else {
      state.session.authenticated = false; state.loginOpen = true; state.notice = "";
    }
  } finally {
    render();
  }
}
function visibleNavigation() {
  return state.session.role === "user"
    ? navItems.filter(([id]) => ["dashboard", "portal"].includes(id))
    : navItems.filter(([id]) => id !== "portal");
}

function loginModal() {
  const demo = state.demoAccess?.accounts?.length ? `<details class="demo-access"><summary>Use a demo account</summary><div class="demo-credentials"><p>Shared demo password: <code>${escapeHtml(state.demoAccess.password)}</code></p><div>${state.demoAccess.accounts.map((account) => `<button type="button" class="demo-account" data-demo-email="${escapeHtml(account.email)}" data-demo-password="${escapeHtml(state.demoAccess.password)}"><span>${escapeHtml(account.name || account.profileId)}</span><small>${escapeHtml(account.role)} &#183; ${escapeHtml(account.email)}</small></button>`).join("")}</div></div></details>` : "";
  return `<main class="auth-screen"><div class="login-carousel" aria-label="Background photo carousel">${loginSlides.map((slide,index)=>`<div class="login-carousel-slide${index===0?" is-active":""}" data-carousel-slide="${index}"><img src="${slide.photo}" data-fallback="${slide.fallback}" alt="${slide.alt}" /></div>`).join("")}<div class="login-carousel-shade"></div></div><aside class="login-hero-copy"><div class="login-brand"><span class="auth-brand-mark">${icon.claims}</span><strong>Biz<span>Yako</span></strong></div><div class="login-copy-content"><p class="login-welcome">WELCOME BACK</p><span class="login-accent" aria-hidden="true"></span><h2>Smarter Tools.<br />Greater Possibilities.</h2><p>Access your claims workspace and continue where you left off.</p><button class="login-learn-more" type="button" data-focus-login>Explore the platform <span aria-hidden="true">&#8594;</span></button></div></aside><section class="login-card" aria-labelledby="login-title"><div class="login-card-brand"><span class="auth-brand-mark">${icon.claims}</span><strong>Biz<span>Yako</span></strong></div><h1 id="login-title">Login to your account</h1><p class="login-intro">Welcome back! Please enter your details.</p><form class="login-form"><label class="login-field"><span class="sr-only">Email address</span><span class="login-input-wrap"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="1"/><path d="m4 7 8 6 8-6"/></svg><input name="email" type="email" autocomplete="username" placeholder="Email address" required maxlength="254" /></span></label><label class="login-field"><span class="sr-only">Password</span><span class="login-input-wrap"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="4" y="10" width="16" height="11" rx="1"/><path d="M8 10V7a4 4 0 1 1 8 0v3m-4 4v3"/></svg><input name="password" type="password" autocomplete="current-password" placeholder="Password" required maxlength="256"/><button class="login-password-toggle" type="button" aria-label="Show password" aria-pressed="false"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2.5 12s3.4-6.2 9.5-6.2 9.5 6.2 9.5 6.2-3.4 6.2-9.5 6.2S2.5 12 2.5 12Z"/><circle cx="12" cy="12" r="2.7"/></svg></button></span></label><button class="primary login-submit" type="submit">Login</button></form><p class="login-error" role="status">${escapeHtml(state.notice)}</p>${demo}</section><div class="login-carousel-controls" aria-hidden="true">${loginSlides.map((_,index)=>`<span data-slide-indicator="${index}"${index===0?' class="is-active"':''}></span>`).join("")}</div></main>`;
}
function securityEditor() {
  return `<form class="security-editor"><div class="panel-title">Account security</div><label>Current password<input name="oldPassword" type="password" autocomplete="current-password" required /></label><label>New password<input name="newPassword" type="password" minlength="12" autocomplete="new-password" required /></label><button class="primary" type="submit">Change password</button></form>`;
}
function floatingAssistant(notifications) {
  if (!state.assistantOpen) return `<button class="assistant-launcher" data-assistant-toggle aria-label="Open assistant">${icon.assistant}<span>Help</span></button>`;
  const choices = state.session.role === "user"
    ? `<button class="assistant-choice" data-assistant-tab="ai"><span>${icon.assistant}</span><strong>Get help with AI</strong><small>Ask a general insurance question</small></button><button class="assistant-choice" data-assistant-tab="chat"><span>${icon.chat}</span><strong>Chat with Real Agent</strong><small>Message your assigned agent</small></button>`
    : `<button class="assistant-choice" data-assistant-tab="ai"><span>${icon.assistant}</span><strong>Chat with AI</strong><small>Get help with an insurance workflow</small></button>`;
  const content = state.assistantTab === "chat" && state.session.role === "user" ? assistantChatView() : state.assistantTab === "ai" ? assistantAiView() : `<div class="assistant-choices">${choices}</div>`;
  return `<aside class="assistant-panel"><header><div><span class="assistant-status"></span><strong>${state.assistantTab === "choices" ? "How can we help?" : state.assistantTab === "chat" ? "Chat with Real Agent" : "Chat with AI"}</strong><small>${state.session.role === "agent" ? "Agent workspace" : "Customer support"}</small></div><div class="assistant-head-actions">${state.assistantTab !== "choices" ? '<button class="assistant-back" data-assistant-home aria-label="Back to help options">Back</button>' : ""}<button data-assistant-toggle aria-label="Close assistant">×</button></div></header>${content}</aside>`;
}
const icon = {
  assistant: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.2a7.2 7.2 0 0 1-7.2 7.2H7l-4 2v-6.2a7.2 7.2 0 1 1 14.4-3"/><path d="M7.5 11.5h4M7.5 14.5h2.8"/><path d="m17.2 3.4.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8z"/></svg>',
  chat: '<svg viewBox="0 0 24 24"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H7l-4 2v-6.5A7.5 7.5 0 1 1 20 11.5Z"/><path d="M8 10h8M8 13h5"/></svg>',
  mobile: '<svg viewBox="0 0 24 24"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/></svg>',
  install: '<svg viewBox="0 0 24 24"><path d="M12 3v11m0 0 4-4m-4 4-4-4"/><path d="M5 15v5h14v-5"/></svg>',
  logout: '<svg viewBox="0 0 24 24"><path d="M10 17l5-5-5-5M15 12H3"/><path d="M12 3h6a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-6"/></svg>',
  follow: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>',
  policy: '<svg viewBox="0 0 24 24"><path d="M7 3h10l3 4v14H4V3h3z"/><path d="m8 14 2.5 2.5L16 11"/></svg>',
  claims: '<svg viewBox="0 0 24 24"><path d="M7 3h10l3 4v14H4V3h3z"/><path d="M8 12h8M8 16h5M15 3v5h5"/></svg>',
  home: '<svg viewBox="0 0 24 24"><path d="M3 11.5 12 4l9 7.5"/><path d="M5 10.5V20h14v-9.5"/><path d="M9 20v-6h6v6"/></svg>',
  users: '<svg viewBox="0 0 24 24"><path d="M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2"/><circle cx="9.5" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>',
  pipeline: '<svg viewBox="0 0 24 24"><path d="M4 6h6"/><path d="M14 6h6"/><path d="M4 12h16"/><path d="M4 18h10"/><circle cx="11" cy="6" r="1.5"/><circle cx="15" cy="18" r="1.5"/></svg>',
  calendar: '<svg viewBox="0 0 24 24"><path d="M8 2v4"/><path d="M16 2v4"/><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18"/></svg>',
  clients: '<svg viewBox="0 0 24 24"><path d="M16 11a4 4 0 1 0-8 0"/><path d="M4 21a8 8 0 0 1 16 0"/><path d="M12 2v3"/></svg>',
  quote: '<svg viewBox="0 0 24 24"><path d="M7 3h10l3 4v14H4V3h3z"/><path d="M8 12h8"/><path d="M8 16h6"/><path d="M15 3v5h5"/></svg>',
  wallet: '<svg viewBox="0 0 24 24"><path d="M3 7h18v13H3z"/><path d="M3 7l3-4h13l2 4"/><path d="M16 14h5"/></svg>',
  tasks: '<svg viewBox="0 0 24 24"><path d="M9 6h11"/><path d="M9 12h11"/><path d="M9 18h11"/><path d="m4 6 1 1 2-2"/><path d="m4 12 1 1 2-2"/><path d="m4 18 1 1 2-2"/></svg>',
  reports: '<svg viewBox="0 0 24 24"><path d="M4 19V5"/><path d="M4 19h16"/><path d="M8 16v-5"/><path d="M13 16V8"/><path d="M18 16v-7"/></svg>',
  settings: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .34 1.88l.06.06-2.12 2.12-.06-.06a1.7 1.7 0 0 0-1.88-.34 1.7 1.7 0 0 0-1 1.55V20h-3v-.09a1.7 1.7 0 0 0-1-1.55 1.7 1.7 0 0 0-1.88.34l-.06.06-2.12-2.12.06-.06A1.7 1.7 0 0 0 4.6 15a1.7 1.7 0 0 0-1.55-1H3v-3h.09a1.7 1.7 0 0 0 1.55-1 1.7 1.7 0 0 0-.34-1.88l-.06-.06 2.12-2.12.06.06A1.7 1.7 0 0 0 8.3 5.4a1.7 1.7 0 0 0 1-1.55V3h3v.09a1.7 1.7 0 0 0 1 1.55 1.7 1.7 0 0 0 1.88-.34l.06-.06 2.12 2.12-.06.06A1.7 1.7 0 0 0 19.4 9c.25.6.84 1 1.55 1H21v3h-.09a1.7 1.7 0 0 0-1.51 1z"/></svg>',
  bell: '<svg viewBox="0 0 24 24"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 7h18s-3 0-3-7"/><path d="M13.73 21a2 2 0 0 1-3.46 0"/></svg>',
};

function render() {
  if (!isLoggedIn()) {
    document.querySelector("#app").innerHTML = loginModal();
    bindEvents();
    return;
  }
  if (state.session.role === "agent" && (!globalThis.isSecureContext || !globalThis.Notification || !globalThis.navigator?.serviceWorker || Notification.permission !== "granted" || !notificationReady)) {
    const denied = globalThis.Notification?.permission === "denied";
    const supported = globalThis.isSecureContext && Boolean(globalThis.Notification) && Boolean(globalThis.navigator?.serviceWorker);
    document.querySelector("#app").innerHTML = `<main class="notification-gate"><section><div class="notification-gate-icon">${icon.bell}</div><span class="eyebrow">AGENT ALERT SETUP</span><h1>Turn on claim alerts</h1><p>Allow notifications and finish this device check before opening the agent workspace. New customer claim notices will appear here while the workspace is open.</p><div class="notification-gate-status"><span class="notification-status-dot ${globalThis.Notification?.permission === "granted" ? "is-ready" : ""}"></span><span>Browser permission</span><strong>${globalThis.Notification?.permission === "granted" ? "Allowed" : denied ? "Blocked" : globalThis.Notification ? "Not enabled" : "Unsupported"}</strong></div><div class="notification-gate-status"><span class="notification-status-dot ${notificationReady ? "is-ready" : ""}"></span><span>Device alert service</span><strong>${notificationReady ? "Ready" : "Needs setup"}</strong></div>${notificationSetupMessage ? `<p class="notification-gate-error" role="status">${escapeHtml(notificationSetupMessage)}</p>` : !globalThis.isSecureContext ? '<p class="notification-gate-error" role="status">Notifications need an HTTPS connection (or localhost during development).</p>' : !globalThis.Notification || !globalThis.navigator?.serviceWorker ? '<p class="notification-gate-error" role="status">This browser is missing notification or service worker support. Open the site in a supported browser over HTTPS.</p>' : denied ? '<p class="notification-gate-error" role="status">Notifications are blocked for this site. Allow them in the browser site settings, then retry setup.</p>' : ''}${supported && !denied ? `<button class="primary notification-enable" data-enable-notifications ${notificationSetupBusy ? "disabled" : ""}>${notificationSetupBusy ? "Setting up alerts…" : globalThis.Notification.permission === "granted" ? "Finish notification setup" : "Enable notifications"}</button>` : ""}<button class="notification-gate-logout" data-logout>Sign out</button></section></main>`;
    bindEvents();
    return;
  }
  if (state.session.role === "user" && !["dashboard", "portal"].includes(state.active)) state.active = "dashboard";
  if (state.session.role === "agent" && state.active === "portal") state.active = "dashboard";
  persistWorkspace();
  const metrics = buildDashboardMetrics(state.clients, state.leads, state.ledger);
  const computedNotifications = buildNotificationQueue({ clients: state.clients, leads: state.leads, ledger: state.ledger });
  const persistedPolicyIds = new Set((state.notifications||[]).filter(item=>item.eventType==="policy.renewal").map(item=>String(item.claimId).split(":")[0]));
  const generated = computedNotifications.filter(item=>!item.policyId||!persistedPolicyIds.has(item.policyId));
  const persisted = (state.notifications||[]).map(item=>({id:item.id,type:item.eventType.replaceAll(".","_"),title:item.title,detail:item.detail,urgency:"medium",relevantParties:[],clientId:state.claims.find(claim=>claim.id===item.claimId)?.clientId,policyId:item.eventType==="policy.renewal"?item.claimId:"",eventType:item.eventType}));
  const notifications = [...persisted,...generated];
  const profile = currentProfile();
  const nav = visibleNavigation();
  document.querySelector("#app").innerHTML = `
    <div class="app-shell role-${state.session.role}">
      <aside class="sidebar">
        <div class="brand"><span>Biz<span>Yako</span></span></div>
        <nav>${nav.map(([id, label, key]) => `
          <button class="nav-item nav-${id} ${state.active === id ? "active" : ""}" data-nav="${id}">
            ${icon[key]}<span>${label}</span>
          </button>`).join("")}</nav>
        <button class="agent-card" data-profile-toggle><div class="avatar">${escapeHtml(profile.name.charAt(0).toUpperCase())}</div><div><strong>${escapeHtml(profile.name)}</strong><small>${escapeHtml(state.session.role === "agent" ? profile.role : "Customer account")} · Edit profile</small></div></button>
        ${state.session.isViewingAsAgent ? `<button class="return-admin-button" data-return-admin>Return to admin workspace</button>` : ""}${state.profileOpen ? state.session.role === "agent" ? `${profileEditor()}${securityEditor()}` : securityEditor() : ""}
      </aside>
      <main class="main">
        <header class="topbar">
          ${state.active === "dashboard" ? "" : `<div><h1>${titleFor(state.active)}</h1><p>${subtitleFor(state.active)}</p></div>`}
          <div class="top-actions"><button class="install-app-button" data-install-app aria-label="Get the app" title="Get the app">${icon.install}<span aria-hidden="true">Get the app</span></button><button class="login-button" data-logout aria-label="Log out" title="Log out">${icon.logout}<span aria-hidden="true">Log out</span></button>${state.session.role === "agent" && state.active !== "dashboard" ? `<div class="route-controls" aria-label="Page navigation"><button class="arrow-btn back-btn" data-history="back" aria-label="Go to previous section"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg><span>Back</span></button><button class="arrow-btn next-btn" data-history="next" aria-label="Go to next section"><span>Next</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button></div>` : ""}<button class="bell" data-nav="notifications" aria-label="Open notifications"><span class="header-action-icon">${icon.bell}</span><span class="notification-count">${state.session.role === "agent" ? notifications.length + state.claimUpdates.filter((update) => !update.read).length : state.claimUpdates.filter((update) => update.userId === currentUser().id).length}</span></button></div>
        </header>
        ${state.notice ? `<div class="notice" role="status">${escapeHtml(state.notice)}</div>` : ""}
        ${state.active === "dashboard" ? (state.session.role === "agent" ? dashboard(metrics) : userDashboard()) : ""}
        ${state.active === "claims" ? claimsView() : ""}
        ${state.active === "leads" ? leadsView() : ""}
        ${state.active === "pipeline" ? pipelineView() : ""}
        ${state.active === "renewals" ? renewalsView() : ""}
        ${state.active === "clients" ? clientsView() : ""}
        ${state.active === "quotes" ? quotesView() : ""}
        ${state.active === "commissions" ? commissionsView() : ""}
        ${state.active === "notifications" ? notificationsView(notifications) : ""}
        ${state.active === "tasks" ? tasksView() : ""}
        ${state.active === "reports" ? reportsView(metrics) : ""}
        ${state.active === "settings" ? settingsView() : ""}
        ${state.active === "agents" ? agentsView() : ""}
        ${state.active === "portal" ? userPortalView() : ""}
      </main>
    </div>${state.loginOpen ? loginModal() : ""}${floatingAssistant(notifications)}`;
  bindEvents();
}

function titleFor(id) {
  return { claims: "Claims desk", leads: "Leads", pipeline: "Pipeline", renewals: "Renewals", clients: "Clients", quotes: "Quote Comparison", commissions: "Commissions", notifications: "Notifications", tasks: "Tasks", reports: "Reports", settings: "Settings", agents: "Agent profiles", portal: "My insurance" }[id];
}

function subtitleFor(id) {
  return {
    dashboard: "Here is what is happening with your insurance business today.",
    claims: "Register losses, triage exposure, coordinate assessment, and keep every decision auditable.",
    leads: "Capture, qualify, and follow up with prospects from one desk.",
    pipeline: "Move opportunities forward without duplicating the leads module.",
    renewals: "See urgent renewals and send reminders before policies lapse.",
    clients: "All client, dependent, policy, and claim details in one place.",
    quotes: "Compare premiums and commission across insurers.",
    commissions: "Track what has been paid and what is still owed.",
    tasks: "Today's follow-ups and renewal actions.",
    reports: "Per-employee production, pipeline, commission, and renewal workload.",
    notifications: "Automatic reminders for expiry, referrals, renewals, and overdue commission.",
    settings: "Workspace preferences for the agent desk.",
    agents: "Meet the team and choose an agent profile for this demo workspace.",
    portal: "Your policies, claim notices, agent chat, and claim updates in one place.",
  }[id];
}

function statCards(metrics) {
  const cards = [
    ["New Leads", metrics.newLeads, "18% vs last 30 days", "green", "leads", "users"],
    ["Follow Ups", metrics.followUps, "Due this week", "blue", "pipeline", "follow"],
    ["Quotes Sent", metrics.quotesSent, "12% vs last 30 days", "violet", "quotes", "quote"],
    ["Policies Sold", metrics.policiesSold, "10% vs last 30 days", "green", "clients", "policy"],
    ["Renewals", metrics.renewals, "Expiring in 30 days", "amber", "renewals", "calendar"],
  ];
  return cards.map(([label, value, note, tone, route, visual]) => `<button class="stat-card ${tone}" data-nav="${route}"><span class="stat-head"><small>${label}</small><i class="stat-icon">${icon[visual]}</i></span><strong>${value}</strong><span>${note}</span></button>`).join("");
}

function dashboard(metrics) {
  const stageColors = ["#0b3b70", "#1262a8", "#1689d5", "#55afe5", "#a4d8f4"];
  const stageCounts = pipelineStages.map((stage) => state.leads.filter((lead) => lead.stage === stage).length);
  const totalStages = stageCounts.reduce((sum, count) => sum + count, 0);
  let offset = 0;
  const gradient = stageCounts.map((count, index) => {
    const start = offset;
    offset += totalStages ? (count / totalStages) * 100 : 0;
    return `${stageColors[index]} ${start}% ${offset}%`;
  });
  if (!totalStages) gradient.push("#e2e8f0 0% 100%");
  return `
    <section class="stats-grid">${statCards(metrics)}</section>
    <section class="dashboard-grid">
      <article class="panel">
        <div class="panel-title">Pipeline Overview</div>
        <div class="donut-row">
          <div class="donut" role="img" aria-label="Pipeline stages: ${pipelineStages.map((stage, index) => `${stageCounts[index]} ${stage}`).join(", ")}" style="--pipeline-gradient:conic-gradient(from -90deg,${gradient.join(",")})"><span><small>Total Leads</small><b>${totalStages}</b></span></div>
          <div class="legend">${pipelineStages.map((stage, index) => {
            const count = stageCounts[index];
            const share = totalStages ? Math.round(count / totalStages * 100) : 0;
            return `<div><i style="--stage-color:${stageColors[index]}"></i><span>${stage}</span><b>${count}</b><small>${share}%</small></div>`;
          }).join("")}</div>
        </div>
      </article>
      <article class="panel">
        <div class="panel-title">Upcoming Renewals <button data-nav="renewals">View all</button></div>
        ${renewalCards(buildRenewalRows(state.clients).filter((row) => row.daysLeft >= 0).slice(0, 3), true)}
      </article>
      <article class="panel">
        <div class="panel-title">Tasks for Today <button data-nav="tasks">View all</button></div>
        ${taskList(state.tasks.slice(0, 3))}
      </article>
    </section>`;
}

function userDashboard() {
  const person = state.clients.find((client) => client.id === currentUser().id) || state.clients[0];
  const agent = state.agents.find((item) => item.id === currentUser().agentId) || state.agents[0];
  const claims = state.claims.filter((claim) => claim.clientId === person.id);
  return `<section class="user-dashboard-welcome"><div><span class="eyebrow">YOUR INSURANCE SPACE</span><h2>Welcome, ${escapeHtml(person.name.split(" ")[0])}</h2><p>View your cover, report a claim, or contact your assigned agent.</p></div><button class="primary" data-nav="portal">Open my insurance</button></section><section class="stats-grid portal-stats"><article class="stat-card"><small>Active policies</small><strong>${person.policies.length}</strong><span>Cover in your account</span></article><article class="stat-card"><small>Claims in progress</small><strong>${claims.filter((claim) => claim.status !== "Closed").length}</strong><span>Track claim updates</span></article><article class="stat-card"><small>Your agent</small><strong class="agent-stat-name">${escapeHtml(agent.name)}</strong><span>${escapeHtml(agent.specialty)}</span></article></section><section class="dashboard-grid"><article class="panel"><div class="panel-title">My policies</div>${table(["Cover", "Provider", "Renewal"], person.policies.map((policy) => [escapeHtml(policy.type), escapeHtml(policy.insurer), fmtDate(policy.nextRenewal)]))}</article><article class="panel"><div class="panel-title">Assigned agent</div><div class="agent-summary"><div class="avatar">${escapeHtml(agent.name.charAt(0))}</div><div><strong>${escapeHtml(agent.name)}</strong><span>${escapeHtml(agent.specialty)}</span><span>${agent.available ? "Available" : "Away"}</span></div><button class="secondary-button" data-assistant-open-tab="chat">Chat with agent</button></div></article></section>`;
}

function agentsView() {
  return `<section class="agent-directory-intro"><div><span class="eyebrow">TEAM DIRECTORY</span><h2>Agent profiles</h2><p>Agent access is controlled by workspace accounts.</p></div><span class="directory-count">${state.agents.length} team profiles</span></section>${state.agents.length ? `<section class="agent-directory">${state.agents.map((agent) => `<article class="panel agent-profile-card ${state.session.profileId === agent.id ? "current" : ""}"><div class="agent-profile-top"><div class="avatar">${escapeHtml(agent.name.charAt(0))}</div><span class="availability ${agent.available ? "available" : "away"}">${agent.available ? "Available" : "Away"}</span></div><h3>${escapeHtml(agent.name)}</h3><p>${escapeHtml(agent.role)}</p><small>${escapeHtml(agent.specialty || "Insurance services")}</small><div class="agent-contact"><span>${escapeHtml(agent.email || "No email listed")}</span><span>${escapeHtml(agent.phone || "No phone listed")}</span></div>${state.session.isAdmin ? `<button class="secondary-button" data-select-agent="${escapeHtml(agent.id)}">${state.session.profileId === agent.id ? "Current profile" : "Switch to agent"}</button>` : state.session.profileId===agent.id?"<span>Current profile</span>":""}</article>`).join("")}</section>` : '<div class="page-empty"><strong>No agent profiles yet</strong><span>Ask the workspace administrator to add an agent profile.</span></div>'}`;
}

function userPortalView() {
  const user = currentUser();
  const client = state.clients.find((item) => item.id === user.id) || state.clients[0];
  const agent = state.agents.find((item) => item.id === user.agentId) || state.agents[0];
  const claims = state.claims.filter((claim) => claim.clientId === client.id);
  const updates = state.claimUpdates.filter((update) => update.userId === user.id);
  const agentOptions = state.agents.map((item) => `<option value="${escapeHtml(item.id)}" ${item.id === agent.id ? "selected" : ""}>${escapeHtml(item.name)} · ${escapeHtml(item.specialty || item.role)}</option>`).join("");
  const claimCards = claims.length ? claims.map((claim) => `<article class="portal-claim-card"><div class="portal-claim-heading"><div><span class="eyebrow">${escapeHtml(claim.id)}</span><h3>${escapeHtml(claim.type)}</h3></div><b class="claim-status">${escapeHtml(claim.status)}</b></div><p class="portal-claim-meta">${fmtDate(claim.lossDate)} <span>·</span> ${escapeHtml(claim.location || "Location not provided")}</p><div class="portal-claim-documents">${(claim.documents||[]).map((doc)=>`<a class="document-link" href="${escapeHtml(doc.downloadUrl)}">${icon.claims}<span>${escapeHtml(doc.fileName)}</span><small>View</small></a>`).join("") || '<span class="portal-no-documents">No documents attached yet</span>'}</div><label class="portal-upload-button">${icon.claims}<span>Upload claim form or document</span><input type="file" data-claim-upload="${escapeHtml(claim.id)}" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" multiple /></label></article>`).join("") : '<div class="portal-empty"><span class="portal-empty-icon">'+icon.claims+'</span><strong>No claims submitted</strong><p>Submit your first claim notice above. You can attach forms and supporting documents with it.</p></div>';
  const noticeCards = updates.length ? updates.slice().reverse().map((update) => `<article class="portal-update"><span class="portal-update-mark">${icon.bell}</span><div><strong>${escapeHtml(update.title)}</strong><span>${escapeHtml(update.detail)}</span><small>${escapeHtml(update.createdAt)}</small></div></article>`).join("") : '<div class="portal-empty portal-empty-compact"><strong>You’re all caught up</strong><p>Claim updates from your agent will appear here.</p></div>';
  return `<section class="portal-welcome"><div class="portal-welcome-mark">${icon.claims}</div><div class="portal-welcome-copy"><span class="eyebrow">CUSTOMER WORKSPACE</span><h2>Your cover and claims</h2><p>Report an incident, send forms to your agent, and follow claim progress.</p></div><button class="secondary-button" data-assistant-open-tab="chat">${icon.chat}<span>Chat with agent</span></button></section><section class="portal-layout"><div class="portal-main"><article class="panel portal-form-panel"><div class="portal-section-heading"><div><span class="eyebrow">NEW CLAIM</span><h3>Report an incident</h3><p>Complete the details and attach any forms or evidence you already have.</p></div><span class="portal-step">01 <i>/</i> 01</span></div><form class="user-claim-form"><label>Policy<select name="policyId" required>${client.policies.map((policy) => `<option value="${escapeHtml(policy.id)}">${escapeHtml(policy.type)} · ${escapeHtml(policy.insurer)}</option>`).join("")}</select></label><label>Incident type<input name="type" required maxlength="120" placeholder="e.g. Motor accident" /></label><label>Date of incident<input name="lossDate" type="date" required /></label><label>Incident location<input name="location" required maxlength="180" placeholder="Town or facility" /></label><label>Contact name<input name="contactName" required maxlength="120" value="${escapeHtml(client.name)}" autocomplete="name" /></label><label>Contact phone<input name="contactPhone" required maxlength="40" value="${escapeHtml(client.phone)}" type="tel" autocomplete="tel" /></label><label class="wide">Contact email<input name="contactEmail" required maxlength="254" value="${escapeHtml(state.session.email || "")}" type="email" autocomplete="email" /></label><label class="wide">What happened?<textarea name="description" rows="4" required maxlength="5000" placeholder="Describe what happened and any immediate assistance needed."></textarea></label><label class="wide claim-agent-field">Agent to tag<select name="agentId" required>${agentOptions}</select><small>The selected agent will be assigned this claim and notified when you submit.</small></label><label class="claim-file-drop wide"><span class="claim-file-icon">${icon.claims}</span><span class="claim-file-copy"><strong>Attach claim forms and supporting documents</strong><small>PDF, JPG, PNG, or WebP · up to 3 MB per file</small></span><span class="claim-file-action">Choose files</span><input name="claimFiles" type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp" multiple /></label><span class="claim-file-selection wide" data-claim-file-names>No files selected</span><button class="primary claim-submit-button" type="submit">Submit claim and notify agent</button></form></article><article class="panel portal-claims-panel"><div class="portal-section-heading"><div><span class="eyebrow">CLAIM HISTORY</span><h3>My claims <span class="portal-count">${claims.length}</span></h3><p>Open a claim to review its documents and current status.</p></div></div><div class="portal-claim-list">${claimCards}</div></article></div><aside class="portal-side"><article class="panel portal-agent-panel"><div class="panel-title">Your assigned agent</div><div class="portal-agent-card"><div class="portal-agent-avatar">${escapeHtml(agent.name.charAt(0))}</div><div class="portal-agent-info"><strong>${escapeHtml(agent.name)}</strong><span>${escapeHtml(agent.specialty)}</span><small>${escapeHtml(agent.email)}</small></div><span class="availability ${agent.available ? "available" : "away"}">${agent.available ? "Available" : "Away"}</span></div><p class="portal-agent-hint">Choose an agent in the claim form to tag them and send the claim directly to their queue.</p><button class="primary chat-agent-button" data-assistant-open-tab="chat">${icon.chat}<span>Message your agent</span></button></article><article class="panel portal-updates-panel"><div class="panel-title">Claim updates</div><div class="portal-updates-list">${noticeCards}</div></article></aside></section>`;
}

function assistantNotificationsView(notifications) {
  if (state.session.role === "user") {
    const updates = state.claimUpdates.filter((update) => update.userId === currentUser().id).slice().reverse();
    const alerts=(state.notifications||[]).filter(item=>!item.eventType.startsWith("claim.")).map(item=>`<article class="assistant-notice"><span class="assistant-notice-icon">${icon.bell}</span><div><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.detail)}</p><small>${escapeHtml(item.createdAt)}</small></div></article>`).join("");
    return `<div class="assistant-content">${alerts}${updates.map((update) => `<article class="assistant-notice"><span class="assistant-notice-icon">${icon.claims}</span><div><strong>${escapeHtml(update.title)}</strong><p>${escapeHtml(update.detail)}</p><small>${escapeHtml(update.createdAt)}</small></div></article>`).join("") || '<div class="assistant-empty">No claim notifications yet. Updates from your agent will show here.</div>'}</div>`;
  }
  const updates = state.claimUpdates.slice().reverse().map((update) => `<article class="assistant-notice"><span class="assistant-notice-icon">${icon.claims}</span><div><strong>${escapeHtml(update.title)}</strong><p>${escapeHtml(update.detail)}</p><small>${escapeHtml(update.createdAt)} · ${escapeHtml(update.clientName)}</small></div><button data-open-claim="${escapeHtml(update.claimId)}" aria-label="Open claim">Open</button></article>`);
  const queue = notifications.slice(0, 6).map((item) => `<article class="assistant-notice"><span class="assistant-notice-icon">${icon.bell}</span><div><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.detail)}</p></div><button data-nav="notifications" aria-label="Open notification">View</button></article>`);
  return `<div class="assistant-content">${updates.join("")}${queue.join("")}${!updates.length && !queue.length ? '<div class="assistant-empty">You are all caught up.</div>' : ""}</div>`;
}

function assistantAiView() {
  if (!state.assistantEnabled) return `<div class="assistant-ai"><p>AI chat is currently unavailable. The workspace administrator needs to configure the AI service.</p></div>`;
  const customer = state.session.role === "user";
  return `<div class="assistant-ai"><p>${customer ? "General insurance guidance. Your real agent can answer questions about your specific claim or policy." : "Operations guidance for staff. Verify policy wording and review all decisions."}</p><div class="chat-transcript" aria-live="polite">${state.assistantHistory.map((item) => `<div class="chat-message ${item.role === "user" ? "mine" : "theirs"}"><small>${item.role === "user" ? "You" : "AI assistant"}</small><p>${escapeHtml(item.content)}</p></div>`).join("") || '<div class="assistant-empty">Ask a question to get started.</div>'}</div><form class="assistant-ai-form"><input name="message" maxlength="4000" placeholder="Ask a question…" required ${state.assistantBusy ? "disabled" : ""}/><button class="primary" type="submit" ${state.assistantBusy ? "disabled" : ""}>${state.assistantBusy ? "Working…" : "Send"}</button></form></div>`;
}

function assistantChatView() {
  if (state.session.role === "agent" && !state.userProfiles.length) return `<div class="assistant-empty"><strong>No customers to message yet.</strong><span>Create a customer profile in the Clients tab first.</span></div>`;
  const user = state.session.role === "user" ? currentUser() : state.userProfiles.find((item) => item.id === state.selectedChatUserId) || state.userProfiles[0];
  const agent = state.agents.find((item) => item.id === user.agentId) || state.agents[0];
  const messages = state.chatMessages.filter((message) => message.userId === user.id);
  return `<div class="assistant-chat">${state.session.role === "agent" ? `<label class="chat-contact-select">Customer<input type="search" data-chat-user-picker list="chat-customer-options" value="${escapeHtml(customerPickerLabel(user))}" placeholder="Search customers" autocomplete="off" />${customerPicker("chat-customer-options", state.userProfiles)}</label>` : `<div class="chat-assigned-agent"><div class="avatar">${escapeHtml(agent.name.charAt(0))}</div><span>Chat with <strong>${escapeHtml(agent.name)}</strong></span></div><label class="chat-contact-select">Attach an agent<select data-chat-agent>${state.agents.map((item) => `<option value="${escapeHtml(item.id)}" ${item.id === agent.id ? "selected" : ""}>${escapeHtml(item.name)}</option>`).join("")}</select></label>`}<div class="chat-transcript" aria-live="polite">${messages.map((message) => `<div class="chat-message ${message.senderRole === state.session.role ? "mine" : "theirs"}"><small>${escapeHtml(message.senderName)} · ${escapeHtml(message.time)}</small><p>${escapeHtml(message.text)}</p></div>`).join("") || '<div class="assistant-empty">Start a conversation with your assigned agent.</div>'}</div><form class="assistant-chat-form"><label class="sr-only" for="assistant-message">Message</label><input id="assistant-message" name="message" placeholder="Write a message…" required maxlength="1000" /><button class="primary" type="submit" aria-label="Send message">${icon.quote}</button></form></div>`;
}

function renewalCards(rows, interactive = false) {
  return rows.length ? rows.map((row) => interactive ? `<button type="button" class="renewal-card renewal-card-link" data-renewal-client="${escapeHtml(row.clientId)}" data-renewal-policy="${escapeHtml(row.id)}" aria-label="Open ${escapeHtml(row.clientName)}’s ${escapeHtml(row.type)} policy, renews ${fmtDate(row.nextRenewal)}">
    <span class="renewal-card-main"><strong>${escapeHtml(row.clientName)}</strong><span>${escapeHtml(row.type)} Insurance - ${escapeHtml(row.insurer)}</span><small>${row.daysLeft} days left</small></span>
    <span class="renewal-card-date"><b class="${row.daysLeft <= 7 ? "danger" : row.daysLeft <= 14 ? "warn" : "ok"}">${row.daysLeft} days</b><small>${fmtDate(row.nextRenewal)}</small><i aria-hidden="true">›</i></span>
  </button>` : `<div class="renewal-card">
    <div><strong>${escapeHtml(row.clientName)}</strong><span>${escapeHtml(row.type)} Insurance - ${escapeHtml(row.insurer)}</span><small>${row.daysLeft} days left</small></div>
    <div><b class="${row.daysLeft <= 7 ? "danger" : row.daysLeft <= 14 ? "warn" : "ok"}">${row.daysLeft} days</b><small>${fmtDate(row.nextRenewal)}</small></div>
  </div>`).join("") : '<div class="page-empty page-empty-compact"><strong>No upcoming renewals</strong><span>Renewals due soon will appear here.</span></div>';
}

function leadsView() {
  return `<section class="work-split"><article class="panel lead-capture-panel">
    <div class="section-intro"><span class="eyebrow">NEW OPPORTUNITY</span><h2>Add a lead</h2><p>Capture the customer’s insurance need and assign the first follow-up.</p></div>
    <form class="lead-form">
      <label>Customer name<input name="name" placeholder="Full name" autocomplete="name" required /></label>
      <label>Insurance need<input name="product" placeholder="e.g. Private motor" /></label>
      <label>Estimated premium<input name="value" type="number" min="0" placeholder="KES" /></label>
      <label>Lead source<input name="source" placeholder="e.g. WhatsApp" /></label>
      <button class="primary" type="submit">Add lead</button>
    </form>
    <div class="upload-box"><label for="lead-upload"><strong>Import leads</strong><span>CSV or Excel with name, phone, email, insurance need, premium, and source.</span></label><input id="lead-upload" class="lead-upload" type="file" accept=".csv,.xls,.xlsx" /><small>${state.uploadSummary}</small></div>
  </article><article class="panel recent-leads-panel"><div class="panel-title"><span>Recent leads</span><span class="panel-count">${state.leads.length}</span></div>${state.leads.length ? state.leads.slice(0, 12).map(leadRow).join("") : '<div class="page-empty"><strong>No leads yet</strong><span>Add a lead or import your customer list to start the pipeline.</span></div>'}</article></section>`;
}

function claimsView() {
  const all = state.claims;
  const open = all.filter((claim) => claim.status !== "Closed");
  const urgent = open.filter((claim) => claim.priority === "High");
  const outstanding = open.reduce((sum, claim) => sum + Math.max(0, claim.reserve - claim.paid), 0);
  const filtered = all.filter((claim) => {
    const client = state.clients.find((row) => row.id === claim.clientId);
    const match = `${claim.id} ${claim.type} ${claim.status} ${client?.name || ""}`.toLowerCase().includes(state.claimQuery.toLowerCase());
    return match && (state.claimFilter === "All" || claim.status === state.claimFilter);
  });
  const selected = all.find((claim) => claim.id === state.selectedClaimId) || filtered[0];
  const client = selected && state.clients.find((row) => row.id === selected.clientId);
  const policies = state.clients.flatMap((person) => person.policies.map((policy) => ({ ...policy, clientId: person.id, clientName: person.name })));
  const statuses = ["New", "Triage", "Investigation", "Assessment", "Payment review", "Closed"];
  return `<section class="claim-metrics">
    <article><span>Open claims</span><strong>${open.length}</strong><small>Across all products</small></article><article class="claim-alert"><span>High priority</span><strong>${urgent.length}</strong><small>Needs active attention</small></article><article><span>Outstanding exposure</span><strong>${fmtKES(outstanding)}</strong><small>Reserve less paid</small></article><article><span>Closed claims</span><strong>${all.length - open.length}</strong><small>This workspace</small></article>
  </section>
  <section class="claims-layout"><article class="panel claim-queue">
    <div class="panel-title">Claim register <span class="claim-count">${filtered.length} cases</span></div>
    <input class="claim-search" value="${escapeHtml(state.claimQuery)}" placeholder="Search claim, client or status" aria-label="Search claims" />
    <div class="filters claim-filters">${["All", ...statuses].map((status) => `<button data-claim-filter="${status}" class="${state.claimFilter === status ? "selected" : ""}">${status}</button>`).join("")}</div>
    ${filtered.map((claim) => { const person = state.clients.find((row) => row.id === claim.clientId); return `<button class="claim-queue-row ${selected?.id === claim.id ? "selected" : ""}" data-claim="${escapeHtml(claim.id)}"><span class="claim-row-top"><strong>${escapeHtml(claim.id)}</strong><i class="priority ${escapeHtml(claim.priority.toLowerCase())}">${escapeHtml(claim.priority)}</i></span><b>${escapeHtml(person?.name || "Unknown client")}</b><span>${escapeHtml(claim.type)}</span><small>${escapeHtml(claim.status)} · Reported ${fmtDate(claim.reported)}</small></button>`; }).join("") || '<div class="empty">No claims match this filter.</div>'}
  </article><div class="claim-main"><article class="panel fnol-panel"><div class="panel-title">First notice of loss <small>FNOL intake</small></div><form class="fnol-form">
    <label>Client and policy<input name="policyLabel" list="fnol-policy-options" autocomplete="off" placeholder="Search customer or policy" required /><datalist id="fnol-policy-options">${policies.map((policy) => `<option value="${escapeHtml(policyPickerLabel(policy))}"></option>`).join("")}</datalist><small>Type a customer name, policy type, or insurer to narrow the list.</small></label>
    <label>Loss type<input name="type" placeholder="e.g. Motor collision" required /></label><label>Date of loss<input name="lossDate" type="date" required /></label><label>Incident location<input name="location" placeholder="Town or facility" /></label>
    <label class="wide">Incident details<textarea name="description" rows="2" placeholder="What happened? Include immediate safety or assistance needs."></textarea></label><button class="primary" type="submit">Register claim</button>
  </form></article>
  ${selected ? `<article class="panel claim-detail"><div class="claim-detail-heading"><div><small class="eyebrow">${escapeHtml(selected.id)} · ${escapeHtml(selected.policyId.toUpperCase())}</small><h2>${escapeHtml(selected.type)}</h2><p>${escapeHtml(client?.name || "Unknown client")} · ${escapeHtml(selected.contactPhone || client?.phone || "No phone")} · ${escapeHtml(selected.location || "Location not recorded")}</p>${selected.contactEmail ? `<p class="claim-contact">Claim contact: ${escapeHtml(selected.contactName || client?.name || "")} · ${escapeHtml(selected.contactEmail)}</p>` : ""}</div><i class="priority ${escapeHtml(selected.priority.toLowerCase())}">${escapeHtml(selected.priority)} priority</i></div>
    <div class="claim-timeline">${["FNOL", "Triage", "Investigation", "Assessment", "Payment"].map((step, i) => `<div class="${i <= Math.max(0, ["New","Triage","Investigation","Assessment","Payment review","Closed"].indexOf(selected.status)) ? "done" : ""}"><i></i><span>${step}</span></div>`).join("")}</div>
    <div class="claim-facts"><div><small>Loss date</small><strong>${fmtDate(selected.lossDate)}</strong></div><div><small>Reported</small><strong>${fmtDate(selected.reported)}</strong></div><div><small>Reserve</small><strong>${fmtKES(selected.reserve)}</strong></div><div><small>Paid to date</small><strong>${fmtKES(selected.paid)}</strong></div><div><small>Outstanding</small><strong>${fmtKES(Math.max(0, selected.reserve - selected.paid))}</strong></div></div>
    <p class="claim-description">${escapeHtml(selected.description || "No incident details recorded.")}</p>
    <form class="claim-update-form" data-update-claim="${escapeHtml(selected.id)}"><label>Status<select name="status">${statuses.map((status) => `<option ${selected.status === status ? "selected" : ""}>${escapeHtml(status)}</option>`).join("")}</select></label><label>Priority<select name="priority">${["Normal","High","Urgent"].map((priority) => `<option ${selected.priority === priority ? "selected" : ""}>${priority}</option>`).join("")}</select></label><label>Adjuster<input name="adjuster" value="${escapeHtml(selected.adjuster || "")}" placeholder="Assign owner" /></label><label>Assessment vendor<input name="vendor" value="${escapeHtml(selected.vendor || "")}" placeholder="Repairer, hospital or assessor" /></label><label>Reserve (KES)<input name="reserve" type="number" min="0" value="${selected.reserve}" /></label><label>Payment (KES)<input name="payment" type="number" min="0" placeholder="0" /></label><label class="wide">Add note<input name="note" placeholder="Assessment update, decision rationale or next action" /></label><button class="primary" type="submit">Save case update</button></form>
    <div class="claim-lower"><div><h3>Evidence checklist</h3><div class="doc-list">${["Claim form", "Incident / police report", "Photos or medical records", "Repair estimate / invoices"].map((doc) => `<label><input type="checkbox" data-claim-doc="${escapeHtml(selected.id)}|${doc}" ${selected.evidence?.includes(doc) ? "checked" : ""} />${doc}</label>`).join("")}</div><label class="upload-documents">Attach evidence<input type="file" data-claim-upload="${escapeHtml(selected.id)}" accept="application/pdf,image/jpeg,image/png,image/webp" /></label>${(selected.documents||[]).map((doc)=>`<a class="document-link" href="${escapeHtml(doc.downloadUrl)}">${escapeHtml(doc.fileName)} &middot; Download</a>`).join("")}</div><div><h3>Activity history</h3><div class="claim-history">${selected.history.slice().reverse().map((entry) => `<p><i></i>${escapeHtml(entry)}</p>`).join("")}</div></div></div>
  </article>` : '<article class="panel empty">Select a claim to review its details.</article>'}</div></section>`;
}
function leadRow(lead) {
  return `<article class="data-row lead-recent-row"><div class="lead-recent-main"><strong>${escapeHtml(lead.name)}</strong><span>${escapeHtml(lead.product || "Insurance enquiry")}</span></div><div class="lead-recent-meta"><div><small>Estimated premium</small><b class="lead-recent-amount">${fmtKES(lead.value)}</b></div><div><small>Status</small><b class="lead-stage-badge">${escapeHtml(lead.stage)}</b></div></div></article>`;
}

function pipelineView() {
  return `<section class="kanban">${pipelineStages.map((stage) => `
    <article class="kanban-col"><div class="kanban-title">${stage} (${state.leads.filter((lead) => lead.stage === stage).length})</div>
      ${state.leads.filter((lead) => lead.stage === stage).map((lead) => `
        <div class="lead-card"><strong>${escapeHtml(lead.name)}</strong><span>${escapeHtml(lead.product)}</span><small>${escapeHtml(lead.lastContact)}</small>
          <div><button data-move="${escapeHtml(lead.id)}" data-dir="-1" aria-label="Move lead back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button><button data-move="${escapeHtml(lead.id)}" data-dir="1" aria-label="Move lead forward"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button></div>
        </div>`).join("") || '<div class="empty">Empty</div>'}
    </article>`).join("")}</section>`;
}

function renewalsView() {
  const rows = buildRenewalRows(state.clients).filter((row) => state.renewalFilter === "all" || (state.renewalFilter === "overdue" && row.daysLeft < 0) || (row.daysLeft >= 0 && row.daysLeft <= Number(state.renewalFilter)));
  const filters = [["7", "Next 7 days"], ["14", "Next 14 days"], ["30", "Next 30 days"], ["overdue", "Overdue"], ["all", "All"]];
  return `<section class="panel"><div class="filters">${filters.map(([filter, label]) => `<button class="${state.renewalFilter === filter ? "selected" : ""}" data-renewal-filter="${filter}">${label}</button>`).join("")}</div>${table(["Client", "Policy", "Insurer", "Premium", "Renews", "Days", "Status", "Reminder"], rows.map((row) => {
    const status = renewalStatus(row.daysLeft);
    return [
    `<strong>${escapeHtml(row.clientName)}</strong><small>${escapeHtml(row.phone)}</small>`,
    escapeHtml(row.type),
    escapeHtml(row.insurer),
    fmtKES(row.premium),
    fmtDate(row.nextRenewal),
    row.daysLeft < 0 ? `${Math.abs(row.daysLeft)} days overdue` : row.daysLeft === 0 ? "Due today" : `${row.daysLeft} days`,
    `<b class="${status.tone}">${status.label}</b>`,
    `<span class="status-text ${status.tone}">${status.tone === "danger" ? "Action needed" : status.tone === "warn" ? "Watch" : "Healthy"}</span>`,
    `<div class="action-stack"><button data-reminder="${escapeHtml(row.id)}:sms">${state.reminders[`${row.id}:sms`] ? "SMS sent" : "Send SMS"}</button><button data-reminder="${escapeHtml(row.id)}:email">${state.reminders[`${row.id}:email`] ? "Email sent" : "Send email"}</button></div>`,
    ];
  }))}</section>`;
}

function clientContactActions(client, label = "") {
  const links = buildContactLinks(client, `Hello ${client.name}, this is Peter from BizYako Insurance Agent OS. I am reaching out about your insurance record.`);
  return `<div class="contact-actions ${label ? "compact" : ""}"><a href="${escapeHtml(links.whatsappUrl)}" target="_blank" rel="noopener" data-contact="whatsapp:${escapeHtml(client.id)}">${label || "WhatsApp"}</a><a href="${escapeHtml(links.smsUrl)}" data-contact="sms:${escapeHtml(client.id)}">${label ? "SMS" : "Message"}</a></div>`;
}

function customerPickerLabel(client) {
  return `${client.name} · ${client.phone || client.id}`;
}
function customerPicker(id, clients = state.clients) {
  return `<datalist id="${id}">${clients.map((client) => `<option value="${escapeHtml(customerPickerLabel(client))}"></option>`).join("")}</datalist>`;
}
function policyPickerLabel(policy) {
  return `${policy.clientName} · ${policy.type} · ${policy.insurer} (${policy.id})`;
}

function clientsView() {
  const filtered = state.clients.filter((client) => `${client.name} ${client.phone}`.toLowerCase().includes(state.clientQuery.toLowerCase()));
  const pageCount = Math.max(1, Math.ceil(filtered.length / state.clientPageSize));
  state.clientPage = Math.min(Math.max(1, state.clientPage), pageCount);
  const pageClients = filtered.slice((state.clientPage - 1) * state.clientPageSize, state.clientPage * state.clientPageSize);
  const selected = filtered.find((client) => client.id === state.selectedClientId) || pageClients[0];
  if (selected && selected.id !== state.selectedClientId) state.selectedClientId = selected.id;
  const clientClaims = selected ? state.claims.filter((claim) => claim.clientId === selected.id) : [];
  const policyCards = (selected?.policies || []).map((policy) => `<article class="client-policy-card ${state.selectedPolicyId === policy.id ? "is-renewal-target" : ""}" ${state.selectedPolicyId === policy.id ? 'id="selected-renewal-policy"' : ""}><div class="client-policy-top"><span class="eyebrow">${escapeHtml(policy.id)}</span><b class="claim-status">Active</b></div><h3>${escapeHtml(policy.type)}</h3><p>${escapeHtml(policy.insurer)}</p><dl><div><dt>Sum insured</dt><dd>${fmtKES(policy.sumInsured)}</dd></div><div><dt>Premium</dt><dd>${fmtKES(policy.premium)}</dd></div><div><dt>Cover started</dt><dd>${fmtDate(policy.inception)}</dd></div><div><dt>Renews</dt><dd>${fmtDate(policy.nextRenewal)}</dd></div></dl></article>`).join("");
  const docs = clientClaims.flatMap((claim) => (claim.documents || []).map((doc) => ({ ...doc, claimId: claim.id, claimType: claim.type })));
  const canCreateProfile = state.session.role === "agent";
  const agentName = currentAgent()?.name || "your workspace";
  const agentAssignment = state.session.isAdmin && !state.session.isViewingAsAgent ? `<label>Assigned agent<select name="agentId" required>${state.agents.map((agent) => `<option value="${escapeHtml(agent.id)}" ${agent.id === state.session.profileId ? "selected" : ""}>${escapeHtml(agent.name)}</option>`).join("")}</select></label>` : `<span class="client-create-assignment">Assigned to ${escapeHtml(agentName)}</span>`;
  const createForm = canCreateProfile && state.clientCreateOpen ? `<form class="client-create-form"><div class="client-form-heading"><span class="eyebrow">NEW CUSTOMER</span><strong>Create a customer profile</strong><small>You can set up portal access from the profile after saving.</small></div><label>Customer name<input name="name" required maxlength="120" autocomplete="name" placeholder="Full name" /></label><label>Phone number<input name="phone" maxlength="40" type="tel" autocomplete="tel" placeholder="+254" /></label>${agentAssignment}<div class="client-create-actions"><button class="secondary-button" type="button" data-client-create-toggle>Cancel</button><button class="primary" type="submit">Save customer profile</button></div></form>` : "";
  const addProfileButton = canCreateProfile ? `<button class="primary client-add-button" type="button" data-client-create-toggle>${state.clientCreateOpen ? "Close form" : "+ New customer"}</button>` : "";
  const pageControls = `<div class="client-pagination"><span>Showing ${filtered.length ? (state.clientPage - 1) * state.clientPageSize + 1 : 0}–${Math.min(state.clientPage * state.clientPageSize, filtered.length)} of ${filtered.length}</span><div><button type="button" data-client-page="${state.clientPage - 1}" ${state.clientPage <= 1 ? "disabled" : ""}>Previous</button><span>Page ${state.clientPage} of ${pageCount}</span><button type="button" data-client-page="${state.clientPage + 1}" ${state.clientPage >= pageCount ? "disabled" : ""}>Next</button></div></div>`;
  const customerAccountPanel = selected && state.session.role === "agent" ? `<section class="client-profile-section customer-account-panel" id="customer-portal-access"><div class="portal-access-heading"><div><span class="eyebrow">CUSTOMER LOGIN</span><h3>Portal access</h3></div><span class="portal-access-status ${selected.accountEmail && selected.accountActive ? "is-active" : ""}"><i></i>${selected.accountEmail ? (selected.accountActive ? "Active" : "Disabled") : "Not set up"}</span></div>${selected.accountEmail ? `<div class="portal-account-ready"><span class="portal-access-check" aria-hidden="true">✓</span><div><strong>Customer can sign in</strong><p>${escapeHtml(selected.accountEmail)} opens this customer’s portal to view policies, submit claims, and follow claim updates${selected.accountActive ? "." : ". Their account is currently disabled."}</p></div></div>` : `<p class="customer-account-state">Create a login for ${escapeHtml(selected.name)}. They’ll get a separate customer workspace to view policies, submit claims, and track updates on this profile.</p>${selected.policies.length ? "" : '<div class="portal-policy-reminder">This profile has no active policy yet. Add the customer’s policy so they can select it when submitting a claim.<button type="button" data-open-policy-form>Add policy details</button></div>'}<form class="customer-account-form" data-customer-account="${escapeHtml(selected.id)}"><label>Customer email<input name="email" type="email" required maxlength="254" autocomplete="email" placeholder="customer@example.com" /></label><label>Temporary password<input name="password" type="password" required minlength="12" maxlength="256" pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{12,}" autocomplete="new-password" placeholder="12+ characters" /><small>At least 12 characters with uppercase, lowercase, and a number.</small></label><button class="primary" type="submit">Create customer login</button></form><small class="portal-access-footnote">Share the temporary password with the customer securely. Their first login opens their customer portal automatically.</small>`}</section>` : "";
  return `<section class="clients-workspace"><div class="clients-toolbar"><div><span class="eyebrow">CLIENT BOOK</span><h2>Customers</h2><p>Search, open profiles, and give customers secure portal access.</p></div><div class="client-toolbar-actions"><label class="client-search-wrap"><span class="sr-only">Search customers</span><input class="search" type="search" value="${escapeHtml(state.clientQuery)}" placeholder="Search by name or phone" /><small>${state.clients.length} customer profiles</small></label>${addProfileButton}</div></div>${createForm}<section class="crm-layout"><article class="panel client-list"><div class="client-list-heading"><div><strong>Customer directory</strong><small>Search results update as you type</small></div><span>${filtered.length} result${filtered.length === 1 ? "" : "s"}</span></div><div class="client-list-items">${pageClients.map((client) => `<button class="client-list-row ${selected?.id === client.id ? "active" : ""}" data-client="${escapeHtml(client.id)}"><span class="client-list-avatar">${escapeHtml(client.name.trim().charAt(0).toUpperCase() || "?")}</span><span class="client-list-copy"><strong>${escapeHtml(client.name)}</strong><small>${escapeHtml(client.phone || "No phone on file")}</small><em>${client.policies.length} policies · ${client.claims.length} claims</em></span><span class="client-list-arrow" aria-hidden="true">→</span></button>`).join("") || '<p class="empty">No customers match this search.</p>'}</div>${pageControls}</article>
    <article class="panel client-detail">${selected ? `<div class="client-detail-head"><div class="client-profile-heading"><span class="client-profile-avatar">${escapeHtml(selected.name.trim().charAt(0).toUpperCase() || "?")}</span><div><span class="eyebrow">CUSTOMER PROFILE</span><h2>${escapeHtml(selected.name)}</h2><p>${escapeHtml(selected.phone || "No phone number added")}</p></div></div><div class="client-detail-actions">${state.session.role === "agent" && !selected.accountEmail ? '<button class="portal-setup-jump" type="button" data-scroll-portal>Set up customer login <span aria-hidden="true">↓</span></button>' : ""}${state.session.role === "agent" && !selected.policies.length ? '<button class="portal-setup-jump" type="button" data-open-policy-form>Add policy details <span aria-hidden="true">↓</span></button>' : ""}${clientContactActions(selected)}</div></div>${customerAccountPanel}<section class="client-profile-section"><div class="client-section-title"><div><h3>Policies</h3><span>${selected.policies.length} active</span></div>${state.session.role === "agent" ? `<button class="subtle-action" type="button" data-policy-create-toggle>${state.clientPolicyCreateOpen ? "Cancel" : "+ Add policy"}</button>` : ""}</div>${state.session.role === "agent" && state.clientPolicyCreateOpen ? `<form class="client-policy-create-form" data-customer-policy="${escapeHtml(selected.id)}"><label>Policy type<input name="type" required maxlength="80" placeholder="Motor, medical, life…" /></label><label>Insurer<input name="insurer" required maxlength="100" placeholder="Insurance provider" /></label><label>Sum insured (KES)<input name="sumInsured" type="number" min="0" required /></label><label>Premium (KES)<input name="premium" type="number" min="0" required /></label><label>Inception date<input name="inception" type="date" required /></label><label>Renewal date<input name="nextRenewal" type="date" required /></label><button class="primary" type="submit">Save policy</button></form>` : ""}<div class="client-policy-grid">${policyCards || '<p class="empty">No active policies are on record. Add their policy to let them submit a claim from the portal.</p>'}</div></section><section class="client-profile-section"><div class="client-section-title"><h3>Claims & documents</h3><span>${clientClaims.length} claims · ${docs.length} files</span></div>${clientClaims.length ? `<div class="client-claim-list">${clientClaims.map((claim) => `<article class="client-claim-card"><div><strong>${escapeHtml(claim.type)}</strong><span>${escapeHtml(claim.id)} · ${fmtDate(claim.lossDate)}</span></div><b class="claim-status">${escapeHtml(claim.status)}</b></article>`).join("")}</div>` : '<p class="empty">No claims are linked to this client.</p>'}${docs.length ? `<div class="client-document-list">${docs.map((doc) => `<a class="document-link" href="${escapeHtml(doc.downloadUrl)}">${icon.claims}<span>${escapeHtml(doc.fileName)} <small>· ${escapeHtml(doc.claimType)} (${escapeHtml(doc.claimId)})</small></span><b>Open</b></a>`).join("")}</div>` : '<p class="client-doc-empty">No claim forms or supporting documents have been uploaded for this client yet.</p>'}</section><section class="client-profile-section"><div class="client-section-title"><h3>Dependents</h3></div><p>${(selected.dependents || []).map(escapeHtml).join(", ") || "None on record"}</p></section>` : `<div class="client-empty-state"><span aria-hidden="true">${icon.clients}</span><strong>Select a customer profile</strong><p>Search the directory or create a new customer to get started.</p></div>`}</article></section></section>`;
}

function quotesView() {
  const selected = (value) => (state.quoteType === value ? "selected" : "");
  return `<section class="panel"><form class="quote-form"><label>Product<select name="type"><option value="motor" ${selected("motor")}>Motor</option><option value="medical" ${selected("medical")}>Medical</option><option value="life" ${selected("life")}>Life</option></select></label><label>Sum insured<input name="sum" type="number" min="100000" step="50000" value="${state.quoteSum}" /></label><button class="primary" type="submit">Compare</button></form>${table(["Insurer", "Estimated premium", "Your commission", "Notes"], state.quoteResults.map((row) => [escapeHtml(row.insurer), fmtKES(row.premium), fmtKES(row.commission), row.badges.map((badge) => `<b class="badge">${escapeHtml(badge)}</b>`).join(" ")]))}</section>`;
}

function commissionsView() {
  return `<section class="panel">${table(["Client", "Insurer", "Premium", "Rate", "Expected", "Paid", "Status", ""], state.ledger.map((row) => [
    `<strong>${escapeHtml(row.clientName)}</strong><small>${escapeHtml(row.policyType)}</small>`,
    escapeHtml(row.insurer),
    fmtKES(row.premium),
    `${(row.rate * 100).toFixed(1)}%`,
    fmtKES(row.expected),
    fmtKES(row.paid),
    `<b class="${row.status === "Overdue" ? "danger" : row.status === "Paid" ? "ok" : "warn"}">${escapeHtml(row.status)}</b>`,
    row.status === "Paid" || !state.session.isAdmin ? "" : `<button data-paid="${escapeHtml(row.id)}">Mark paid</button>`,
  ]))}</section>`;
}

function notificationActions(item) {
  const claim = state.claims.find((record) => record.id === item.claimId);
  const client = state.clients.find((record) => record.id === (item.clientId || claim?.clientId));
  return client ? clientContactActions(client) : "";
}

function notificationsView(notifications) {
  const visibleNotifications = state.notificationsExpanded ? notifications : notifications.slice(0, 4);
  const rows = visibleNotifications.map((item) => { const reviewed=state.reviewedNotifications?.includes(item.id); const pending=state.reviewPending?.includes(item.id); return `<article class="notification-card ${item.urgency} ${reviewed ? "reviewed" : ""} ${pending ? "review-pending" : ""}"><div class="notification-card-copy"><div class="notification-card-label"><small>${escapeHtml(item.type.replaceAll("_", " "))}</small>${reviewed ? '<span class="reviewed-badge"><b aria-hidden="true">✓</b> Reviewed</span>' : ""}</div><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.detail)}</p><span>Parties: ${(item.relevantParties||[]).map(escapeHtml).join(", ")}</span>${notificationActions(item)}</div><button class="${reviewed ? "is-reviewed" : ""}" data-notification="${escapeHtml(item.id)}" ${reviewed || pending ? "disabled" : ""} ${reviewed ? "aria-label='Notification reviewed'" : ""}>${reviewed ? '<span aria-hidden="true">✓</span> Reviewed' : pending ? "Saving…" : "Mark reviewed"}</button></article>`; }).join("");
  const queueControl = notifications.length > 4 ? `<button class="notification-more-button" data-notifications-more>${state.notificationsExpanded ? "Show less" : `See more (${notifications.length - 4})`}</button>` : "";
  return `<section class="notification-grid"><article class="panel notification-summary"><div class="panel-title">Automatic Notification Rules</div><div class="rule-list"><span>Policy expiry alerts for overdue policies</span><span>Renewal reminders from today through 30 days</span><span>Referral follow-up prompts for active referred leads</span><span>Commission follow-up for overdue provider payments</span></div></article><article class="panel"><div class="panel-title">Notification Queue <span class="notification-queue-count">${notifications.length}</span></div><div class="notification-queue-list ${state.notificationsExpanded ? "expanded" : ""}">${rows || '<div class="empty">No notifications require action.</div>'}</div>${queueControl}</article></section>`;
}
function tasksView() {
  return `<section class="panel tasks-panel"><div class="panel-title"><span>Today’s tasks</span><span class="panel-count">${state.tasks.filter((task) => !task.done).length} open</span></div>${taskList(state.tasks)}</section>`;
}

function taskList(tasks) {
  return tasks.length ? tasks.map((task) => `<label class="task-row"><input type="checkbox" data-task="${escapeHtml(task.id)}" ${task.done ? "checked" : ""} /><span>${escapeHtml(task.label)}</span><b>${escapeHtml(task.time)}</b></label>`).join("") : '<div class="page-empty"><strong>You’re all caught up</strong><span>New tasks assigned to you will show here.</span></div>';
}

function reportsView(metrics) {
  const hasDatedLeads = state.leads.some((lead) => lead.createdAt);
  const from = state.reportFrom;
  const to = state.reportTo;
  const rangeValid = from && to && from <= to;
  const periodLeads = hasDatedLeads && rangeValid ? state.leads.filter((lead) => lead.createdAt && lead.createdAt.slice(0, 10) >= from && lead.createdAt.slice(0, 10) <= to) : state.leads;
  const reportTeam = state.agents.length ? state.agents.filter((agent) => state.session.role !== "agent" || agent.id === state.session.profileId).map((agent) => ({ ...agent, target: 600000 })) : seedEmployees.filter((item) => item.id === state.session.profileId);
  const employeeRows = buildEmployeeReports(reportTeam, periodLeads, state.ledger);
  const periodMetrics = { ...metrics, newLeads: periodLeads.filter((lead) => lead.stage === "New").length, followUps: periodLeads.filter((lead) => lead.stage === "Follow Up").length, quotesSent: periodLeads.filter((lead) => lead.stage === "Quotation").length, policiesSold: periodLeads.filter((lead) => lead.stage === "Won").length, totalLeads: periodLeads.length, pipelineValue: periodLeads.filter((lead) => lead.stage !== "Won").reduce((sum, lead) => sum + lead.value, 0) };
  return `<section class="reports-layout"><form class="panel report-date-filter"><div><strong>Report period</strong><span>Select the dates to include in lead and pipeline results.</span></div><label>From<input type="date" name="reportFrom" value="${escapeHtml(from)}" required /></label><label>To<input type="date" name="reportTo" value="${escapeHtml(to)}" required /></label><button class="primary" type="submit">Apply dates</button>${!rangeValid ? '<p class="report-date-error" role="alert">Choose a start date on or before the end date.</p>' : ""}</form><div class="stats-grid report-cards">${statCards(periodMetrics)}<button class="stat-card teal" data-nav="notifications"><small>Alerts</small><strong>${buildNotificationQueue({ clients: state.clients, leads: state.leads, ledger: state.ledger }).length}</strong><span>Automatic notifications</span></button></div><article class="panel report-panel"><div class="panel-title">Per Employee Performance</div>${table(["Employee", "Role", "Assigned Leads", "Won", "Pipeline", "Commission Due", "Target"], employeeRows.map((row) => [`<strong>${escapeHtml(row.name)}</strong>`, escapeHtml(row.role), row.assignedLeads, row.wonPolicies, fmtKES(row.pipelineValue), fmtKES(row.commissionDue), `<div class="progress"><span style="width:${row.targetProgress}%"></span></div><small>${row.targetProgress}%</small>`]))}</article><article class="panel report-panel"><div class="panel-title">Insurance Agent Tool Summary</div><div class="summary-grid"><div><strong>${state.clients.length}</strong><span>Clients managed</span></div><div><strong>${insurers.length}</strong><span>Insurance providers</span></div><div><strong>${metrics.policyCount}</strong><span>Policies tracked</span></div><div><strong>${fmtKES(metrics.premiumAtRisk)}</strong><span>Premium at risk</span></div></div></article></section>`;
}

function settingsView() {
  const row = (key, label) => `<label><input type="checkbox" data-setting="${key}" ${state.settings[key] ? "checked" : ""} /> ${label}</label>`;
  return `<section class="settings-page"><article class="panel settings-grid">${row("whatsappCapture", "WhatsApp lead capture")}${row("smsReminders", "SMS renewal reminders")}${row("commissionTracking", "Commission tracking")}${row("quoteSummaries", "Auto-send quote summaries")}</article>${accounts}<article class="panel provider-panel"><div class="panel-title">Insurance Providers Supported</div><a class="project-updates-download" href="/Project%20Updates.pdf" download="Project Updates.pdf">Download Project Updates</a><div class="provider-grid">${insurers.map((provider) => `<div><strong>${provider.name}</strong><span>Motor ${(provider.motor * 100).toFixed(1)}%</span><span>Medical ${(provider.medical * 100).toFixed(1)}%</span><span>Life ${(provider.life * 100).toFixed(1)}%</span></div>`).join("")}</div><div class="provider-connections">${(state.integrations||[]).map((item) => `<div><strong>${escapeHtml(item.name)}</strong><span>${escapeHtml(item.status)}</span></div>`).join("")}</div>${state.session.isAdmin?`<div class="panel-title">Claims integration delivery queue</div><div class="account-list">${(state.integrationOutbox||[]).map(item=>`<div><span><strong>${escapeHtml(item.provider)} &middot; ${escapeHtml(item.eventType)}</strong><small>${item.deliveredAt?"Delivered":`Attempts: ${item.attempts} &middot; ${escapeHtml(item.lastError||"Waiting")}`}</small></span>${!item.deliveredAt?`<button data-outbox-retry="${escapeHtml(item.id)}">Retry</button>`:""}</div>`).join("")||'<p class="empty">No provider deliveries queued.</p>'}</div>`:""}</article></section>`;
}

function table(headers, rows) {
  return `<div class="table-wrap"><table><thead><tr>${headers.map((head) => `<th>${head}</th>`).join("")}</tr></thead><tbody>${rows.length ? rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("") : `<tr><td class="table-empty" colspan="${headers.length}">No records to display.</td></tr>`}</tbody></table></div>`;
}

async function parseLeadUploadFile(file) {
  const extension = file.name.split(".").pop().toLowerCase();
  if (extension === "csv") return parseCsvRows(await file.text());
  const sheetApi = globalThis.XLSX;
  if (!sheetApi) throw new Error("Excel parser is still loading. Try again in a moment or upload CSV.");
  const workbook = sheetApi.read(await file.arrayBuffer(), { type: "array" });
  const firstSheet = workbook.Sheets[workbook.SheetNames[0]];
  return sheetApi.utils.sheet_to_json(firstSheet, { defval: "" });
}
function bindEvents() {
  document.querySelector(".report-date-filter")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    const from = String(values.get("reportFrom") || "");
    const to = String(values.get("reportTo") || "");
    if (!from || !to || from > to) { state.reportFrom = from; state.reportTo = to; render(); return; }
    state.reportFrom = from; state.reportTo = to; render();
  });
  if (loginCarouselTimer) clearInterval(loginCarouselTimer);
  const carousel = document.querySelector(".login-carousel");
  document.querySelector("[data-focus-login]")?.addEventListener("click", () => document.querySelector('.login-form [name="email"]')?.focus());
  document.querySelector(".login-password-toggle")?.addEventListener("click", (event) => {
    const button = event.currentTarget;
    const password = button.closest(".login-input-wrap")?.querySelector("input");
    if (!password) return;
    const visible = password.type === "password";
    password.type = visible ? "text" : "password";
    button.setAttribute("aria-pressed", String(visible));
    button.setAttribute("aria-label", visible ? "Hide password" : "Show password");
  });
  if (carousel) {
    carousel.querySelectorAll("img[data-fallback]").forEach(image => image.addEventListener("error", () => {
      if (image.dataset.fallbackApplied) return;
      image.dataset.fallbackApplied = "true";
      image.src = image.dataset.fallback;
    }));
    let activeSlide = 0;
    const showSlide = (index) => {
      activeSlide = (index + loginSlides.length) % loginSlides.length;
      carousel.querySelectorAll("[data-carousel-slide]").forEach((slide, position) => slide.classList.toggle("is-active", position === activeSlide));
      document.querySelectorAll("[data-slide-indicator]").forEach((indicator, position) => indicator.classList.toggle("is-active", position === activeSlide));
    };
    showSlide(0);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) loginCarouselTimer = setInterval(() => showSlide(activeSlide + 1), 6000);
  }
  document.querySelectorAll("[data-demo-email]").forEach((button) => button.addEventListener("click", () => {
    const email = document.querySelector('.login-form [name="email"]'); const password = document.querySelector('.login-form [name="password"]');
    if (email && password) { email.value = button.dataset.demoEmail; password.value = button.dataset.demoPassword; password.focus(); }
  }));
  document.querySelector(".login-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const generation = ++authGeneration;
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const button = event.currentTarget.querySelector("button[type=submit]"); button.disabled = true;
    let signedIn = false;
    try {
      const user = await signIn(data.email, data.password);
      if (generation !== authGeneration) return;
      state.assistantHistory=[]; state.assistantBusy=false;
      state.session = { ...user, role: user.role === "customer" ? "user" : "agent", authenticated: true };
      signedIn = true;
      state.loginOpen = false;
      startSessionTracking();
      state.active = "dashboard";
      state.notice = "";
      render();
      void restoreAgentNotificationSetup();
      try {
        await refreshWorkspace();
        const claimId = new URL(globalThis.location.href).searchParams.get("claim");
        if (claimId && state.claims.some((claim) => claim.id === claimId)) { state.selectedClaimId = claimId; state.active = "claims"; }
        state.notice = "";
        connectLiveEvents();
      } catch {
        state.notice = "";
      }
      render();
    } catch (error) {
      state.notice = signedIn ? "Signed in, but workspace data could not refresh. Your session remains active; try again when the connection is restored." : error.message;
      render();
    }
  });
  document.querySelectorAll("[data-logout]").forEach((el) => el.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    if (button.disabled) return;
    const originalLabel = button.innerHTML;
    button.disabled = true;
    button.innerHTML = `${icon.logout}<span aria-hidden="true">Signing out…</span>`;
    try {
      await signOut();
      finishLocalLogout("Signed out.");
      document.querySelector('.login-form [name="email"]')?.focus();
    } catch (error) {
      // Treat an already expired/revoked session as signed out; otherwise preserve
      // the authenticated view and explain that server-side logout did not finish.
      try {
        const session = await restoreSession();
        if (!session) {
          finishLocalLogout("Signed out.");
          document.querySelector('.login-form [name="email"]')?.focus();
          return;
        }
        setCsrfToken(session.csrfToken);
      } catch {}
      state.notice = `Could not sign out: ${error.message}`;
      render();
    } finally {
      if (button.isConnected && isLoggedIn()) {
        button.disabled = false;
        button.innerHTML = originalLabel;
      }
    }
  }));
  document.querySelector("[data-enable-notifications]")?.addEventListener("click", enableAgentNotifications);
  document.querySelectorAll("[data-assistant-toggle]").forEach((el) => el.addEventListener("click", () => { state.assistantOpen = !state.assistantOpen; render(); }));
  document.querySelectorAll("[data-assistant-open-tab]").forEach((el) => el.addEventListener("click", () => { state.assistantOpen = true; state.assistantTab = el.dataset.assistantOpenTab; render(); }));
  document.querySelectorAll("[data-assistant-tab]").forEach((el) => el.addEventListener("click", () => { state.assistantTab = el.dataset.assistantTab; render(); }));
  document.querySelector("[data-assistant-home]")?.addEventListener("click", () => { state.assistantTab = "choices"; render(); });
  document.querySelectorAll("[data-chat-user-picker]").forEach((el) => el.addEventListener("change", async () => { const customer=state.userProfiles.find((item)=>customerPickerLabel(item)===el.value);if(!customer){state.notice="Choose a customer from the suggestions.";render();return;}state.selectedChatUserId=customer.id;try{state.chatMessages=(await apiRequest(`/api/chat/messages?customerId=${encodeURIComponent(customer.id)}`)).messages;render();}catch(error){state.notice=error.message;render();} }));
  document.querySelectorAll("[data-chat-agent], [data-assigned-agent]").forEach((el) => el.addEventListener("change", async () => { try { await apiRequest("/api/me/agent",{method:"PATCH",body:{agentId:el.value}}); await refreshWorkspace(); state.notice=`Your agent is now ${state.agents.find((item)=>item.id===el.value)?.name||"updated"}.`; } catch(error) { state.notice=error.message; } render(); }));
  document.querySelector(".assistant-ai-form")?.addEventListener("submit", async (event) => { event.preventDefault(); const input=new FormData(event.currentTarget).get("message"); const message=String(input||"").trim(); if(!message)return; state.assistantHistory.push({role:"user",content:message}); state.assistantBusy=true; render(); try { const result=await apiRequest("/api/assistant",{method:"POST",body:{message,history:state.assistantHistory.slice(-13,-1)}}); state.assistantHistory.push({role:"assistant",content:result.reply}); } catch(error) { state.assistantHistory.push({role:"assistant",content:error.message}); } finally { state.assistantBusy=false; render(); } });
  document.querySelector(".assistant-chat-form")?.addEventListener("submit", (event) => {
    event.preventDefault(); const data = Object.fromEntries(new FormData(event.currentTarget));
    const user = state.session.role === "user" ? currentUser() : state.clients.find((item) => item.id === state.selectedChatUserId);
    if (user) saveBackendAction("/api/chat/messages",{customerId:user.id,message:data.message},"Message sent.");
  });
  document.querySelector(".user-claim-form")?.addEventListener("submit", async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    const files = [...(form.querySelector('[name="claimFiles"]')?.files || [])];
    const button = form.querySelector("[type=submit]");
    if (button) { button.disabled = true; button.textContent = "Submitting claim…"; }
    try {
      const result = await apiRequest("/api/claims", { method: "POST", body: { policyId: data.policyId, agentId: data.agentId, type: data.type, lossDate: data.lossDate, location: data.location, description: data.description, contactName: data.contactName, contactPhone: data.contactPhone, contactEmail: data.contactEmail } });
      let uploaded = 0;
      let uploadError = "";
      for (const file of files) {
        try { await uploadClaimDocument(result.claim.id, file); uploaded += 1; }
        catch (error) { uploadError = error.message; break; }
      }
      try { await refreshWorkspace(); } catch {}
      const taggedAgent = state.agents.find((item) => item.id === data.agentId)?.name || "your agent";
      state.notice = uploadError
        ? `Claim submitted and ${taggedAgent} notified. ${uploaded} file${uploaded === 1 ? "" : "s"} uploaded; ${uploadError}`
        : `Claim submitted and ${taggedAgent} notified${files.length ? `. ${uploaded} document${uploaded === 1 ? "" : "s"} uploaded` : ""}.`;
    } catch (error) {
      state.notice = error.message;
    }
    render();
  });
  document.querySelectorAll("[data-open-claim]").forEach((el) => el.addEventListener("click", () => {
    const update = state.claimUpdates.find((item) => item.claimId === el.dataset.openClaim); if (update) update.read = true;
    state.selectedClaimId = el.dataset.openClaim; state.active = "claims"; state.assistantOpen = false; render();
  }));
  document.querySelectorAll("[data-select-agent]").forEach((el) => el.addEventListener("click", async () => { try { const user=await switchAgent(el.dataset.selectAgent); state.session={...user,role:"agent",authenticated:true}; await refreshWorkspace(); state.active="dashboard"; state.notice=`Active profile: ${currentAgent().name}.`; globalThis.history?.replaceState({view:"dashboard"},"",routeUrl("dashboard")); render(); } catch(error) { state.notice=error.message; render(); } }));
  document.querySelector("[data-return-admin]")?.addEventListener("click",async()=>{try{const result=await apiRequest("/api/auth/return-admin",{method:"POST",body:{}});setCsrfToken(result.user.csrfToken);state.session={...result.user,role:"agent",authenticated:true};await refreshWorkspace();state.active="dashboard";state.notice="Administrator workspace restored.";render();}catch(error){state.notice=error.message;render();}});
  document.querySelectorAll("[data-install-app]").forEach((el) => el.addEventListener("click", async () => {
    if (globalThis.deferredInstallPrompt) {
      globalThis.deferredInstallPrompt.prompt(); await globalThis.deferredInstallPrompt.userChoice; globalThis.deferredInstallPrompt = null;
      state.notice = "App installation prompt closed.";
    } else {
      state.notice = "To install, open your browser menu and choose Install app or Add to Home Screen.";
    }
    render();
  }));
  document.querySelectorAll("[data-nav]").forEach((el) => el.addEventListener("click", () => { navigateTo(el.dataset.nav); }));
  document.querySelectorAll("[data-claim]").forEach((el) => el.addEventListener("click", () => { state.selectedClaimId = el.dataset.claim; render(); }));
  document.querySelectorAll("[data-claim-filter]").forEach((el) => el.addEventListener("click", () => { state.claimFilter = el.dataset.claimFilter; render(); }));
  document.querySelector(".claim-search")?.addEventListener("input", (event) => { const pos = event.target.selectionStart; state.claimQuery = event.target.value; render(); const input = document.querySelector(".claim-search"); input?.focus(); input?.setSelectionRange(pos, pos); });
  document.querySelectorAll("[data-claim-upload]").forEach((el)=>el.addEventListener("change",async()=>{const files=[...(el.files||[])];if(!files.length)return;try{for(const file of files)await uploadClaimDocument(el.dataset.claimUpload,file);await refreshWorkspace();state.notice=`${files.length} claim document${files.length===1?"":"s"} uploaded.`;}catch(error){state.notice=error.message;}render();}));
  document.querySelector('[name="claimFiles"]')?.addEventListener("change", (event) => {
    const files = [...(event.currentTarget.files || [])];
    const target = document.querySelector("[data-claim-file-names]");
    if (target) target.textContent = files.length ? files.map((file) => `${file.name} (${Math.ceil(file.size / 1024)} KB)`).join(" · ") : "No files selected";
  });
  document.querySelectorAll("[data-claim-doc]").forEach((el) => el.addEventListener("change", () => {
    const [claimId,...parts]=el.dataset.claimDoc.split("|");
    saveBackendAction(`/api/claims/${encodeURIComponent(claimId)}/evidence`,{name:parts.join("|"),received:el.checked},"Evidence checklist updated.","PATCH");
  }));  document.querySelector(".fnol-form")?.addEventListener("submit", (event) => {
    event.preventDefault();const data=Object.fromEntries(new FormData(event.currentTarget));const selectedPolicy=state.clients.flatMap((person)=>person.policies.map((policy)=>({...policy,clientId:person.id,clientName:person.name}))).find((policy)=>policyPickerLabel(policy)===data.policyLabel);if(!selectedPolicy){state.notice="Choose a customer policy from the suggestions.";render();return;}
    saveBackendAction("/api/claims",{customerId:selectedPolicy.clientId,policyId:selectedPolicy.id,type:data.type,lossDate:data.lossDate,location:data.location,description:data.description},"Claim registered in the triage queue.");
  });  document.querySelector(".claim-update-form")?.addEventListener("submit", (event) => {
    event.preventDefault();const form=event.currentTarget,data=Object.fromEntries(new FormData(form));
    saveBackendAction(`/api/claims/${encodeURIComponent(form.dataset.updateClaim)}`,{status:data.status,priority:data.priority,adjuster:data.adjuster,vendor:data.vendor,reserve:Number(data.reserve),payment:Number(data.payment)||0,note:data.note},"Claim file updated.","PATCH");
  });  document.querySelectorAll("[data-history]").forEach((el) => el.addEventListener("click", () => { stepRoute(el.dataset.history === "next" ? 1 : -1); }));
  document.querySelector("[data-profile-toggle]")?.addEventListener("click", () => { state.profileOpen = !state.profileOpen; render(); });
  document.querySelectorAll("[data-move]").forEach((el) => el.addEventListener("click", () => saveBackendAction(`/api/leads/${encodeURIComponent(el.dataset.move)}`,{direction:Number(el.dataset.dir)},"Lead moved.","PATCH")));
  document.querySelectorAll("[data-renewal-filter]").forEach((el) => el.addEventListener("click", () => { state.renewalFilter = el.dataset.renewalFilter; render(); }));
  document.querySelectorAll("[data-reminder]").forEach((el) => el.addEventListener("click", async () => { const [policyId, channel]=el.dataset.reminder.split(":"); try { const result=await apiRequest("/api/reminders",{method:"POST",body:{policyId,channel}}); state.notice=`${channel.toUpperCase()} delivery ${result.delivery.status} via ${result.delivery.provider}.`; } catch(error) { state.notice=error.message; } render(); }));
  document.querySelectorAll("[data-renewal-client]").forEach((el) => el.addEventListener("click", () => {
    state.selectedClientId = el.dataset.renewalClient;
    state.selectedPolicyId = el.dataset.renewalPolicy;
    state.clientQuery = "";
    state.clientPage = Math.max(1, Math.ceil((state.clients.findIndex((client) => client.id === state.selectedClientId) + 1) / state.clientPageSize));
    state.notice = "Renewing policy opened. Contact the customer using the actions at the top of their profile.";
    navigateTo("clients");
    requestAnimationFrame(() => document.querySelector("#selected-renewal-policy")?.scrollIntoView({ behavior: "smooth", block: "center" }));
  }));
  document.querySelectorAll("[data-paid]").forEach((el) => el.addEventListener("click", () => saveBackendAction(`/api/commissions/${encodeURIComponent(el.dataset.paid)}/pay`,{},"Commission marked paid.")));
  document.querySelectorAll("[data-task]").forEach((el) => el.addEventListener("change", () => saveBackendAction(`/api/tasks/${encodeURIComponent(el.dataset.task)}`,{done:el.checked},el.checked?"Task completed.":"Task reopened.","PATCH")));
  document.querySelectorAll("[data-client]").forEach((el) => el.addEventListener("click", () => { state.selectedClientId = el.dataset.client; state.notice = "Client profile opened."; render(); }));
  document.querySelectorAll("[data-client-page]").forEach((el) => el.addEventListener("click", () => { state.clientPage = Number(el.dataset.clientPage); const filtered=state.clients.filter((client)=>`${client.name} ${client.phone}`.toLowerCase().includes(state.clientQuery.toLowerCase()));state.selectedClientId=filtered.slice((state.clientPage-1)*state.clientPageSize,state.clientPage*state.clientPageSize)[0]?.id||"";render(); }));
  document.querySelectorAll("[data-client-create-toggle]").forEach((button) => button.addEventListener("click", () => { state.clientCreateOpen = !state.clientCreateOpen; render(); }));
  document.querySelector("[data-scroll-portal]")?.addEventListener("click", () => document.querySelector("#customer-portal-access")?.scrollIntoView({ behavior: "smooth", block: "center" }));
  document.querySelectorAll("[data-open-policy-form]").forEach((button) => button.addEventListener("click", () => { state.clientPolicyCreateOpen = true; render(); document.querySelector(".client-policy-create-form")?.scrollIntoView({ behavior: "smooth", block: "center" }); }));
  document.querySelector("[data-policy-create-toggle]")?.addEventListener("click", () => { state.clientPolicyCreateOpen = !state.clientPolicyCreateOpen; render(); });
  document.querySelector(".client-create-form")?.addEventListener("submit", async (event) => {
    event.preventDefault(); const data = Object.fromEntries(new FormData(event.currentTarget)); const button = event.currentTarget.querySelector("button[type=submit]"); button.disabled = true;
    try { const result = await apiRequest("/api/clients", { method: "POST", body: { name: data.name, phone: data.phone, agentId: data.agentId } }); state.selectedClientId = result.client.id; state.clientQuery = ""; state.clientPage = 1; state.clientCreateOpen = false; await refreshWorkspace(); state.notice = "Customer profile created. Set up their portal login below."; }
    catch (error) { state.notice = error.message; }
    render();
  });
  document.querySelector(".search")?.addEventListener("input", (event) => { const input = event.currentTarget; const position = input.selectionStart; state.clientQuery = input.value; state.clientPage = 1; state.selectedClientId = state.clients.find((client)=>`${client.name} ${client.phone}`.toLowerCase().includes(state.clientQuery.toLowerCase()))?.id||""; render(); const next = document.querySelector(".search"); next?.focus(); next?.setSelectionRange(position, position); });
  document.querySelectorAll("[data-setting]").forEach((el) => el.addEventListener("change", () => saveBackendAction("/api/settings",{[el.dataset.setting]:el.checked},"Settings updated.","PATCH")));
  document.querySelectorAll("[data-notification]").forEach((el) => el.addEventListener("click", async () => {
    const sourceId = el.dataset.notification;
    if (state.reviewedNotifications?.includes(sourceId) || state.reviewPending?.includes(sourceId)) return;
    state.reviewPending = [...new Set([...(state.reviewPending || []), sourceId])];
    render();
    try {
      const result = await apiRequest("/api/notifications/review", { method: "POST", body: { sourceId } });
      if (!result?.reviewed) throw new Error("The review could not be saved. Please retry.");
      state.reviewedNotifications = [...new Set([...(state.reviewedNotifications || []), sourceId])];
      state.notice = "Notification marked reviewed and saved.";
    } catch (error) {
      state.notice = `Review was not saved: ${error.message}`;
    } finally {
      state.reviewPending = (state.reviewPending || []).filter((id) => id !== sourceId);
      render();
    }
  }));
  document.querySelector("[data-notifications-more]")?.addEventListener("click", () => { state.notificationsExpanded = !state.notificationsExpanded; render(); });
  document.querySelectorAll("[data-contact]").forEach((el) => el.addEventListener("click", () => { const [channel] = el.dataset.contact.split(":"); state.notice = `${channel === "sms" ? "SMS" : "WhatsApp"} composer opened.`; }));
  document.querySelector(".lead-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    saveBackendAction("/api/leads",data,"Lead added to the pipeline.");
  });
  document.querySelector(".lead-upload")?.addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseLeadUploadFile(file);
      const result = await apiRequest("/api/leads/import",{method:"POST",body:{rows}});
      state.leads = result.leads;
      state.uploadSummary = `${file.name}: ${result.added} imported, ${result.skipped} skipped.`;
      state.notice = result.added ? "Uploaded leads added to the pipeline." : "No new leads found in upload.";
    } catch (error) {
      state.uploadSummary = error.message;
      state.notice = "Lead upload could not be processed.";
    }
    render();
  });
  document.querySelector("[data-account-role]")?.addEventListener("change",(event)=>{const role=event.target.value,form=event.target.closest(".account-form"),select=form.querySelector("[data-account-profile]"),search=form.querySelector(".account-profile-search");search.hidden=role!=="customer";search.value="";for(const option of select.options)option.hidden=option.dataset.profileRole!==role;select.value=[...select.options].find(option=>!option.hidden)?.value||"";});
  document.querySelectorAll(".account-profile-search").forEach((input)=>input.addEventListener("input",()=>{const select=input.closest(".account-form").querySelector("[data-account-profile]"),query=input.value.trim().toLowerCase();for(const option of select.options)if(option.dataset.profileRole==="customer")option.hidden=!option.textContent.toLowerCase().includes(query);select.value=[...select.options].find((option)=>!option.hidden)?.value||"";}));
  document.querySelectorAll(".customer-select-search").forEach((input)=>input.addEventListener("input",()=>{const select=input.closest(".policy-form").querySelector("select[name=customerId]"),query=input.value.trim().toLowerCase();for(const option of select.options)option.hidden=!option.textContent.toLowerCase().includes(query);select.value=[...select.options].find((option)=>!option.hidden)?.value||"";}));
  document.querySelector(".agent-form")?.addEventListener("submit",async(event)=>{event.preventDefault();const data=Object.fromEntries(new FormData(event.currentTarget));try{await apiRequest("/api/agents",{method:"POST",body:data});await refreshWorkspace();state.notice="Agent profile added.";}catch(error){state.notice=error.message;}render();});
  document.querySelector(".client-form")?.addEventListener("submit",async(event)=>{event.preventDefault();const data=Object.fromEntries(new FormData(event.currentTarget));try{const policy=data.policyType||data.insurer?{type:data.policyType,insurer:data.insurer,sumInsured:Number(data.sumInsured)||0,premium:Number(data.premium)||0,inception:data.inception,nextRenewal:data.nextRenewal}:null;await apiRequest("/api/clients",{method:"POST",body:{name:data.name,phone:data.phone,agentId:data.agentId,policy}});await refreshWorkspace();state.notice="Customer profile added.";}catch(error){state.notice=error.message;}render();});
  document.querySelector(".customer-account-form")?.addEventListener("submit",async(event)=>{event.preventDefault();const form=event.currentTarget,data=Object.fromEntries(new FormData(form));const button=form.querySelector("button[type=submit]");button.disabled=true;try{await apiRequest(`/api/clients/${encodeURIComponent(form.dataset.customerAccount)}/account`,{method:"POST",body:data});await refreshWorkspace();state.notice=`Customer portal login created for ${data.email}. Share the temporary password securely.`;}catch(error){state.notice=error.message;}render();});
  document.querySelector(".client-policy-create-form")?.addEventListener("submit", async (event) => { event.preventDefault(); const form = event.currentTarget, data = Object.fromEntries(new FormData(form)), { customerId, ...policy } = data, button = form.querySelector("button[type=submit]"); button.disabled = true; try { await apiRequest(`/api/clients/${encodeURIComponent(customerId)}/policies`, { method: "POST", body: { ...policy, sumInsured: Number(policy.sumInsured) || 0, premium: Number(policy.premium) || 0 } }); state.clientPolicyCreateOpen = false; await refreshWorkspace(); state.notice = "Policy added. The customer can now submit claims from their portal."; } catch (error) { state.notice = error.message; } render(); });
  document.querySelector(".policy-form")?.addEventListener("submit",async(event)=>{event.preventDefault();const data=Object.fromEntries(new FormData(event.currentTarget));try{const {customerId,...policy}=data;await apiRequest(`/api/clients/${encodeURIComponent(customerId)}/policies`,{method:"POST",body:{...policy,sumInsured:Number(policy.sumInsured)||0,premium:Number(policy.premium)||0}});await refreshWorkspace();state.notice="Policy added to the customer profile.";}catch(error){state.notice=error.message;}render();});
  document.querySelector(".account-form")?.addEventListener("submit", async (event) => { event.preventDefault(); const data=Object.fromEntries(new FormData(event.currentTarget)); try { await apiRequest("/api/admin/users",{method:"POST",body:data}); await refreshWorkspace(); state.notice="Workspace account created."; } catch(error) { state.notice=error.message; } render(); });
  document.querySelectorAll("[data-outbox-retry]").forEach((el)=>el.addEventListener("click",async()=>{try{await apiRequest(`/api/integrations/outbox/${encodeURIComponent(el.dataset.outboxRetry)}/retry`,{method:"POST",body:{}});await refreshWorkspace();state.notice="Integration delivery queued for retry.";}catch(error){state.notice=error.message;}render();}));
  document.querySelectorAll("[data-user-active]").forEach((el)=>el.addEventListener("click",async()=>{try{await apiRequest(`/api/admin/users/${encodeURIComponent(el.dataset.userActive)}`,{method:"PATCH",body:{active:el.dataset.active!=="true"}});await refreshWorkspace();state.notice="Account access updated.";}catch(error){state.notice=error.message;}render();}));
  document.querySelectorAll(".user-reset-form").forEach((form)=>form.addEventListener("submit",async(event)=>{event.preventDefault();const password=new FormData(form).get("password");try{await apiRequest(`/api/admin/users/${encodeURIComponent(form.dataset.userReset)}/reset-password`,{method:"POST",body:{password}});state.notice="Password reset. Share the temporary password through a secure channel.";}catch(error){state.notice=error.message;}render();}));
  document.querySelector(".profile-editor")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    apiRequest("/api/profile",{method:"PATCH",body:{name:data.name.trim()||currentAgent().name,role:data.role}})
      .then(refreshWorkspace).then(()=>{state.profileOpen=false;state.notice="Profile updated.";render();})
      .catch(error=>{state.notice=error.message;render();});
  });
  document.querySelector(".security-editor")?.addEventListener("submit",async(event)=>{event.preventDefault();const data=Object.fromEntries(new FormData(event.currentTarget));try{const result=await apiRequest("/api/auth/password",{method:"POST",body:data});setCsrfToken(result.user.csrfToken);state.notice="Account password changed.";}catch(error){state.notice=error.message;}render();});
  document.querySelector(".quote-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    state.quoteType = data.type;
    state.quoteSum = Number(data.sum);
    apiRequest("/api/quotes/compare",{method:"POST",body:{type:state.quoteType,sumInsured:state.quoteSum}})
      .then(result=>{state.quoteResults=result.quotes;state.notice="Quote comparison refreshed.";render();})
      .catch(error=>{state.notice=error.message;render();});
  });
}

render();
void initializeBackend();
