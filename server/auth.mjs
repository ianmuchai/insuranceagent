import { randomBytes, randomUUID, scrypt as scryptCallback, timingSafeEqual, createHash } from "node:crypto";
import { promisify } from "node:util";
import { db } from "./database.mjs";

const scrypt = promisify(scryptCallback);
// The server-side session deadline is an idle timeout. getSession extends this
// deadline whenever an authenticated request or activity heartbeat succeeds.
export const SESSION_TTL_SECONDS = 8 * 60 * 60;
export const COOKIE_NAME = process.env.NODE_ENV === "production" ? "__Host-bizyako_session" : "bizyako_session";
const SESSION_TTL_MS = SESSION_TTL_SECONDS * 1000;

export function validatePassword(password) {
  return typeof password === "string" && password.length >= 12 && password.length <= 256
    && /[a-z]/.test(password) && /[A-Z]/.test(password) && /\d/.test(password);
}

export async function hashPassword(password) {
  if (!validatePassword(password)) throw Object.assign(new Error("Password must be 12–256 characters and include lowercase, uppercase, and a number."), { status: 400 });
  const salt=randomBytes(16).toString("base64url");
  const digest=await scrypt(password,salt,64,{N:16384,r:8,p:1,maxmem:64*1024*1024});
  return `scrypt$16384$8$1$${salt}$${Buffer.from(digest).toString("base64url")}`;
}

export async function verifyPassword(password, encoded) {
  try {
    const [algorithm,n,r,p,salt,digest]=encoded.split("$");
    if (algorithm!=="scrypt" || !salt || !digest) return false;
    const expected=Buffer.from(digest,"base64url");
    const actual=Buffer.from(await scrypt(password,salt,expected.length,{N:Number(n),r:Number(r),p:Number(p),maxmem:64*1024*1024}));
    return actual.length===expected.length && timingSafeEqual(actual,expected);
  } catch { return false; }
}

export function digestToken(token) { return createHash("sha256").update(token).digest("hex"); }
export function createSession(userId) {
  const token=randomBytes(32).toString("base64url");
  const csrf=randomBytes(32).toString("base64url");
  const expires=Date.now()+SESSION_TTL_MS;
  db.prepare("INSERT INTO sessions(token_hash,user_id,csrf_token,expires_at) VALUES(?,?,?,?)").run(digestToken(token),userId,csrf,expires);
  return {token,csrf,expires};
}

export function getSession(token) {
  if (!token) return null;
  const row=db.prepare(`SELECT s.token_hash,s.csrf_token,s.expires_at,s.acting_profile_id,u.id AS user_id,u.organization_id,u.email,u.role,u.profile_id,u.name_override,u.is_active,
    a.name AS agent_name,a.role AS agent_role,a.specialty AS agent_specialty,a.phone AS agent_phone,a.email AS agent_email,
    c.name AS customer_name,c.phone AS customer_phone,c.agent_id AS assigned_agent_id
    FROM sessions s JOIN users u ON u.id=s.user_id
    LEFT JOIN agents a ON u.role IN ('admin','agent') AND a.organization_id=u.organization_id AND a.id=COALESCE(s.acting_profile_id,u.profile_id)
    LEFT JOIN customers c ON u.role='customer' AND c.organization_id=u.organization_id AND c.id=u.profile_id
    WHERE s.token_hash=?`).get(digestToken(token));
  if (!row || row.expires_at < Date.now() || !row.is_active) {
    if (row) db.prepare("DELETE FROM sessions WHERE token_hash=?").run(row.token_hash);
    return null;
  }
  const expiresAt = Date.now() + SESSION_TTL_MS;
  db.prepare("UPDATE sessions SET expires_at=? WHERE token_hash=?").run(expiresAt,row.token_hash);
  return {
    id:row.user_id, organizationId:row.organization_id, email:row.email, authRole:row.role, role:row.acting_profile_id?"agent":row.role, isAdmin:row.role==="admin", isViewingAsAgent:Boolean(row.acting_profile_id), profileId:row.acting_profile_id||row.profile_id,
    name:row.name_override || row.agent_name || row.customer_name || row.email,
    phone:row.agent_phone || row.customer_phone || "", specialty:row.agent_specialty || "", profileRole:row.agent_role || row.role,
    agentId:row.assigned_agent_id || "", csrfToken:row.csrf_token, expiresAt,
  };
}

export function revokeSession(token) {
  if (token) db.prepare("DELETE FROM sessions WHERE token_hash=?").run(digestToken(token));
}
export function setSessionCookie(res, token, maxAge = SESSION_TTL_SECONDS) {
  const secure=process.env.NODE_ENV === "production" ? "; Secure" : "";
  res.setHeader("Set-Cookie",`${COOKIE_NAME}=${token}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`);
}
export function clearSessionCookie(res) { setSessionCookie(res,"",0); }
export function parseCookie(header,name=COOKIE_NAME) {
  for (const part of (header || "").split(";")) {
    const [key,...rest]=part.trim().split("=");
    if (key===name) return rest.join("=");
  }
  return "";
}
export function cleanSession(session) {
  if (!session) return null;
  const {csrfToken,expiresAt,...safe}=session;
  return {...safe,csrfToken,expiresAt:new Date(expiresAt).toISOString()};
}
export function startSessionCleanup() {
  const timer=setInterval(()=>db.prepare("DELETE FROM sessions WHERE expires_at < ?").run(Date.now()),60*60*1000);
  timer.unref();
}
