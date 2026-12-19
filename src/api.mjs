let csrfToken="";

export async function apiRequest(path,{method="GET",body,headers={},csrf=true}={}){
  const requestHeaders={Accept:"application/json",...headers};
  if(body!==undefined){requestHeaders["Content-Type"]="application/json";}
  if(csrf&&method!=="GET")requestHeaders["X-CSRF-Token"]=csrfToken;
  const response=await fetch(path,{method,headers:requestHeaders,credentials:"same-origin",cache:"no-store",body:body===undefined?undefined:JSON.stringify(body)});
  if(response.status===204)return null;
  const payload=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(payload.error||`Request failed (${response.status}).`);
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
