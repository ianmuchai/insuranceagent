import { createServer } from "node:http";
import { createReadStream,existsSync,mkdirSync } from "node:fs";
import { extname,resolve,sep } from "node:path";
import { fileURLToPath } from "node:url";
import { db,ORG_ID,seedDatabase } from "./database.mjs";
import { clearSessionCookie,getSession,parseCookie,revokeSession,setSessionCookie,startSessionCleanup,SESSION_TTL_SECONDS } from "./auth.mjs";
import { handleApi } from "./api.mjs";
import { sendClaimToProvider } from "./integrations.mjs";
import { fail,json,notify,origin,publish } from "./api-common.mjs";
import { seedDemoAccounts } from "./demo-accounts.mjs";

const root=resolve(fileURLToPath(new URL("../",import.meta.url)));
const port=Number(process.env.PORT||3000);
const types={".html":"text/html; charset=utf-8",".mjs":"text/javascript; charset=utf-8",".js":"text/javascript; charset=utf-8",".css":"text/css; charset=utf-8",".svg":"image/svg+xml",".png":"image/png",".pdf":"application/pdf",".webmanifest":"application/manifest+json"};
seedDatabase();
await seedDemoAccounts();
startSessionCleanup();
function schedulePolicyNotifications(){
  const today=new Date().toISOString().slice(0,10);
  const rows=db.prepare("SELECT p.id,p.type,p.insurer,p.next_renewal,c.id AS customer_id,c.name,c.agent_id FROM policies p JOIN customers c ON c.organization_id=p.organization_id AND c.id=p.customer_id WHERE p.organization_id=? AND p.status='Active'").all(ORG_ID);
  for(const policy of rows){const days=Math.floor((Date.parse(`${policy.next_renewal}T00:00:00Z`)-Date.parse(`${today}T00:00:00Z`))/86400000);if(days>30)continue;const due=days<0?`expired ${Math.abs(days)} days ago`:days===0?"renews today":`renews in ${days} days`;const detail=`${policy.type} policy with ${policy.insurer} ${due}.`;
    const prior=db.prepare("SELECT 1 FROM notifications WHERE organization_id=? AND event_type='policy.renewal' AND related_id=?").get(ORG_ID,`${policy.id}:${policy.next_renewal}`);
    if(!prior){notify(ORG_ID,{audience:"agent",type:"policy.renewal",title:`${policy.name} renewal due`,detail,relatedId:`${policy.id}:${policy.next_renewal}`});publish(ORG_ID,policy.customer_id,{type:"notification.created",customerId:policy.customer_id});}
    const owner=db.prepare("SELECT id FROM users WHERE organization_id=? AND role='customer' AND profile_id=? AND is_active=1").get(ORG_ID,policy.customer_id);
    if(owner&&!db.prepare("SELECT 1 FROM notifications WHERE organization_id=? AND user_id=? AND event_type='customer.policy.renewal' AND related_id=?").get(ORG_ID,owner.id,`customer:${policy.id}:${policy.next_renewal}`)){notify(ORG_ID,{userId:owner.id,audience:"customer",type:"customer.policy.renewal",title:"Policy renewal reminder",detail,relatedId:`customer:${policy.id}:${policy.next_renewal}`});publish(ORG_ID,policy.customer_id,{type:"notification.created",customerId:policy.customer_id});}
  }
}
schedulePolicyNotifications();
const allowed=new Set(["/index.html","/src/app.mjs","/src/api.mjs","/src/insuranceCore.mjs","/src/styles.css","/manifest.webmanifest","/sw.js","/app-icon.svg","/app-icon-192.png","/app-icon-512.png","/Project Updates.pdf","/assets/login-scene-coast.svg","/assets/login-scene-road.svg","/assets/login-scene-office.svg","/assets/login-office-reference.png","/assets/login-hero-advisor.jpg","/assets/login-hero-welcome.jpg","/assets/login-hero-consultation.jpg","/assets/login-hero-team.jpg"]);
function securityHeaders(res){res.setHeader("X-Content-Type-Options","nosniff");res.setHeader("Referrer-Policy","strict-origin-when-cross-origin");res.setHeader("X-Frame-Options","DENY");res.setHeader("X-Permitted-Cross-Domain-Policies","none");res.setHeader("Cross-Origin-Opener-Policy","same-origin");res.setHeader("Cross-Origin-Resource-Policy","same-origin");res.setHeader("Permissions-Policy","camera=(), microphone=(), geolocation=()");if(process.env.NODE_ENV==="production")res.setHeader("Strict-Transport-Security","max-age=31536000; includeSubDomains");res.setHeader("Content-Security-Policy","default-src 'self'; script-src 'self' https://cdn.jsdelivr.net; style-src 'self'; img-src 'self' data: https://images.unsplash.com; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'");}
async function serve(req,res,url){let path=decodeURIComponent(url.pathname);if(path==="/")path="/index.html";if(!allowed.has(path))return json(res,404,{error:"Not found."});const full=resolve(root,`.${path}`);if(!full.startsWith(root+sep)||!existsSync(full))return json(res,404,{error:"Not found."});securityHeaders(res);res.setHeader("Content-Type",types[extname(full)]||"application/octet-stream");res.setHeader("Cache-Control",path==="/index.html"?"no-cache":"public, max-age=300");if(req.method==="HEAD"){res.end();return;}createReadStream(full).pipe(res);}
const server=createServer(async(req,res)=>{
  securityHeaders(res);
  try{
    const url=new URL(req.url,"http://localhost");
    if(url.pathname.startsWith("/api/")){
      origin(req);
      const s=getSession(parseCookie(req.headers.cookie));
      if(s)setSessionCookie(res,parseCookie(req.headers.cookie),SESSION_TTL_SECONDS);
      try { if(req.method==="OPTIONS"){res.writeHead(204,{"Access-Control-Allow-Methods":"GET,POST,PATCH,OPTIONS","Access-Control-Allow-Headers":"Content-Type,X-CSRF-Token","Access-Control-Allow-Credentials":"true","Access-Control-Max-Age":"600"});return res.end();} return await handleApi(req,res,url,s); }
      catch(error){if(error.status===401&&url.pathname!=="/api/auth/login")clearSessionCookie(res);throw error;}
    }
    if(!["GET","HEAD"].includes(req.method))fail(405,"Method not allowed.");
    return await serve(req,res,url);
  }catch(error){const code=error.status||500;if(code>=500)console.error("Request failed",error);if(!res.headersSent)json(res,code,{error:code>=500?"The request could not be completed.":error.message});else res.end();}
});

const outbox=setInterval(()=>{
  const rows=db.prepare("SELECT * FROM integration_outbox WHERE delivered_at IS NULL AND attempt_count<8 AND next_attempt_at<=? ORDER BY created_at LIMIT 10").all(Date.now());
  for(const item of rows){(async()=>{try{await sendClaimToProvider(item.provider,JSON.parse(item.payload_json),item.id);db.prepare("UPDATE integration_outbox SET delivered_at=?,last_error=NULL WHERE id=?").run(new Date().toISOString(),item.id);}catch(error){const attempt=item.attempt_count+1,delay=Math.min(3600000,30000*2**attempt);db.prepare("UPDATE integration_outbox SET attempt_count=?,next_attempt_at=?,last_error=? WHERE id=?").run(attempt,Date.now()+delay,String(error.message).slice(0,240),item.id);}})();}
},30000);outbox.unref();
const reminders=setInterval(schedulePolicyNotifications,60*60*1000);reminders.unref();
server.listen(port,process.env.HOST||"0.0.0.0",()=>console.log(`BizYako application and API listening on port ${port}`));
for(const signal of ["SIGINT","SIGTERM"])process.on(signal,()=>{clearInterval(outbox);clearInterval(reminders);server.close(()=>{db.close();process.exit(0);});});
