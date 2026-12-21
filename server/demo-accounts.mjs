import { db, ORG_ID, createUser } from "./database.mjs";
import { hashPassword } from "./auth.mjs";

export const DEMO_PASSWORD = "DemoPass123!";
const ADMIN_EMAIL = "admin@demo.bizyako.example";

export async function seedDemoAccounts() {
  if (process.env.NODE_ENV === "production" && process.env.SEED_DEMO_DATA !== "true" || db.prepare("SELECT 1 FROM users WHERE organization_id=? LIMIT 1").get(ORG_ID)) return;
  const passwordHash = await hashPassword(DEMO_PASSWORD);
  createUser({ email: ADMIN_EMAIL, passwordHash, role: "admin", profileId: "a1", name: "Demo Administrator" });
  const agents = db.prepare("SELECT id,name FROM agents WHERE organization_id=? ORDER BY id").all(ORG_ID);
  for (const agent of agents) {
    const email = `${agent.name.toLowerCase().replace(/[^a-z]+/g, ".").replace(/^\.|\.$/g, "")}@demo.bizyako.example`;
    createUser({ email, passwordHash, role: "agent", profileId: agent.id, name: agent.name });
  }
  const customers = db.prepare("SELECT id,name FROM customers WHERE organization_id=? ORDER BY id").all(ORG_ID);
  for (const customer of customers) {
    createUser({ email: `customer.${customer.id}@demo.bizyako.example`, passwordHash, role: "customer", profileId: customer.id, name: customer.name });
  }
}

export function demoAccessDetails() {
  if (process.env.NODE_ENV === "production" && process.env.SEED_DEMO_DATA !== "true" || !db.prepare("SELECT 1 FROM users WHERE organization_id=? AND email=?").get(ORG_ID, ADMIN_EMAIL)) return null;
  const accounts = db.prepare("SELECT email,role,name_override AS name,profile_id AS profileId FROM users WHERE organization_id=? AND email LIKE '%@demo.bizyako.example' ORDER BY CASE role WHEN 'admin' THEN 0 WHEN 'agent' THEN 1 ELSE 2 END,email").all(ORG_ID);
  return { password: DEMO_PASSWORD, accounts };
}
