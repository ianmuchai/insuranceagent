import { createHmac, timingSafeEqual } from "node:crypto";

export const providerCatalog = [
  {id:"guidewire",name:"Guidewire ClaimCenter / InsuranceSuite",prefix:"GUIDEWIRE",category:"claims"},
  {id:"duck-creek",name:"Duck Creek Claims / Suite",prefix:"DUCK_CREEK",category:"claims"},
  {id:"sapiens",name:"Sapiens ClaimsPro",prefix:"SAPIENS",category:"claims"},
  {id:"servicenow",name:"ServiceNow Financial Services Operations",prefix:"SERVICENOW",category:"workflow"},
  {id:"snapsheet",name:"Snapsheet",prefix:"SNAPSHEET",category:"claims"},
  {id:"mitchell",name:"Mitchell International",prefix:"MITCHELL",category:"claims"},
  {id:"claimvantage",name:"ClaimVantage",prefix:"CLAIMVANTAGE",category:"claims"},
  {id:"trizetto",name:"TriZetto",prefix:"TRIZETTO",category:"claims"},
  {id:"origami-risk",name:"Origami Risk",prefix:"ORIGAMI_RISK",category:"risk"},
  {id:"gartner-peer-insights",name:"Gartner Peer Insights",prefix:"",category:"reference"},
];

export function integrationStatus() {
  return providerCatalog.map(provider=>{
    const base=provider.prefix ? process.env[`${provider.prefix}_BASE_URL`] : "";
    const token=provider.prefix ? process.env[`${provider.prefix}_API_TOKEN`] : "";
    const claimsPath=provider.prefix ? process.env[`${provider.prefix}_CLAIMS_PATH`] : "";
    return {id:provider.id,name:provider.name,category:provider.category,configured:Boolean(base && token && claimsPath),
      capabilities:provider.category==="reference"?["product_reference"]:["claim_outbound","signed_webhooks"],
      status:provider.category==="reference"?"reference_only":base&&token&&claimsPath?"configured":"awaiting_vendor_credentials_and_mapping"};
  });
}

export function verifyWebhookSignature(rawBody, signature, secret) {
  if(!secret || !signature) return false;
  const supplied=Buffer.from(signature.replace(/^sha256=/i,""),"hex");
  const expected=createHmac("sha256",secret).update(rawBody).digest();
  return supplied.length===expected.length && timingSafeEqual(supplied,expected);
}

export async function sendClaimToProvider(providerId, claim, deliveryId="") {
  const provider=providerCatalog.find(item=>item.id===providerId && item.category!=="reference");
  if(!provider) throw Object.assign(new Error("Unknown transactional provider."),{status:400});
  const base=process.env[`${provider.prefix}_BASE_URL`];
  const token=process.env[`${provider.prefix}_API_TOKEN`];
  const route=process.env[`${provider.prefix}_CLAIMS_PATH`];
  if(!base || !token || !route) throw new Error("Provider connection is not configured.");
  const url=new URL(base);
  if(!["https:","http:"].includes(url.protocol)||url.username||url.password) throw new Error("Provider base URL must be HTTP(S) without embedded credentials.");
  if(url.protocol!=="https:" && process.env.NODE_ENV==="production") throw new Error("Production provider URLs must use HTTPS.");
  if(!route.startsWith("/") || route.startsWith("//") || route.split("/").includes("..")) throw new Error("Provider claims path must be an absolute path on the configured host.");
  const headers={Authorization:`Bearer ${token}`,"Content-Type":"application/json",Accept:"application/json"};if(deliveryId)headers["Idempotency-Key"]=deliveryId;
  const response=await fetch(new URL(route,url),{method:"POST",headers,body:JSON.stringify({event:"claim.created",claim}),signal:AbortSignal.timeout(15000)});
  if(!response.ok) throw new Error(`Provider returned HTTP ${response.status}.`);
  return {status:response.status};
}
