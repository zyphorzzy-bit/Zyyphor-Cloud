document.getElementById("year").textContent = new Date().getFullYear();
fetch("/api/plans").then(r=>r.json()).then(({plans})=>{
 const root=document.getElementById("plans");
 root.innerHTML=plans.map(p=>'<article class="plan"><div class="eyebrow">'+p.name+'</div><h3>R$ '+p.price.toFixed(2).replace(".",",")+(p.price?"/mês":"")+'</h3><p>'+p.projectLimit+' projetos cadastrados</p><a class="btn" href="/app.html">Começar</a></article>').join("");
}).catch(()=>document.getElementById("plans").textContent="Não foi possível carregar os planos.");
