declare function t(key: string): string;

type ApiOptions = RequestInit;
type ProjectRecord = { id: string; name: string; type: string; createdAt: string };
type CloudUser = { id: string; name: string; discordId: string; role: string; plan: string };

const $ = (s: string): HTMLElement => document.querySelector(s) as HTMLElement;
const authBox=$("#auth"),dashboard=$("#dashboard");
const PLAN_IDS=["free","bronze","silver","gold","diamond"];
const TYPE_KEYS={bot:"type_bot",website:"type_website",web_app:"web_application",android_app:"android_app",ios_app:"ios_app",desktop_app:"desktop_program"};
function message(selector: string, text: string): void {$(selector).textContent=text||""}
async function api<T = any>(url: string, options: ApiOptions = {}): Promise<T> {const response=await fetch(url,{...options,credentials:"same-origin",headers:{"Content-Type":"application/json",...(options.headers||{})}});const data=await response.json().catch(()=>({}));if(!response.ok)throw new Error(data.error||t("request_failed"));return data}
async function loadProjects(): Promise<void> {const {projects}=await api("/api/projects");const root=$("#projects");root.replaceChildren();if(!projects.length){root.textContent=t("no_projects");return}for(const p of projects){const row=document.createElement("div");row.className="project";const info=document.createElement("div");const name=document.createElement("b");name.textContent=p.name;const meta=document.createElement("small");const typeKey=TYPE_KEYS[p.type];meta.textContent=(typeKey?t(typeKey):p.type)+" · "+new Date(p.createdAt).toLocaleDateString(document.documentElement.lang==="en"?"en-US":"pt-BR");info.append(name,document.createElement("br"),meta);const del=document.createElement("button");del.className="btn danger";del.textContent=t("delete");del.onclick=async()=>{if(!confirm(t("confirm_delete")))return;try{await api("/api/projects/"+encodeURIComponent(p.id),{method:"DELETE"});await loadProjects()}catch(e){alert(e.message)}};row.append(info,del);root.append(row)}}
async function loadOwner(): Promise<void> {const data=await api("/api/owner/overview");const root=$("#ownerData");root.replaceChildren();const summary=document.createElement("p");summary.className="muted";summary.textContent=t("owner_summary").replace("{users}",data.users.length).replace("{projects}",data.projects).replace("{payments}",data.payments);root.append(summary);for(const user of data.users){const row=document.createElement("div");row.className="project";const info=document.createElement("div");const title=document.createElement("b");title.textContent=user.name+" · Discord "+user.discordId;const meta=document.createElement("small");meta.textContent=t("current_plan")+": "+t(user.plan)+" · "+(user.role==="owner"?t("owner_role"):t("user_role"));info.append(title,document.createElement("br"),meta);const controls=document.createElement("div");controls.style.display="flex";controls.style.gap="8px";const select=document.createElement("select");for(const plan of PLAN_IDS){const opt=document.createElement("option");opt.value=plan;opt.textContent=t(plan);opt.selected=plan===user.plan;select.append(opt)}const save=document.createElement("button");save.className="btn";save.textContent=t("save_plan");save.onclick=async()=>{save.disabled=true;try{await api("/api/owner/users/"+encodeURIComponent(user.id)+"/plan",{method:"PATCH",body:JSON.stringify({plan:select.value})});meta.textContent=t("current_plan")+": "+t(select.value)+" · "+(user.role==="owner"?t("owner_role"):t("user_role"));message("#projectMessage",t("plan_updated").replace("{user}",user.name))}catch(e){message("#projectMessage",e.message)}finally{save.disabled=false}};controls.append(select,save);row.append(info,controls);root.append(row)}}
async function showUser(user: CloudUser): Promise<void> {authBox.hidden=true;dashboard.hidden=false;$("#userName").textContent=user.name;($("#profileName") as HTMLInputElement).value=user.name;$("#userPlan").textContent=t("plan")+": "+t(user.plan);await loadProjects();if(user.role==="owner"){$("#ownerPanel").hidden=false;await loadOwner()}}
$("#logout").onclick=async()=>{try{await api("/api/auth/logout",{method:"POST"})}finally{dashboard.hidden=true;authBox.hidden=false;$("#ownerPanel").hidden=true;location.reload()}};
$("#profileForm").onsubmit=async e=>{e.preventDefault();const form=e.currentTarget as HTMLFormElement;try{const data=await api("/api/account/profile",{method:"PATCH",body:JSON.stringify({name:($("#profileName") as HTMLInputElement).value})});$("#userName").textContent=data.user.name;message("#profileMessage",t("profile_saved"))}catch(err){message("#profileMessage",err.message)}};
$("#projectForm").onsubmit=async e=>{e.preventDefault();const form=e.currentTarget as HTMLFormElement;const payload=Object.fromEntries(new FormData(form).entries());try{await api("/api/projects",{method:"POST",body:JSON.stringify(payload)});form.reset();message("#projectMessage",t("project_created"));await loadProjects()}catch(err){message("#projectMessage",err.message)}};
(async()=>{
  const params=new URLSearchParams(location.search);
  const loginLink=$("#discordLogin");
  const isGithubPages=location.hostname.endsWith("github.io");
  if(isGithubPages){
    message("#authMessage",t("backend_not_connected"));
    if(loginLink){loginLink.removeAttribute("href");loginLink.setAttribute("aria-disabled","true");loginLink.classList.add("disabled");}
    return;
  }
  if(params.get("login")==="discord_error")message("#authMessage",t("discord_login_error"));
  try{const {user}=await api("/api/auth/me");await showUser(user)}catch{authBox.hidden=false}
})();