let csrfToken="";

function responseError(payload,status,path){
  if(path==="/api/health"&&status===404)return "The claims backend is not connected to this site. The /api/health route is returning 404; deploy the Node.js backend and connect its API routes.";
  const detail=payload?.error;
  const message=[detail,payload?.message,detail?.message,detail?.detail,detail?.error].find(value=>typeof value==="string"&&value.trim());
  if(message)return message;
  if(status===404&&path.startsWith("/api/"))return "The claims API route is missing. Connect the Node.js backend and route /api requests to it.";
  if(status>=500)return "The claims server could not complete the request. Please try again shortly.";
  return `Request failed (${status}).`;
}

export async function apiRequest(path,{method="GET",body,headers={},csrf=true}={}){
  const requestHeaders={Accept:"application/json",...headers};
  if(body!==undefined){requestHeaders["Content-Type"]="application/json";}
  if(csrf&&method!=="GET")requestHeaders["X-CSRF-Token"]=csrfToken;
  let response;
  try { response=await fetch(path,{method,headers:requestHeaders,credentials:"same-origin",cache:"no-store",body:body===undefined?undefined:JSON.stringify(body)}); }
  catch { throw new Error("The claims server could not be reached. Check the backend deployment and its /api route."); }
  if(response.status===204)return null;
  if(!response.headers.get("content-type")?.includes("application/json")){
    if(path.startsWith("/api/"))throw new Error("The claims API is missing from this deployment. Connect the Node.js backend and route /api requests to it.");
    throw new Error("The server returned an unexpected response. Please try again.");
  }
  const payload=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(responseError(payload,response.status,path));
  return payload;
}

export async function signIn(email,password){
  const result=await apiRequest("/api/auth/login",{method:"POST",body:{email,password},csrf:false});
  csrfToken=result.user.csrfToken;
  return result.user;
}
export async function signOut(){await apiRequest("/api/auth/logout",{method:"POST",body:{}});csrfToken="";}
export async function restoreSession(){
  const result=await apiRequest("/api/auth/me");
  if(!result.authenticated){csrfToken="";return null;}
  csrfToken=result.user.csrfToken;
  return result.user;
}
export async function switchAgent(profileId){
  const result=await apiRequest("/api/auth/act-as",{method:"POST",body:{profileId}});
  csrfToken=result.user.csrfToken;
  return result.user;
}
export function setCsrfToken(value){csrfToken=value||"";}
