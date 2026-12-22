document.getElementById("year").textContent = new Date().getFullYear();

const fallbackPlans = [
  {id:"free",name:"Free",price:0,projectLimit:1},
  {id:"bronze",name:"Bronze",price:7.9,projectLimit:5},
  {id:"silver",name:"Prata",price:12.9,projectLimit:15},
  {id:"gold",name:"Ouro",price:19.9,projectLimit:30},
  {id:"diamond",name:"Diamante",price:29.9,projectLimit:60}
];

function renderPlans(plans) {
  const root = document.getElementById("plans");
  if (!root) return;
  root.replaceChildren();
  for (const plan of plans) {
    const card = document.createElement("article");
    card.className = "plan";
    if (plan.id === "gold") card.classList.add("featured-plan");

    const name = document.createElement("div");
    name.className = "eyebrow";
    name.textContent = t(plan.id) || plan.name;

    const price = document.createElement("h3");
    const lang = document.documentElement.lang === "en" ? "en-US" : "pt-BR";
    price.textContent = new Intl.NumberFormat(lang, {style:"currency",currency:"BRL"}).format(Number(plan.price) || 0) + (plan.price ? t("per_month") : "");

    const limit = document.createElement("p");
    limit.textContent = t("project_limit").replace("{count}", plan.projectLimit);

    const link = document.createElement("a");
    link.className = "btn";
    link.href = "./app.html";
    link.textContent = t("get_started");

    card.append(name, price, limit, link);
    root.append(card);
  }
}

fetch("./api/plans", {headers:{"Accept":"application/json"}})
  .then(response => {
    if (!response.ok) throw new Error("API indisponível");
    return response.json();
  })
  .then(data => renderPlans(Array.isArray(data.plans) ? data.plans : fallbackPlans))
  .catch(() => renderPlans(fallbackPlans));

document.addEventListener("zyphor-language-change", () => {
  renderPlans(fallbackPlans);
});