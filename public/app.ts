declare function t(key: string): string;
declare const supabase: any;
type ApiOptions = RequestInit;
type CloudUser = { id: string; name: string; discordId: string; role: string; plan: string };
let sb: any = null;
let accessToken = "";
const $ = (s: string): HTMLElement => document.querySelector(s) as HTMLElement;
const authBox=$("#auth"), dashboard=$("#dashboard");
const PLAN_IDS=["free","bronze","silver","gold","diamond"];
const TYPE_KEYS: Record<string,string>={bot:"type_bot",website:"type_website",web_app:"web_application",android_app:"android_app",ios_app:"ios_app",desktop_app:"desktop_program"};
function message(selector: string, value: string): void { $(selector).textContent=value||""; }
async function api<T=any>(url: string, options: ApiOptions = {}): Promise<T> {
  const headers: Record<string,string>={"Content-Type":"application/json",...(options.headers as Record<string,string>||{})};
  if(accessToken) headers.Authorization="Bearer "+accessToken;
  const response=await fetch(url,{...options,credentials:"same-origin",headers});
  const data=await response.json().catch(()=>({}));
  if(!response.ok) throw new Error(data.error||t("request_failed"));
  return data;
}
async function loadProjects(): Promise<void> {
 const {projects}=await api("/api/projects"); const root=$("#projects"); root.replaceChildren();
 if(!projects.length){root.textContent=t("no_projects");return;}
 for(const p of projects){const row=document.createElement("div");row.className="project";const info=document.createElement("div");const name=document.createElement("b");name.textContent=p.name;const meta=document.createElement("small");const key=TYPE_KEYS[p.type];meta.textContent=(key?t(key):p.type)+" · "+(p.runtime||"") ;info.append(name,document.createElement("br"),meta);const del=document.createElement("button");del.className="btn danger";del.textContent=t("delete");del.onclick=async()=>{if(!confirm(t("confirm_delete")))return;try{await api("/api/projects/"+encodeURIComponent(p.id),{method:"DELETE"});await loadProjects();}catch(e:any){alert(e.message);}};row.append(info,del);root.append(row);}
}
async function loadOwner(): Promise<void> {
 const data=await api("/api/owner/overview");const root=$("#ownerData");root.replaceChildren();const summary=document.createElement("p");summary.className="muted";summary.textContent=t("owner_summary").replace("{users}",data.users.length).replace("{projects}",data.projects).replace("{payments}",data.payments);root.append(summary);
 for(const user of data.users){const row=document.createElement("div");row.className="project";const info=document.createElement("div");const title=document.createElement("b");title.textContent=user.name+" · Discord "+user.discordId;const meta=document.createElement("small");meta.textContent=t("current_plan")+": "+t(user.plan)+" · "+(user.role==="owner"?t("owner_role"):t("user_role"));info.append(title,document.createElement("br"),meta);const controls=document.createElement("div");controls.style.display="flex";controls.style.gap="8px";const select=document.createElement("select");for(const plan of PLAN_IDS){const opt=document.createElement("option");opt.value=plan;opt.textContent=t(plan);opt.selected=plan===user.plan;select.append(opt);}const save=document.createElement("button");save.className="btn";save.textContent=t("save_plan");save.onclick=async()=>{save.disabled=true;try{await api("/api/owner/users/"+encodeURIComponent(user.id)+"/plan",{method:"PATCH",body:JSON.stringify({plan:select.value})});meta.textContent=t("current_plan")+": "+t(select.value)+" · "+(user.role==="owner"?t("owner_role"):t("user_role"));message("#projectMessage",t("plan_updated").replace("{user}",user.name));}catch(e:any){message("#projectMessage",e.message);}finally{save.disabled=false;}};controls.append(select,save);row.append(info,controls);root.append(row);}
}
async function showUser(user: CloudUser): Promise<void> {authBox.hidden=true;dashboard.hidden=false;$("#userName").textContent=user.name;($("#profileName") as HTMLInputElement).value=user.name;$("#userPlan").textContent=t("plan")+": "+t(user.plan);await loadProjects();if(user.role==="owner"){$("#ownerPanel").hidden=false;await loadOwner();}}
async function refreshSession(): Promise<void> {
 const {data}=await sb.auth.getSession();accessToken=data.session?.access_token||"";
 if(!accessToken){authBox.hidden=false;dashboard.hidden=true;return;}
 try{const result=await api<{user:CloudUser}>("/api/auth/me");await showUser(result.user);}catch(e:any){await sb.auth.signOut();accessToken="";authBox.hidden=false;dashboard.hidden=true;message("#authMessage",e.message);}
}
$("#discordLogin").addEventListener("click",async e=>{e.preventDefault();if(!sb){message("#authMessage","Supabase ainda não foi configurado.");return;}const {error}=await sb.auth.signInWithOAuth({provider:"discord",options:{redirectTo:location.origin+"/app.html"}});if(error)message("#authMessage",error.message);});
$("#logout").onclick=async()=>{if(sb)await sb.auth.signOut();accessToken="";dashboard.hidden=true;authBox.hidden=false;$("#ownerPanel").hidden=true;};
$("#profileForm").onsubmit=async e=>{e.preventDefault();try{const data=await api("/api/account/profile",{method:"PATCH",body:JSON.stringify({name:($("#profileName") as HTMLInputElement).value})});$("#userName").textContent=data.user.name;message("#profileMessage",t("profile_saved"));}catch(err:any){message("#profileMessage",err.message);}};
$("#projectForm").onsubmit=async e=>{e.preventDefault();const form=e.currentTarget as HTMLFormElement;const payload=Object.fromEntries(new FormData(form).entries());try{await api("/api/projects",{method:"POST",body:JSON.stringify(payload)});form.reset();message("#projectMessage",t("project_created"));await loadProjects();}catch(err:any){message("#projectMessage",err.message);}};
(async()=>{
 const config=await fetch("/api/auth/config").then(r=>r.json()).catch(()=>null);
 if(!config?.configured){message("#authMessage","Configure SUPABASE_URL e SUPABASE_ANON_KEY no servidor.");return;}
 sb=supabase.createClient(config.url,config.anonKey,{auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true}});
 await refreshSession();
 sb.auth.onAuthStateChange(async(_event: string,session: any)=>{accessToken=session?.access_token||"";if(accessToken)await refreshSession();});
})();
