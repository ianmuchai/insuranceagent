import { DatabaseSync } from "node:sqlite";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { seedClients, seedLeads } from "../src/insuranceCore.mjs";

const databasePath = resolve(process.env.DATABASE_PATH || "./data/bizyako.sqlite");
mkdirSync(dirname(databasePath), { recursive: true });
export const db = new DatabaseSync(databasePath);
db.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 5000;");

db.exec(`
CREATE TABLE IF NOT EXISTS organizations (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS agents (
  id TEXT NOT NULL, organization_id TEXT NOT NULL REFERENCES organizations(id), name TEXT NOT NULL,
  role TEXT NOT NULL, specialty TEXT NOT NULL DEFAULT '', phone TEXT NOT NULL DEFAULT '', email TEXT NOT NULL DEFAULT '',
  available INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (organization_id, id)
);
CREATE TABLE IF NOT EXISTS customers (
  id TEXT NOT NULL, organization_id TEXT NOT NULL REFERENCES organizations(id), name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '',
  dependents_json TEXT NOT NULL DEFAULT '[]', agent_id TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (organization_id, id), FOREIGN KEY (organization_id, agent_id) REFERENCES agents(organization_id, id)
);
CREATE TABLE IF NOT EXISTS policies (
  id TEXT NOT NULL, organization_id TEXT NOT NULL REFERENCES organizations(id), customer_id TEXT NOT NULL,
  type TEXT NOT NULL, insurer TEXT NOT NULL, sum_insured INTEGER NOT NULL DEFAULT 0, premium INTEGER NOT NULL DEFAULT 0,
  inception TEXT NOT NULL, next_renewal TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'Active', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (organization_id, id), FOREIGN KEY (organization_id, customer_id) REFERENCES customers(organization_id, id)
);
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id), email TEXT NOT NULL,
  password_hash TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('admin','agent','customer')), profile_id TEXT NOT NULL, name_override TEXT,
  is_active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, last_login_at TEXT,
  UNIQUE (organization_id, email)
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  csrf_token TEXT NOT NULL, expires_at INTEGER NOT NULL, acting_profile_id TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS sessions_expiry ON sessions(expires_at);
CREATE TABLE IF NOT EXISTS leads (
  id TEXT NOT NULL, organization_id TEXT NOT NULL REFERENCES organizations(id), name TEXT NOT NULL, phone TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '', product TEXT NOT NULL DEFAULT '', value INTEGER NOT NULL DEFAULT 0,
  source TEXT NOT NULL DEFAULT '', stage TEXT NOT NULL DEFAULT 'New', last_contact TEXT NOT NULL DEFAULT '',
  assigned_to TEXT, notes TEXT NOT NULL DEFAULT '', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (organization_id, id)
);
CREATE TABLE IF NOT EXISTS claims (
  id TEXT NOT NULL, organization_id TEXT NOT NULL REFERENCES organizations(id), customer_id TEXT NOT NULL, policy_id TEXT NOT NULL,
  type TEXT NOT NULL, loss_date TEXT NOT NULL, reported_at TEXT NOT NULL, location TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '', contact_name TEXT NOT NULL DEFAULT '', contact_phone TEXT NOT NULL DEFAULT '', contact_email TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'New', priority TEXT NOT NULL DEFAULT 'Normal',
  adjuster TEXT NOT NULL DEFAULT '', vendor TEXT NOT NULL DEFAULT '', reserve INTEGER NOT NULL DEFAULT 0,
  paid INTEGER NOT NULL DEFAULT 0, evidence_json TEXT NOT NULL DEFAULT '[]', created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (organization_id, id), FOREIGN KEY (organization_id, customer_id) REFERENCES customers(organization_id, id),
  FOREIGN KEY (organization_id, policy_id) REFERENCES policies(organization_id, id)
);
CREATE INDEX IF NOT EXISTS claims_customer ON claims(organization_id, customer_id, created_at);
CREATE TABLE IF NOT EXISTS claim_history (
  id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id), claim_id TEXT NOT NULL,
  actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL, event_type TEXT NOT NULL, detail TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (organization_id, claim_id) REFERENCES claims(organization_id, id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS claim_documents (
  id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id), claim_id TEXT NOT NULL,
  uploaded_by TEXT REFERENCES users(id) ON DELETE SET NULL, file_name TEXT NOT NULL, mime_type TEXT NOT NULL,
  file_size INTEGER NOT NULL, storage_path TEXT NOT NULL, sha256 TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (organization_id, claim_id) REFERENCES claims(organization_id, id) ON DELETE CASCADE
);
CREATE TABLE IF NOT EXISTS tasks (
  id TEXT NOT NULL, organization_id TEXT NOT NULL REFERENCES organizations(id), label TEXT NOT NULL,
  due_at TEXT NOT NULL DEFAULT '', is_done INTEGER NOT NULL DEFAULT 0, assigned_agent_id TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY (organization_id, id),
  FOREIGN KEY (organization_id, assigned_agent_id) REFERENCES agents(organization_id, id)
);
CREATE TABLE IF NOT EXISTS chat_messages (
  id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id), customer_id TEXT NOT NULL,
  sender_user_id TEXT REFERENCES users(id) ON DELETE SET NULL, sender_role TEXT NOT NULL, sender_name TEXT NOT NULL,
  body TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, read_at TEXT,
  FOREIGN KEY (organization_id, customer_id) REFERENCES customers(organization_id, id) ON DELETE CASCADE
);
CREATE INDEX IF NOT EXISTS chat_thread ON chat_messages(organization_id, customer_id, created_at);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id), user_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  audience TEXT NOT NULL, event_type TEXT NOT NULL, title TEXT NOT NULL, detail TEXT NOT NULL,
  related_id TEXT NOT NULL DEFAULT '', read_at TEXT, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE INDEX IF NOT EXISTS notification_inbox ON notifications(organization_id, user_id, audience, created_at);
CREATE UNIQUE INDEX IF NOT EXISTS policy_renewal_alert_once ON notifications(organization_id, related_id) WHERE event_type='policy.renewal';
CREATE UNIQUE INDEX IF NOT EXISTS customer_policy_renewal_alert_once ON notifications(organization_id, user_id, related_id) WHERE event_type='customer.policy.renewal';
CREATE TABLE IF NOT EXISTS settings (
  organization_id TEXT NOT NULL REFERENCES organizations(id), setting_key TEXT NOT NULL,
  setting_value TEXT NOT NULL, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (organization_id, setting_key)
);
CREATE TABLE IF NOT EXISTS audit_log (
  id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id), actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL, resource_type TEXT NOT NULL, resource_id TEXT NOT NULL DEFAULT '', details_json TEXT NOT NULL DEFAULT '{}',
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS login_attempts (
  attempt_key TEXT PRIMARY KEY, failures INTEGER NOT NULL DEFAULT 0, window_started INTEGER NOT NULL, blocked_until INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS reminders (
  id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id), policy_id TEXT NOT NULL,
  channel TEXT NOT NULL, queued_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, status TEXT NOT NULL DEFAULT 'queued',
  FOREIGN KEY (organization_id, policy_id) REFERENCES policies(organization_id, id)
);
CREATE TABLE IF NOT EXISTS commission_payments (
  organization_id TEXT NOT NULL REFERENCES organizations(id), commission_id TEXT NOT NULL,
  paid_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, paid_by TEXT REFERENCES users(id),
  PRIMARY KEY (organization_id, commission_id)
);
CREATE TABLE IF NOT EXISTS integration_outbox (
  id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id), provider TEXT NOT NULL,
  event_type TEXT NOT NULL, payload_json TEXT NOT NULL, attempt_count INTEGER NOT NULL DEFAULT 0,
  next_attempt_at INTEGER NOT NULL DEFAULT 0, delivered_at TEXT, last_error TEXT,
  created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS notification_actions (
  organization_id TEXT NOT NULL REFERENCES organizations(id), user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  source_id TEXT NOT NULL, action TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(organization_id,user_id,source_id)
);
CREATE TABLE IF NOT EXISTS message_deliveries (
  id TEXT PRIMARY KEY, organization_id TEXT NOT NULL REFERENCES organizations(id), actor_user_id TEXT REFERENCES users(id),
  customer_id TEXT NOT NULL, channel TEXT NOT NULL, message TEXT NOT NULL, provider TEXT NOT NULL,
  provider_id TEXT NOT NULL DEFAULT '', delivery_status TEXT NOT NULL, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY(organization_id,customer_id) REFERENCES customers(organization_id,id)
);
CREATE TABLE IF NOT EXISTS webhook_events (
  provider TEXT NOT NULL, event_id TEXT NOT NULL, received_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY(provider, event_id)
);
`);
if (!db.prepare("PRAGMA table_info(sessions)").all().some(column => column.name === "acting_profile_id")) db.exec("ALTER TABLE sessions ADD COLUMN acting_profile_id TEXT");
for (const [name, declaration] of [["contact_name", "TEXT NOT NULL DEFAULT ''"], ["contact_phone", "TEXT NOT NULL DEFAULT ''"], ["contact_email", "TEXT NOT NULL DEFAULT ''"]]) {
  if (!db.prepare("PRAGMA table_info(claims)").all().some(column => column.name === name)) db.exec(`ALTER TABLE claims ADD COLUMN ${name} ${declaration}`);
}

export const ORG_ID = "org_bizyako";
const run = (sql, ...values) => db.prepare(sql).run(...values);
const get = (sql, ...values) => db.prepare(sql).get(...values);
const count = (table) => Number(get(`SELECT COUNT(*) AS n FROM ${table}`).n);
const includeDemoData=process.env.NODE_ENV!=="production"||process.env.SEED_DEMO_DATA==="true";

export function seedDatabase() {
  run("INSERT OR IGNORE INTO organizations(id,name) VALUES(?,?)", ORG_ID, process.env.ORGANIZATION_NAME || "BizYako Insurance Workspace");
  if (count("agents") === 0) {
    const profiles = includeDemoData ? [
      { id: "a1", name: "Peter Agent", role: "Admin", specialty: "Motor & SME", phone: "+254 700 000 101", email: "peter@bizyako.example", available: 1 },
      { id: "a2", name: "Mary Wambui", role: "Claims handler", specialty: "Medical & life claims", phone: "+254 700 000 102", email: "mary@bizyako.example", available: 1 },
      { id: "a3", name: "Brian Otieno", role: "Insurance agent", specialty: "Motor claims & renewals", phone: "+254 700 000 103", email: "brian@bizyako.example", available: 0 },
    ] : [{ id:"a1", name:"Workspace Administrator", role:"Administrator", specialty:"", phone:"", email:"", available:1 }];
    const insert = db.prepare("INSERT INTO agents(id,organization_id,name,role,specialty,phone,email,available) VALUES(?,?,?,?,?,?,?,?)");
    for (const a of profiles) insert.run(a.id, ORG_ID, a.name, a.role, a.specialty, a.phone, a.email, a.available);
  }
  if (includeDemoData && count("customers") === 0) {
    const insertCustomer = db.prepare("INSERT INTO customers(id,organization_id,name,phone,dependents_json,agent_id) VALUES(?,?,?,?,?,?)");
    const insertPolicy = db.prepare("INSERT INTO policies(id,organization_id,customer_id,type,insurer,sum_insured,premium,inception,next_renewal) VALUES(?,?,?,?,?,?,?,?,?)");
    seedClients.forEach((customer, index) => {
      insertCustomer.run(customer.id, ORG_ID, customer.name, customer.phone, JSON.stringify(customer.dependents), ["a1","a2","a3"][index % 3]);
      for (const p of customer.policies) insertPolicy.run(p.id, ORG_ID, customer.id, p.type, p.insurer, p.sumInsured, p.premium, p.inception, p.nextRenewal);
    });
  }
  if (includeDemoData && count("leads") === 0) {
    const insert = db.prepare("INSERT INTO leads(id,organization_id,name,phone,email,product,value,source,stage,last_contact,assigned_to,notes) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)");
    for (const lead of seedLeads) insert.run(lead.id, ORG_ID, lead.name, lead.phone || "", lead.email || "", lead.product, lead.value, lead.source, lead.stage, lead.lastContact, ({e1:"a1",e2:"a2",e3:"a3"})[lead.assignedTo] || lead.assignedTo || "", lead.notes || "");
  }
  if (includeDemoData && count("claims") === 0) {
    const claims = [
      { id:"CL-2026-0148", customerId:"c6", policyId:"p6", type:"Motor theft", lossDate:"2026-01-20", reported:"2026-01-21", location:"Nakuru", description:"Vehicle reported stolen overnight. Police abstract received.", status:"Investigation", priority:"High", adjuster:"Mary Wambui", vendor:"Nakuru Auto Assessors", reserve:680000, paid:0, history:["FNOL received · 21 Jan","Investigation assigned · 22 Jan"] },
      { id:"CL-2026-0142", customerId:"c1", policyId:"p1", type:"Windscreen damage", lossDate:"2026-03-14", reported:"2026-03-14", location:"Nairobi", description:"Front windscreen cracked by road debris.", status:"Payment review", priority:"Normal", adjuster:"Brian Otieno", vendor:"AutoGlass Kenya", reserve:42000, paid:0, history:["FNOL received · 14 Mar","Assessment completed · 16 Mar"] },
      { id:"CL-2026-0131", customerId:"c3", policyId:"p3", type:"Medical inpatient", lossDate:"2025-11-02", reported:"2025-11-02", location:"Nairobi", description:"Inpatient admission, discharge summary received.", status:"Closed", priority:"Normal", adjuster:"Mary Wambui", vendor:"Aga Khan Hospital", reserve:185000, paid:185000, history:["FNOL received · 2 Nov","Approved · 8 Nov","Payment issued · 10 Nov","Closed · 11 Nov"] },
    ];
    const ins = db.prepare("INSERT INTO claims(id,organization_id,customer_id,policy_id,type,loss_date,reported_at,location,description,status,priority,adjuster,vendor,reserve,paid) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)");
    const hist = db.prepare("INSERT INTO claim_history(id,organization_id,claim_id,event_type,detail) VALUES(?,?,?,?,?)");
    for (const c of claims) { ins.run(c.id,ORG_ID,c.customerId,c.policyId,c.type,c.lossDate,c.reported,c.location,c.description,c.status,c.priority,c.adjuster,c.vendor,c.reserve,c.paid); for(const detail of c.history) hist.run(randomUUID(),ORG_ID,c.id,"seed",detail); }
  }
  if (includeDemoData && count("tasks") === 0) {
    const tasks=[{id:"t1",label:"Call Peter Mwangi (Motor Insurance Lead)",time:"10:30 AM",agent:"a1"},{id:"t2",label:"Send quotation to Kevin Omondi",time:"12:00 PM",agent:"a1"},{id:"t3",label:"Follow up with Jane Njeri (Medical)",time:"3:00 PM",agent:"a2"}];
    const insert=db.prepare("INSERT INTO tasks(id,organization_id,label,due_at,assigned_agent_id) VALUES(?,?,?,?,?)");
    for(const t of tasks) insert.run(t.id,ORG_ID,t.label,t.time,t.agent);
  }
  if (count("settings") === 0) {
    const insert=db.prepare("INSERT INTO settings(organization_id,setting_key,setting_value) VALUES(?,?,?)");
    for(const [key,value] of Object.entries({whatsappCapture:true,smsReminders:true,commissionTracking:true,quoteSummaries:false})) insert.run(ORG_ID,key,JSON.stringify(value));
  }
}

export function createUser({ email, passwordHash, role, profileId, name, organizationId = ORG_ID }) {
  const id=crypto.randomUUID();
  run("INSERT INTO users(id,organization_id,email,password_hash,role,profile_id,name_override) VALUES(?,?,?,?,?,?,?)",id,organizationId,email.toLowerCase().trim(),passwordHash,role,profileId,name || null);
  return id;
}
