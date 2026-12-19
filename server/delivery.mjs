import { Buffer } from "node:buffer";

export function deliveryConfiguration(){return {sms:Boolean(process.env.TWILIO_ACCOUNT_SID&&process.env.TWILIO_AUTH_TOKEN&&process.env.TWILIO_FROM_NUMBER),whatsapp:Boolean(process.env.TWILIO_ACCOUNT_SID&&process.env.TWILIO_AUTH_TOKEN&&process.env.TWILIO_WHATSAPP_FROM),email:Boolean(process.env.RESEND_API_KEY&&process.env.RESEND_FROM_EMAIL)};}
function e164(phone){const digits=String(phone||"").replace(/\D/g,"");if(digits.startsWith("254"))return `+${digits}`;if(digits.startsWith("0"))return `+254${digits.slice(1)}`;if(digits.length===9)return `+254${digits}`;throw Object.assign(new Error("Customer phone number is not valid."),{status:400});}
export async function deliverMessage({channel,phone,email,message}){
 const content=String(message||"").trim();if(!content||content.length>1600)throw Object.assign(new Error("Message must contain 1–1,600 characters."),{status:400});
 if(channel==="sms"||channel==="whatsapp"){
  const {TWILIO_ACCOUNT_SID:sid,TWILIO_AUTH_TOKEN:token}=process.env;const from=channel==="whatsapp"?process.env.TWILIO_WHATSAPP_FROM:process.env.TWILIO_FROM_NUMBER;if(!sid||!token||!from)throw Object.assign(new Error(`${channel} delivery is not configured.`),{status:503});
  const to=e164(phone);const form=new URLSearchParams({To:channel==="whatsapp"?`whatsapp:${to}`:to,From:channel==="whatsapp"?(from.startsWith("whatsapp:")?from:`whatsapp:${from}`):from,Body:content});const response=await fetch(`https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,{method:"POST",headers:{Authorization:`Basic ${Buffer.from(`${sid}:${token}`).toString("base64")}`,"Content-Type":"application/x-www-form-urlencoded"},body:form,signal:AbortSignal.timeout(15000)});const result=await response.json().catch(()=>({}));if(!response.ok)throw Object.assign(new Error("Messaging provider rejected the delivery."),{status:502});return {provider:"twilio",providerId:result.sid||"",status:result.status||"queued"};
 }
 if(channel==="email"){
  const {RESEND_API_KEY:key,RESEND_FROM_EMAIL:from}=process.env;if(!key||!from)throw Object.assign(new Error("Email delivery is not configured."),{status:503});if(!email)throw Object.assign(new Error("Customer account email is not available."),{status:400});const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json"},body:JSON.stringify({from,to:[email],subject:"Insurance claim or policy update",text:content}),signal:AbortSignal.timeout(15000)});const result=await response.json().catch(()=>({}));if(!response.ok)throw Object.assign(new Error("Email provider rejected the delivery."),{status:502});return {provider:"resend",providerId:result.id||"",status:"sent"};
 }
 throw Object.assign(new Error("Unsupported delivery channel."),{status:400});
}
