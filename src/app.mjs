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
  selectedClientId: seedClients[0].id,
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
  notice: "All systems ready.",
  uploadSummary: "CSV, XLS, and XLSX lead uploads are ready.",
  session: { role: "agent", profileId: "a1" },
  loginOpen: false,
  installAvailable: false,
  assistantOpen: false,
  assistantTab: "notifications",
  agents: [
    { id: "a1", name: "Peter Agent", role: "Admin", specialty: "Motor & SME", phone: "+254 700 000 101", email: "peter@bizyako.example", available: true },
    { id: "a2", name: "Mary Wambui", role: "Claims handler", specialty: "Medical & life claims", phone: "+254 700 000 102", email: "mary@bizyako.example", available: true },
    { id: "a3", name: "Brian Otieno", role: "Insurance agent", specialty: "Motor claims & renewals", phone: "+254 700 000 103", email: "brian@bizyako.example", available: false },
  ],
  userProfiles: seedClients.map((client, index) => ({ id: client.id, name: client.name, phone: client.phone, agentId: ["a1", "a2", "a3"][index % 3] })),
  selectedChatUserId: seedClients[0].id,
  chatMessages: [],
  claimUpdates: [],
};

const WORKSPACE_STORAGE_KEY = "bizyako-workspace-v1";
const persistentStateKeys = [
  "clients", "leads", "ledger", "reminders", "sentNotifications", "renewalFilter",
  "quoteType", "quoteSum", "clientQuery", "selectedClientId", "claims", "selectedClaimId",
  "claimQuery", "claimFilter", "agentProfile", "tasks", "settings", "uploadSummary",
  "session", "agents", "userProfiles", "selectedChatUserId", "chatMessages", "claimUpdates",
];

function restoreWorkspace() {
  try {
    const saved = JSON.parse(globalThis.localStorage?.getItem(WORKSPACE_STORAGE_KEY) || "null");
    if (!saved || typeof saved !== "object") return;
    for (const key of persistentStateKeys) {
      if (Object.hasOwn(saved, key) && saved[key] !== undefined) state[key] = saved[key];
    }
    state.quoteResults = compareQuotes(state.quoteType, state.quoteSum);
  } catch {
    // Storage can be disabled or contain an older, invalid snapshot; use the seed data.
  }
}

function persistWorkspace() {
  try {
    const snapshot = Object.fromEntries(persistentStateKeys.map((key) => [key, state[key]]));
    globalThis.localStorage?.setItem(WORKSPACE_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    state.notice = "Changes are active for this session, but browser storage is unavailable.";
  }
}

restoreWorkspace();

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
  globalThis.navigator.serviceWorker.register("./sw.js").catch(() => {});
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
function visibleNavigation() {
  return state.session.role === "user"
    ? navItems.filter(([id]) => ["dashboard", "portal"].includes(id))
    : navItems.filter(([id]) => id !== "portal");
}

function loginModal() {
  return `<div class="modal-backdrop"><form class="login-modal"><button class="modal-close" type="button" data-login-close aria-label="Close">×</button><div class="login-mark">${icon.home}</div><p class="eyebrow">BIZYAKO WORKSPACE</p><h2>Sign in to continue</h2><p>Choose a demo profile to open the agent or customer view.</p><label>Sign in as<select name="role" data-login-role><option value="agent">Insurance agent</option><option value="user">Customer</option></select></label><label data-agent-choice>Agent profile<select name="agentId">${state.agents.map((agent) => `<option value="${agent.id}">${agent.name} · ${agent.role}</option>`).join("")}</select></label><label data-user-choice hidden>Customer profile<select name="userId">${state.userProfiles.map((user) => `<option value="${user.id}">${user.name} · Customer</option>`).join("")}</select></label><button class="primary login-submit" type="submit">Sign in</button><small>Demo sign-in only. Secure accounts need a connected authentication service.</small></form></div>`;
}

function floatingAssistant(notifications) {
  if (!state.assistantOpen) return `<button class="assistant-launcher" data-assistant-toggle aria-label="Open assistant">${icon.assistant}<span>Help</span></button>`;
  const count = state.session.role === "agent"
    ? notifications.length + state.claimUpdates.filter((update) => !update.read).length
    : state.claimUpdates.filter((update) => update.userId === currentUser().id).length;
  return `<aside class="assistant-panel"><header><div><span class="assistant-status"></span><strong>BizYako Assistant</strong><small>${state.session.role === "agent" ? "Agent workspace" : "Customer support"}</small></div><button data-assistant-toggle aria-label="Close assistant">×</button></header><div class="assistant-tabs"><button class="${state.assistantTab === "notifications" ? "selected" : ""}" data-assistant-tab="notifications">Notifications${count ? `<b>${count}</b>` : ""}</button><button class="${state.assistantTab === "chat" ? "selected" : ""}" data-assistant-tab="chat">Chat</button></div>${state.assistantTab === "chat" ? assistantChatView() : assistantNotificationsView(notifications)}</aside>`;
}
const icon = {
  assistant: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11.2a7.2 7.2 0 0 1-7.2 7.2H7l-4 2v-6.2a7.2 7.2 0 1 1 14.4-3"/><path d="M7.5 11.5h4M7.5 14.5h2.8"/><path d="m17.2 3.4.8 2.1 2.1.8-2.1.8-.8 2.1-.8-2.1-2.1-.8 2.1-.8z"/></svg>',
  chat: '<svg viewBox="0 0 24 24"><path d="M20 11.5a7.5 7.5 0 0 1-7.5 7.5H7l-4 2v-6.5A7.5 7.5 0 1 1 20 11.5Z"/><path d="M8 10h8M8 13h5"/></svg>',
  mobile: '<svg viewBox="0 0 24 24"><rect x="6" y="2" width="12" height="20" rx="2"/><path d="M11 18h2"/></svg>',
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
  if (state.session.role === "user" && !["dashboard", "portal"].includes(state.active)) state.active = "dashboard";
  if (state.session.role === "agent" && state.active === "portal") state.active = "dashboard";
  persistWorkspace();
  const metrics = buildDashboardMetrics(state.clients, state.leads, state.ledger);
  const notifications = buildNotificationQueue({ clients: state.clients, leads: state.leads, ledger: state.ledger });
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
        ${state.profileOpen && state.session.role === "agent" ? profileEditor() : ""}
      </aside>
      <main class="main">
        <header class="topbar">
          <div><h1>${state.active === "dashboard" ? `Welcome back, ${escapeHtml(profile.name.split(" ")[0])}` : titleFor(state.active)}</h1><p>${subtitleFor(state.active)}</p></div>
          <div class="top-actions"><button class="install-app-button" data-install-app>${icon.mobile}<span>Get the app</span></button><button class="login-button" ${isLoggedIn() ? 'data-logout' : 'data-login-open'}>${isLoggedIn() ? "Log out" : "Log in"}</button>${state.session.role === "agent" && state.active !== "dashboard" ? `<div class="route-controls" aria-label="Page navigation"><button class="arrow-btn back-btn" data-history="back" aria-label="Go to previous section"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg><span>Back</span></button><button class="arrow-btn next-btn" data-history="next" aria-label="Go to next section"><span>Next</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button></div>` : ""}<button class="date-btn" data-nav="reports" aria-label="Reporting period, 6 September to 6 October 2026"><span class="header-action-icon">${icon.calendar}</span><strong>6 Sep – 6 Oct 2026</strong><svg class="action-chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="m8 10 4 4 4-4"/></svg></button><button class="bell" data-assistant-open-tab="notifications" aria-label="Open notifications"><span class="header-action-icon">${icon.bell}</span><span class="notification-count">${state.session.role === "agent" ? notifications.length + state.claimUpdates.filter((update) => !update.read).length : state.claimUpdates.filter((update) => update.userId === currentUser().id).length}</span></button></div>
        </header>
        <div class="notice" role="status">${state.notice}</div>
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
        ${renewalCards(buildRenewalRows(state.clients).filter((row) => row.daysLeft >= 0).slice(0, 3))}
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
  return `<section class="portal-welcome"><div><span class="eyebrow">YOUR INSURANCE SPACE</span><h2>Welcome, ${person.name.split(" ")[0]}</h2><p>View your cover, report a claim, or contact your assigned agent.</p></div><button class="primary" data-nav="portal">Open my insurance</button></section><section class="stats-grid portal-stats"><article class="stat-card"><small>Active policies</small><strong>${person.policies.length}</strong><span>Cover in your account</span></article><article class="stat-card"><small>Claims in progress</small><strong>${claims.filter((claim) => claim.status !== "Closed").length}</strong><span>Track claim updates</span></article><article class="stat-card"><small>Your agent</small><strong class="agent-stat-name">${agent.name}</strong><span>${agent.specialty}</span></article></section><section class="dashboard-grid"><article class="panel"><div class="panel-title">My policies</div>${table(["Cover", "Provider", "Renewal"], person.policies.map((policy) => [policy.type, policy.insurer, fmtDate(policy.nextRenewal)]))}</article><article class="panel"><div class="panel-title">Assigned agent</div><div class="agent-summary"><div class="avatar">${agent.name.charAt(0)}</div><div><strong>${agent.name}</strong><span>${agent.specialty}</span><span>${agent.available ? "Available" : "Away"}</span></div><button class="secondary-button" data-assistant-open-tab="chat">Chat with agent</button></div></article></section>`;
}

function agentsView() {
  return `<section class="agent-directory-intro"><div><span class="eyebrow">TEAM DIRECTORY</span><h2>Agent profiles</h2><p>Choose the active agent profile for this local demo workspace.</p></div></section><section class="agent-directory">${state.agents.map((agent) => `<article class="panel agent-profile-card ${state.session.profileId === agent.id ? "current" : ""}"><div class="agent-profile-top"><div class="avatar">${agent.name.charAt(0)}</div><span class="availability ${agent.available ? "available" : "away"}">${agent.available ? "Available" : "Away"}</span></div><h3>${agent.name}</h3><p>${agent.role}</p><small>${agent.specialty}</small><div class="agent-contact"><span>${agent.email}</span><span>${agent.phone}</span></div><button class="secondary-button" data-select-agent="${agent.id}">${state.session.profileId === agent.id ? "Current profile" : "Use this profile"}</button></article>`).join("")}</section>`;
}

function userPortalView() {
  const user = currentUser();
  const client = state.clients.find((item) => item.id === user.id) || state.clients[0];
  const agent = state.agents.find((item) => item.id === user.agentId) || state.agents[0];
  const claims = state.claims.filter((claim) => claim.clientId === client.id);
  const updates = state.claimUpdates.filter((update) => update.userId === user.id);
  return `<section class="portal-welcome"><div><span class="eyebrow">CUSTOMER PORTAL</span><h2>Your cover and claims</h2><p>Submit a claim notice and contact ${agent.name}, your assigned agent.</p></div><button class="secondary-button" data-assistant-open-tab="chat">${icon.chat}<span>Chat with agent</span></button></section><section class="portal-layout"><div class="portal-main"><article class="panel"><div class="panel-title">Report a claim</div><form class="user-claim-form"><label>Policy<select name="policyId" required>${client.policies.map((policy) => `<option value="${policy.id}">${policy.type} · ${policy.insurer}</option>`).join("")}</select></label><label>What happened?<input name="type" required placeholder="e.g. Motor accident" /></label><label>Date of incident<input name="lossDate" type="date" required /></label><label>Location<input name="location" placeholder="Town or facility" /></label><label class="wide">Details<textarea name="description" rows="3" placeholder="Tell your agent what happened and how to reach you."></textarea></label><button class="primary" type="submit">Submit claim notice</button></form></article><article class="panel"><div class="panel-title">My claims</div>${claims.length ? claims.map((claim) => `<div class="portal-claim-row"><div><strong>${claim.id} · ${escapeHtml(claim.type)}</strong><span>${fmtDate(claim.lossDate)} · ${escapeHtml(claim.location || "Location not provided")}</span></div><b class="claim-status">${escapeHtml(claim.status)}</b></div>`).join("") : '<div class="empty">No claims have been submitted yet.</div>'}</article></div><aside class="portal-side"><article class="panel"><div class="panel-title">Your assigned agent</div><div class="agent-summary"><div class="avatar">${escapeHtml(agent.name.charAt(0))}</div><div><strong>${escapeHtml(agent.name)}</strong><span>${escapeHtml(agent.specialty)}</span><span>${escapeHtml(agent.email)}</span></div></div><label class="attach-agent">Attach an agent<select data-assigned-agent>${state.agents.map((item) => `<option value="${escapeHtml(item.id)}" ${item.id === agent.id ? "selected" : ""}>${escapeHtml(item.name)} · ${escapeHtml(item.role)}</option>`).join("")}</select></label><button class="primary chat-agent-button" data-assistant-open-tab="chat">Open chat</button></article><article class="panel"><div class="panel-title">Claim notifications</div>${updates.map((update) => `<div class="portal-update"><strong>${escapeHtml(update.title)}</strong><span>${escapeHtml(update.detail)}</span><small>${escapeHtml(update.createdAt)}</small></div>`).join("") || '<div class="empty">Claim updates from your agent will appear here.</div>'}</article></aside></section>`;
}

function assistantNotificationsView(notifications) {
  if (state.session.role === "user") {
    const updates = state.claimUpdates.filter((update) => update.userId === currentUser().id).slice().reverse();
    return `<div class="assistant-content">${updates.map((update) => `<article class="assistant-notice"><span class="assistant-notice-icon">${icon.claims}</span><div><strong>${escapeHtml(update.title)}</strong><p>${escapeHtml(update.detail)}</p><small>${escapeHtml(update.createdAt)}</small></div></article>`).join("") || '<div class="assistant-empty">No claim notifications yet. Updates from your agent will show here.</div>'}</div>`;
  }
  const updates = state.claimUpdates.slice().reverse().map((update) => `<article class="assistant-notice"><span class="assistant-notice-icon">${icon.claims}</span><div><strong>${escapeHtml(update.title)}</strong><p>${escapeHtml(update.detail)}</p><small>${escapeHtml(update.createdAt)} · ${escapeHtml(update.clientName)}</small></div><button data-open-claim="${escapeHtml(update.claimId)}" aria-label="Open claim">Open</button></article>`);
  const queue = notifications.slice(0, 6).map((item) => `<article class="assistant-notice"><span class="assistant-notice-icon">${icon.bell}</span><div><strong>${escapeHtml(item.title)}</strong><p>${escapeHtml(item.detail)}</p></div><button data-nav="notifications" aria-label="Open notification">View</button></article>`);
  return `<div class="assistant-content">${updates.join("")}${queue.join("")}${!updates.length && !queue.length ? '<div class="assistant-empty">You are all caught up.</div>' : ""}</div>`;
}

function assistantChatView() {
  const user = state.session.role === "user" ? currentUser() : state.userProfiles.find((item) => item.id === state.selectedChatUserId) || state.userProfiles[0];
  const agent = state.agents.find((item) => item.id === user.agentId) || state.agents[0];
  const messages = state.chatMessages.filter((message) => message.userId === user.id);
  return `<div class="assistant-chat">${state.session.role === "agent" ? `<label class="chat-contact-select">Customer<select data-chat-user>${state.userProfiles.map((item) => `<option value="${escapeHtml(item.id)}" ${item.id === user.id ? "selected" : ""}>${escapeHtml(item.name)}</option>`).join("")}</select></label>` : `<div class="chat-assigned-agent"><div class="avatar">${escapeHtml(agent.name.charAt(0))}</div><span>Chat with <strong>${escapeHtml(agent.name)}</strong></span></div><label class="chat-contact-select">Attach an agent<select data-chat-agent>${state.agents.map((item) => `<option value="${escapeHtml(item.id)}" ${item.id === agent.id ? "selected" : ""}>${escapeHtml(item.name)}</option>`).join("")}</select></label>`}<div class="chat-transcript" aria-live="polite">${messages.map((message) => `<div class="chat-message ${message.senderRole === state.session.role ? "mine" : "theirs"}"><small>${escapeHtml(message.senderName)} · ${escapeHtml(message.time)}</small><p>${escapeHtml(message.text)}</p></div>`).join("") || '<div class="assistant-empty">Start a conversation with your assigned agent.</div>'}</div><form class="assistant-chat-form"><label class="sr-only" for="assistant-message">Message</label><input id="assistant-message" name="message" placeholder="Write a message…" required maxlength="1000" /><button class="primary" type="submit" aria-label="Send message">${icon.quote}</button></form></div>`;
}

function renewalCards(rows) {
  return rows.map((row) => `<div class="renewal-card">
    <div><strong>${row.clientName}</strong><span>${row.type} Insurance - ${row.insurer}</span><small>${row.daysLeft} days left</small></div>
    <div><b class="${row.daysLeft <= 7 ? "danger" : row.daysLeft <= 14 ? "warn" : "ok"}">${row.daysLeft} days</b><small>${fmtDate(row.nextRenewal)}</small></div>
  </div>`).join("");
}

function leadsView() {
  return `<section class="work-split"><article class="panel">
    <div class="panel-title">Lead Capture</div>
    <form class="lead-form">
      <input name="name" placeholder="Client name" required />
      <input name="product" placeholder="Insurance need" />
      <input name="value" type="number" placeholder="Estimated premium" />
      <input name="source" placeholder="Source e.g. WhatsApp" />
      <button class="primary" type="submit">Add lead</button>
    </form>
    <div class="upload-box">
      <label for="lead-upload"><strong>Upload leads</strong><span>CSV or Excel with Name, Phone, Email, Insurance Need, Premium, Source.</span></label>
      <input id="lead-upload" class="lead-upload" type="file" accept=".csv,.xls,.xlsx" />
      <small>${state.uploadSummary}</small>
    </div>
  </article><article class="panel"><div class="panel-title">Recent Leads</div>${state.leads.map(leadRow).join("")}</article></section>`;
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
    <input class="claim-search" value="${state.claimQuery}" placeholder="Search claim, client or status" aria-label="Search claims" />
    <div class="filters claim-filters">${["All", ...statuses].map((status) => `<button data-claim-filter="${status}" class="${state.claimFilter === status ? "selected" : ""}">${status}</button>`).join("")}</div>
    ${filtered.map((claim) => { const person = state.clients.find((row) => row.id === claim.clientId); return `<button class="claim-queue-row ${selected?.id === claim.id ? "selected" : ""}" data-claim="${claim.id}"><span class="claim-row-top"><strong>${claim.id}</strong><i class="priority ${claim.priority.toLowerCase()}">${claim.priority}</i></span><b>${person?.name || "Unknown client"}</b><span>${claim.type}</span><small>${claim.status} · Reported ${fmtDate(claim.reported)}</small></button>`; }).join("") || '<div class="empty">No claims match this filter.</div>'}
  </article><div class="claim-main"><article class="panel fnol-panel"><div class="panel-title">First notice of loss <small>FNOL intake</small></div><form class="fnol-form">
    <label>Client and policy<select name="policy" required><option value="">Select covered policy</option>${policies.map((policy) => `<option value="${policy.clientId}|${policy.id}">${policy.clientName} · ${policy.type} · ${policy.insurer}</option>`).join("")}</select></label>
    <label>Loss type<input name="type" placeholder="e.g. Motor collision" required /></label><label>Date of loss<input name="lossDate" type="date" required /></label><label>Incident location<input name="location" placeholder="Town or facility" /></label>
    <label class="wide">Incident details<textarea name="description" rows="2" placeholder="What happened? Include immediate safety or assistance needs."></textarea></label><button class="primary" type="submit">Register claim</button>
  </form></article>
  ${selected ? `<article class="panel claim-detail"><div class="claim-detail-heading"><div><small class="eyebrow">${selected.id} · ${selected.policyId.toUpperCase()}</small><h2>${selected.type}</h2><p>${client?.name || "Unknown client"} · ${client?.phone || "No phone"} · ${selected.location || "Location not recorded"}</p></div><i class="priority ${selected.priority.toLowerCase()}">${selected.priority} priority</i></div>
    <div class="claim-timeline">${["FNOL", "Triage", "Investigation", "Assessment", "Payment"].map((step, i) => `<div class="${i <= Math.max(0, ["New","Triage","Investigation","Assessment","Payment review","Closed"].indexOf(selected.status)) ? "done" : ""}"><i></i><span>${step}</span></div>`).join("")}</div>
    <div class="claim-facts"><div><small>Loss date</small><strong>${fmtDate(selected.lossDate)}</strong></div><div><small>Reported</small><strong>${fmtDate(selected.reported)}</strong></div><div><small>Reserve</small><strong>${fmtKES(selected.reserve)}</strong></div><div><small>Paid to date</small><strong>${fmtKES(selected.paid)}</strong></div><div><small>Outstanding</small><strong>${fmtKES(Math.max(0, selected.reserve - selected.paid))}</strong></div></div>
    <p class="claim-description">${selected.description || "No incident details recorded."}</p>
    <form class="claim-update-form" data-update-claim="${selected.id}"><label>Status<select name="status">${statuses.map((status) => `<option ${selected.status === status ? "selected" : ""}>${status}</option>`).join("")}</select></label><label>Priority<select name="priority">${["Normal","High","Urgent"].map((priority) => `<option ${selected.priority === priority ? "selected" : ""}>${priority}</option>`).join("")}</select></label><label>Adjuster<input name="adjuster" value="${selected.adjuster || ""}" placeholder="Assign owner" /></label><label>Assessment vendor<input name="vendor" value="${selected.vendor || ""}" placeholder="Repairer, hospital or assessor" /></label><label>Reserve (KES)<input name="reserve" type="number" min="0" value="${selected.reserve}" /></label><label>Payment (KES)<input name="payment" type="number" min="0" placeholder="0" /></label><label class="wide">Add note<input name="note" placeholder="Assessment update, decision rationale or next action" /></label><button class="primary" type="submit">Save case update</button></form>
    <div class="claim-lower"><div><h3>Evidence checklist</h3><div class="doc-list">${["Claim form", "Incident / police report", "Photos or medical records", "Repair estimate / invoices"].map((doc) => `<label><input type="checkbox" data-claim-doc="${selected.id}|${doc}" ${selected.documents.includes(doc) ? "checked" : ""} />${doc}</label>`).join("")}</div></div><div><h3>Activity history</h3><div class="claim-history">${selected.history.slice().reverse().map((entry) => `<p><i></i>${entry}</p>`).join("")}</div></div></div>
  </article>` : '<article class="panel empty">Select a claim to review its details.</article>'}</div></section>`;
}
function leadRow(lead) {
  return `<div class="data-row"><div><strong>${lead.name}</strong><span>${lead.product}</span></div><div><b>${fmtKES(lead.value)}</b><small>${lead.stage}</small></div></div>`;
}

function pipelineView() {
  return `<section class="kanban">${pipelineStages.map((stage) => `
    <article class="kanban-col"><div class="kanban-title">${stage} (${state.leads.filter((lead) => lead.stage === stage).length})</div>
      ${state.leads.filter((lead) => lead.stage === stage).map((lead) => `
        <div class="lead-card"><strong>${lead.name}</strong><span>${lead.product}</span><small>${lead.lastContact}</small>
          <div><button data-move="${lead.id}" data-dir="-1" aria-label="Move lead back"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 18-6-6 6-6"/></svg></button><button data-move="${lead.id}" data-dir="1" aria-label="Move lead forward"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 18 6-6-6-6"/></svg></button></div>
        </div>`).join("") || '<div class="empty">Empty</div>'}
    </article>`).join("")}</section>`;
}

function renewalsView() {
  const rows = buildRenewalRows(state.clients).filter((row) => state.renewalFilter === "all" || (state.renewalFilter === "overdue" && row.daysLeft < 0) || (row.daysLeft >= 0 && row.daysLeft <= Number(state.renewalFilter)));
  const filters = [["7", "Next 7 days"], ["14", "Next 14 days"], ["30", "Next 30 days"], ["overdue", "Overdue"], ["all", "All"]];
  return `<section class="panel"><div class="filters">${filters.map(([filter, label]) => `<button class="${state.renewalFilter === filter ? "selected" : ""}" data-renewal-filter="${filter}">${label}</button>`).join("")}</div>${table(["Client", "Policy", "Insurer", "Premium", "Renews", "Days", "Status", "Reminder"], rows.map((row) => {
    const status = renewalStatus(row.daysLeft);
    return [
    `<strong>${row.clientName}</strong><small>${row.phone}</small>`,
    row.type,
    row.insurer,
    fmtKES(row.premium),
    fmtDate(row.nextRenewal),
    `<b class="${status.tone}">${status.label}</b>`,
    `<span class="status-text ${status.tone}">${status.tone === "danger" ? "Action needed" : status.tone === "warn" ? "Watch" : "Healthy"}</span>`,
    `<div class="action-stack"><button data-reminder="${row.id}:sms">${state.reminders[`${row.id}:sms`] ? "SMS sent" : "Send SMS"}</button><button data-reminder="${row.id}:email">${state.reminders[`${row.id}:email`] ? "Email sent" : "Send email"}</button></div>`,
    ];
  }))}</section>`;
}

function clientContactActions(client, label = "") {
  const links = buildContactLinks(client, `Hello ${client.name}, this is Peter from BizYako Insurance Agent OS. I am reaching out about your insurance record.`);
  return `<div class="contact-actions ${label ? "compact" : ""}"><a href="${links.whatsappUrl}" target="_blank" rel="noopener" data-contact="whatsapp:${client.id}">${label || "WhatsApp"}</a><a href="${links.smsUrl}" data-contact="sms:${client.id}">${label ? "SMS" : "Message"}</a></div>`;
}

function clientsView() {
  const filtered = state.clients.filter((client) => `${client.name} ${client.phone}`.toLowerCase().includes(state.clientQuery.toLowerCase()));
  const selected = state.clients.find((client) => client.id === state.selectedClientId) || filtered[0];
  return `<section class="crm-layout"><article class="panel client-list"><input class="search" value="${state.clientQuery}" placeholder="Search clients" />
    ${filtered.map((client) => `<div class="client-list-row"><button data-client="${client.id}" class="${selected?.id === client.id ? "selected" : ""}"><strong>${client.name}</strong><span>${client.policies.length} policies</span></button>${clientContactActions(client, "WhatsApp")}</div>`).join("")}</article>
    <article class="panel client-detail">${selected ? `<div class="client-detail-head"><div><h2>${selected.name}</h2><p>${selected.phone}</p></div>${clientContactActions(selected)}</div>${table(["Type", "Provider", "Sum insured", "Premium", "Renews"], selected.policies.map((policy) => [policy.type, policy.insurer, fmtKES(policy.sumInsured), fmtKES(policy.premium), fmtDate(policy.nextRenewal)]))}<h3>Dependents</h3><p>${selected.dependents.join(", ") || "None on record"}</p><h3>Claims</h3><p>${selected.claims.map((claim) => `${fmtDate(claim.date)} - ${claim.type} (${claim.status})`).join("<br>") || "No claims filed"}</p>` : ""}</article></section>`;
}

function quotesView() {
  const selected = (value) => (state.quoteType === value ? "selected" : "");
  return `<section class="panel"><form class="quote-form"><label>Product<select name="type"><option value="motor" ${selected("motor")}>Motor</option><option value="medical" ${selected("medical")}>Medical</option><option value="life" ${selected("life")}>Life</option></select></label><label>Sum insured<input name="sum" type="number" min="100000" step="50000" value="${state.quoteSum}" /></label><button class="primary" type="submit">Compare</button></form>${table(["Insurer", "Estimated premium", "Your commission", "Notes"], state.quoteResults.map((row) => [row.insurer, fmtKES(row.premium), fmtKES(row.commission), row.badges.map((badge) => `<b class="badge">${badge}</b>`).join(" ")]))}</section>`;
}

function commissionsView() {
  return `<section class="panel">${table(["Client", "Insurer", "Premium", "Rate", "Expected", "Paid", "Status", ""], state.ledger.map((row) => [
    `<strong>${row.clientName}</strong><small>${row.policyType}</small>`,
    row.insurer,
    fmtKES(row.premium),
    `${(row.rate * 100).toFixed(1)}%`,
    fmtKES(row.expected),
    fmtKES(row.paid),
    `<b class="${row.status === "Overdue" ? "danger" : row.status === "Paid" ? "ok" : "warn"}">${row.status}</b>`,
    row.status === "Paid" ? "" : `<button data-paid="${row.id}">Mark paid</button>`,
  ]))}</section>`;
}

function notificationActions(item) {
  const client = state.clients.find((record) => record.id === item.clientId);
  return client ? clientContactActions(client) : "";
}

function notificationsView(notifications) {
  const rows = notifications.map((item) => `<article class="notification-card ${item.urgency}"><div><small>${item.type.replaceAll("_", " ")}</small><strong>${item.title}</strong><p>${item.detail}</p><span>Parties: ${item.relevantParties.join(", ")}</span>${notificationActions(item)}</div><button data-notification="${item.id}">${state.sentNotifications[item.id] ? "Sent" : "Mark sent"}</button></article>`).join("");
  return `<section class="notification-grid"><article class="panel notification-summary"><div class="panel-title">Automatic Notification Rules</div><div class="rule-list"><span>Policy expiry alerts for overdue policies</span><span>Renewal reminders from today through 30 days</span><span>Referral follow-up prompts for active referred leads</span><span>Commission follow-up for overdue provider payments</span></div></article><article class="panel"><div class="panel-title">Notification Queue</div>${rows || '<div class="empty">No notifications require action.</div>'}</article></section>`;
}
function tasksView() {
  return `<section class="panel">${taskList(state.tasks)}</section>`;
}

function taskList(tasks) {
  return tasks.map((task) => `<label class="task-row"><input type="checkbox" data-task="${task.id}" ${task.done ? "checked" : ""} /><span>${task.label}</span><b>${task.time}</b></label>`).join("");
}

function reportsView(metrics) {
  const employeeRows = buildEmployeeReports(seedEmployees, state.leads, state.ledger);
  return `<section class="reports-layout"><div class="stats-grid report-cards">${statCards(metrics)}<button class="stat-card teal" data-nav="notifications"><small>Alerts</small><strong>${buildNotificationQueue({ clients: state.clients, leads: state.leads, ledger: state.ledger }).length}</strong><span>Automatic notifications</span></button></div><article class="panel report-panel"><div class="panel-title">Per Employee Performance</div>${table(["Employee", "Role", "Assigned Leads", "Won", "Pipeline", "Commission Due", "Target"], employeeRows.map((row) => [`<strong>${row.name}</strong>`, row.role, row.assignedLeads, row.wonPolicies, fmtKES(row.pipelineValue), fmtKES(row.commissionDue), `<div class="progress"><span style="width:${row.targetProgress}%"></span></div><small>${row.targetProgress}%</small>`]))}</article><article class="panel report-panel"><div class="panel-title">Insurance Agent Tool Summary</div><div class="summary-grid"><div><strong>${state.clients.length}</strong><span>Clients managed</span></div><div><strong>${insurers.length}</strong><span>Insurance providers</span></div><div><strong>${metrics.policyCount}</strong><span>Policies tracked</span></div><div><strong>${fmtKES(metrics.premiumAtRisk)}</strong><span>Premium at risk</span></div></div></article></section>`;
}

function settingsView() {
  const row = (key, label) => `<label><input type="checkbox" data-setting="${key}" ${state.settings[key] ? "checked" : ""} /> ${label}</label>`;
  return `<section class="settings-page"><article class="panel settings-grid">${row("whatsappCapture", "WhatsApp lead capture")}${row("smsReminders", "SMS renewal reminders")}${row("commissionTracking", "Commission tracking")}${row("quoteSummaries", "Auto-send quote summaries")}</article><article class="panel provider-panel"><div class="panel-title">Insurance Providers Supported</div><div class="provider-grid">${insurers.map((provider) => `<div><strong>${provider.name}</strong><span>Motor ${(provider.motor * 100).toFixed(1)}%</span><span>Medical ${(provider.medical * 100).toFixed(1)}%</span><span>Life ${(provider.life * 100).toFixed(1)}%</span></div>`).join("")}</div></article></section>`;
}

function table(headers, rows) {
  return `<div class="table-wrap"><table><thead><tr>${headers.map((head) => `<th>${head}</th>`).join("")}</tr></thead><tbody>${rows.map((row) => `<tr>${row.map((cell) => `<td>${cell}</td>`).join("")}</tr>`).join("")}</tbody></table></div>`;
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
  document.querySelectorAll("[data-login-open]").forEach((el) => el.addEventListener("click", () => { state.loginOpen = true; render(); }));
  document.querySelectorAll("[data-logout]").forEach((el) => el.addEventListener("click", () => { state.session.authenticated = false; state.active = "dashboard"; state.loginOpen = false; state.profileOpen = false; state.notice = "You have been signed out."; render(); }));
  document.querySelectorAll("[data-login-close]").forEach((el) => el.addEventListener("click", () => { state.loginOpen = false; render(); }));
  document.querySelector("[data-login-role]")?.addEventListener("change", (event) => {
    document.querySelector("[data-agent-choice]")?.toggleAttribute("hidden", event.target.value !== "agent");
    document.querySelector("[data-user-choice]")?.toggleAttribute("hidden", event.target.value !== "user");
  });
  document.querySelector(".login-modal")?.addEventListener("submit", (event) => {
    event.preventDefault(); const data = Object.fromEntries(new FormData(event.currentTarget));
    state.session = data.role === "user" ? { role: "user", profileId: data.userId, authenticated: true } : { role: "agent", profileId: data.agentId, authenticated: true };
    state.active = "dashboard"; state.loginOpen = false; state.profileOpen = false; state.notice = `Signed in to the ${data.role === "user" ? "customer" : "agent"} demo workspace.`;
    globalThis.history?.replaceState({ view: "dashboard" }, "", routeUrl("dashboard")); render();
  });
  document.querySelectorAll("[data-assistant-toggle]").forEach((el) => el.addEventListener("click", () => { state.assistantOpen = !state.assistantOpen; render(); }));
  document.querySelectorAll("[data-assistant-open-tab]").forEach((el) => el.addEventListener("click", () => { state.assistantOpen = true; state.assistantTab = el.dataset.assistantOpenTab; render(); }));
  document.querySelectorAll("[data-assistant-tab]").forEach((el) => el.addEventListener("click", () => { state.assistantTab = el.dataset.assistantTab; render(); }));
  document.querySelectorAll("[data-chat-user]").forEach((el) => el.addEventListener("change", () => { state.selectedChatUserId = el.value; render(); }));
  document.querySelectorAll("[data-chat-agent], [data-assigned-agent]").forEach((el) => el.addEventListener("change", () => {
    const user = state.userProfiles.find((item) => item.id === currentUser().id);
    if (user) user.agentId = el.value;
    state.notice = `Your agent is now ${state.agents.find((item) => item.id === el.value)?.name || "updated"}.`; render();
  }));
  document.querySelector(".assistant-chat-form")?.addEventListener("submit", (event) => {
    event.preventDefault(); const data = Object.fromEntries(new FormData(event.currentTarget));
    const user = state.session.role === "user" ? currentUser() : state.userProfiles.find((item) => item.id === state.selectedChatUserId) || state.userProfiles[0];
    const sender = state.session.role === "user" ? user.name : currentAgent().name;
    state.chatMessages.push({ id: `msg-${Date.now()}`, userId: user.id, senderRole: state.session.role, senderName: sender, text: data.message.trim(), time: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }) });
    state.notice = "Message added to this demo conversation."; render();
  });
  document.querySelector(".user-claim-form")?.addEventListener("submit", (event) => {
    event.preventDefault(); const data = Object.fromEntries(new FormData(event.currentTarget)); const user = currentUser(); const client = state.clients.find((item) => item.id === user.id) || state.clients[0];
    const policy = client.policies.find((item) => item.id === data.policyId); if (!policy) return;
    const id = `CL-${new Date().getFullYear()}-${String(Date.now()).slice(-5)}`; const today = new Date().toISOString().slice(0, 10);
    const claim = { id, clientId: client.id, policyId: policy.id, type: data.type.trim(), lossDate: data.lossDate, reported: today, location: data.location.trim(), description: data.description.trim(), status: "New", priority: "Normal", adjuster: "", vendor: "", reserve: 0, paid: 0, documents: [], history: [`Customer claim notice submitted · ${new Date().toLocaleDateString()}`] };
    state.claims.unshift(claim); state.claimUpdates.push({ id: `update-${id}`, claimId: id, userId: client.id, clientName: client.name, title: `New claim notice from ${client.name}`, detail: `${claim.type} · ${claim.location || "Location not provided"}`, createdAt: new Date().toLocaleString(), read: false });
    state.notice = `Claim notice ${id} submitted to ${state.agents.find((item) => item.id === user.agentId)?.name || "your agent"}.`; state.assistantOpen = true; state.assistantTab = "notifications"; render();
  });
  document.querySelectorAll("[data-open-claim]").forEach((el) => el.addEventListener("click", () => {
    const update = state.claimUpdates.find((item) => item.claimId === el.dataset.openClaim); if (update) update.read = true;
    state.selectedClaimId = el.dataset.openClaim; state.active = "claims"; state.assistantOpen = false; render();
  }));
  document.querySelectorAll("[data-select-agent]").forEach((el) => el.addEventListener("click", () => {
    state.session = { role: "agent", profileId: el.dataset.selectAgent, authenticated: true }; state.active = "dashboard"; state.notice = `Active profile: ${currentAgent().name}.`;
    globalThis.history?.replaceState({ view: "dashboard" }, "", routeUrl("dashboard")); render();
  }));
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
  document.querySelectorAll("[data-claim-doc]").forEach((el) => el.addEventListener("change", () => {
    const [claimId, ...nameParts] = el.dataset.claimDoc.split("|"); const name = nameParts.join("|"); const claim = state.claims.find((item) => item.id === claimId); if (!claim) return;
    claim.documents = el.checked ? [...new Set([...claim.documents, name])] : claim.documents.filter((doc) => doc !== name);
    claim.history.push(`${name} ${el.checked ? "received" : "removed"} · ${new Date().toLocaleDateString()}`); state.notice = `Evidence checklist updated: ${name}.`; render();
  }));
  document.querySelector(".fnol-form")?.addEventListener("submit", (event) => {
    event.preventDefault(); const data = Object.fromEntries(new FormData(event.currentTarget)); const [clientId, policyId] = data.policy.split("|");
    const claim = { id: `CL-${new Date().getFullYear()}-${String(Date.now()).slice(-4)}`, clientId, policyId, type: data.type.trim(), lossDate: data.lossDate, reported: new Date().toISOString().slice(0,10), location: data.location.trim(), description: data.description.trim(), status: "New", priority: "Normal", adjuster: "", vendor: "", reserve: 0, paid: 0, documents: [], history: [`FNOL received · ${new Date().toLocaleDateString()}`] };
    state.claims.unshift(claim); state.selectedClaimId = claim.id; state.claimFilter = "All"; state.notice = `Claim ${claim.id} registered and added to the triage queue.`; render();
  });
  document.querySelector(".claim-update-form")?.addEventListener("submit", (event) => {
    event.preventDefault(); const form = event.currentTarget; const data = Object.fromEntries(new FormData(form)); const claim = state.claims.find((item) => item.id === form.dataset.updateClaim); if (!claim) return;
    const previousStatus = claim.status; claim.status = data.status; claim.priority = data.priority; claim.adjuster = data.adjuster.trim(); claim.vendor = data.vendor.trim(); claim.reserve = Math.max(0, Number(data.reserve) || 0);
    const payment = Math.max(0, Number(data.payment) || 0); if (payment) claim.paid += payment;
    const timestamp = new Date().toLocaleDateString(); if (previousStatus !== claim.status) claim.history.push(`Status changed: ${previousStatus} → ${claim.status} · ${timestamp}`);
    if (payment) claim.history.push(`Payment recorded: ${fmtKES(payment)} · ${timestamp}`); if (data.note.trim()) claim.history.push(`${data.note.trim()} · ${timestamp}`);
    if (previousStatus !== claim.status || payment || data.note.trim()) {
      const client = state.clients.find((item) => item.id === claim.clientId);
      const detail = previousStatus !== claim.status ? `Claim status is now ${claim.status}.` : payment ? `A payment of ${fmtKES(payment)} was recorded.` : data.note.trim();
      state.claimUpdates.push({ id: `update-${claim.id}-${Date.now()}`, claimId: claim.id, userId: claim.clientId, clientName: client?.name || "Customer", title: `Update on claim ${claim.id}`, detail, createdAt: new Date().toLocaleString(), read: false });
    }
    state.notice = "Claim file updated with an activity record."; render();
  });
  document.querySelectorAll("[data-history]").forEach((el) => el.addEventListener("click", () => { stepRoute(el.dataset.history === "next" ? 1 : -1); }));
  document.querySelector("[data-profile-toggle]")?.addEventListener("click", () => { if (state.session.role === "user") state.loginOpen = true; else state.profileOpen = !state.profileOpen; render(); });
  document.querySelectorAll("[data-move]").forEach((el) => el.addEventListener("click", () => { state.leads = moveLeadStage(state.leads, el.dataset.move, Number(el.dataset.dir)); state.notice = "Lead moved."; render(); }));
  document.querySelectorAll("[data-renewal-filter]").forEach((el) => el.addEventListener("click", () => { state.renewalFilter = el.dataset.renewalFilter; render(); }));
  document.querySelectorAll("[data-reminder]").forEach((el) => el.addEventListener("click", () => { const [policyId, channel] = el.dataset.reminder.split(":"); state.reminders = markReminderSent(state.reminders, policyId, channel); state.notice = `${channel.toUpperCase()} reminder queued.`; render(); }));
  document.querySelectorAll("[data-paid]").forEach((el) => el.addEventListener("click", () => { state.ledger = markCommissionPaid(state.ledger, el.dataset.paid); state.notice = "Commission marked paid."; render(); }));
  document.querySelectorAll("[data-task]").forEach((el) => el.addEventListener("change", () => { state.tasks = toggleTask(state.tasks, el.dataset.task, el.checked); state.notice = el.checked ? "Task completed." : "Task reopened."; render(); }));
  document.querySelectorAll("[data-client]").forEach((el) => el.addEventListener("click", () => { state.selectedClientId = el.dataset.client; state.notice = "Client profile opened."; render(); }));
  document.querySelector(".search")?.addEventListener("input", (event) => { state.clientQuery = event.target.value; render(); });
  document.querySelectorAll("[data-setting]").forEach((el) => el.addEventListener("change", () => { state.settings = updateSetting(state.settings, el.dataset.setting, el.checked); state.notice = "Settings updated."; render(); }));
  document.querySelectorAll("[data-notification]").forEach((el) => el.addEventListener("click", () => { state.sentNotifications = { ...state.sentNotifications, [el.dataset.notification]: true }; state.notice = "Notification marked sent."; render(); }));
  document.querySelectorAll("[data-contact]").forEach((el) => el.addEventListener("click", () => { const [channel] = el.dataset.contact.split(":"); state.notice = `${channel === "sms" ? "SMS" : "WhatsApp"} composer opened.`; }));
  document.querySelector(".lead-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    if (data.name.trim()) { state.leads = addLead(state.leads, data); state.notice = "Lead added to pipeline."; }
    render();
  });
  document.querySelector(".lead-upload")?.addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const rows = await parseLeadUploadFile(file);
      const result = importLeadRows(state.leads, rows);
      state.leads = result.leads;
      state.uploadSummary = `${file.name}: ${result.added} imported, ${result.skipped} skipped.`;
      state.notice = result.added ? "Uploaded leads added to pipeline." : "No new leads found in upload.";
    } catch (error) {
      state.uploadSummary = error.message;
      state.notice = "Lead upload could not be processed.";
    }
    render();
  });
  document.querySelector(".profile-editor")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    const updated = { ...currentAgent(), name: data.name.trim() || currentAgent().name, role: data.role };
    state.agents = state.agents.map((agent) => agent.id === state.session.profileId ? updated : agent);
    state.agentProfile = updated;
    state.profileOpen = false;
    state.notice = "Profile updated.";
    render();
  });
  document.querySelector(".quote-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.currentTarget));
    state.quoteType = data.type;
    state.quoteSum = Number(data.sum);
    state.quoteResults = compareQuotes(state.quoteType, state.quoteSum); state.notice = "Quote comparison refreshed.";
    render();
  });
}

render();

