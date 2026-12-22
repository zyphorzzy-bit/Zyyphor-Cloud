document.getElementById("year").textContent = new Date().getFullYear();
const planNames = { free: "free", bronze: "bronze", silver: "silver", gold: "gold", diamond: "diamond" };
fetch("/api/plans").then(async response => {
 if (!response.ok) throw new Error("plans");
 return response.json();
}).then(({plans}) => {
 const root = document.getElementById("plans");
 root.replaceChildren();
 for (const plan of plans) {
  const card = document.createElement("article");
  card.className = "plan";
  const name = document.createElement("div");
  name.className = "eyebrow";
  name.textContent = t(planNames[plan.id] || plan.name);
  const price = document.createElement("h3");
  const lang = document.documentElement.lang === "en" ? "en-US" : "pt-BR";
  price.textContent = new Intl.NumberFormat(lang, {style:"currency",currency:"BRL"}).format(plan.price) + (plan.price ? t("per_month") : "");
  const limit = document.createElement("p");
  limit.textContent = t("project_limit").replace("{count}", plan.projectLimit);
  const link = document.createElement("a");
  link.className = "btn";
  link.href = "/app.html";
  link.textContent = t("get_started");
  card.append(name,price,limit,link);
  root.append(card);
 }
}).catch(() => { document.getElementById("plans").textContent = t("cannot_load_plans"); });