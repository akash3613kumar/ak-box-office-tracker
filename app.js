const KEY="akbo_tracker_v1";
let db=load();
function load(){try{return JSON.parse(localStorage.getItem(KEY))||{movies:[],reports:[]}}catch{return{movies:[],reports:[]}}}
function save(){localStorage.setItem(KEY,JSON.stringify(db));render()}
function esc(s=""){return String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function money(n,c){if(n==null||n==="")return "—";return (c==="USD"?"$":"₹")+Number(n).toLocaleString("en-IN",{maximumFractionDigits:2})+(c==="USD"?"":"")}
function total(movieId,type,currency){return db.reports.filter(r=>r.movieId===movieId&&r.type===type&&r.currency===currency).reduce((s,r)=>s+Number(r.amount),0)}
function latest(movieId){return db.reports.filter(r=>r.movieId===movieId).sort((a,b)=>b.date.localeCompare(a.date))[0]}
function render(){
 const q=(document.querySelector("#search")?.value||"").toLowerCase(),ind=document.querySelector("#industry")?.value||"all",sort=document.querySelector("#sort")?.value||"recent";
 let list=db.movies.filter(m=>(m.title||"").toLowerCase().includes(q)&&(ind==="all"||m.industry===ind));
 list.sort((a,b)=>{if(sort==="title")return a.title.localeCompare(b.title);if(sort==="world")return total(b.id,"Worldwide Gross","INR")-total(a.id,"Worldwide Gross","INR");if(sort==="india")return total(b.id,"India Net","INR")-total(a.id,"India Net","INR");return (latest(b.id)?.date||"").localeCompare(latest(a.id)?.date||"")});
 document.querySelector("#movieCount").textContent=db.movies.length;
 const inr=db.reports.filter(r=>r.type==="India Net"&&r.currency==="INR").reduce((s,r)=>s+Number(r.amount),0);
 const world=db.reports.filter(r=>r.type==="Worldwide Gross"&&r.currency==="INR").reduce((s,r)=>s+Number(r.amount),0);
 document.querySelector("#indiaTotal").textContent=inr?money(inr,"INR"):"—";document.querySelector("#worldTotal").textContent=world?money(world,"INR"):"—";
 const dates=db.reports.map(r=>r.date).sort();document.querySelector("#lastUpdated").textContent=dates.length?dates[dates.length-1]:"—";
 const grid=document.querySelector("#movieGrid");
 if(!list.length){grid.innerHTML='<div class="empty">No matching movies. Open Admin to add a movie and its collection reports.</div>'}
 else grid.innerHTML=list.map(m=>{let w=total(m.id,"Worldwide Gross","INR"),i=total(m.id,"India Net","INR"),l=latest(m.id);return `<article class="movie-card"><div class="movie-poster" ${m.poster?`style="background-image:linear-gradient(0deg,#0008,#0001),url('${esc(m.poster)}')"`:""}>${m.poster?"":esc(m.title.slice(0,1).toUpperCase())}</div><div class="movie-info"><span class="tag">${esc(m.industry)} ${m.year?"· "+esc(m.year):""}</span><h3>${esc(m.title)}</h3><div class="figures"><div><small>India Net</small><b>${i?money(i,"INR"):"—"}</b></div><div><small>Worldwide Gross</small><b>${w?money(w,"INR"):"—"}</b></div></div><div class="reports">${l?`Latest report: ${esc(l.date)} · ${esc(l.source)}`:"No collection reports yet"}</div></div></article>`}).join("");
 const sel=document.querySelector("#reportMovie");if(sel)sel.innerHTML=db.movies.map(m=>`<option value="${esc(m.id)}">${esc(m.title)}</option>`).join("");
}
document.querySelectorAll(".filters input,.filters select").forEach(e=>e.addEventListener("input",render));
document.querySelector("#adminBtn").onclick=()=>document.querySelector("#adminModal").classList.remove("hidden");
document.querySelector("#closeAdmin").onclick=()=>document.querySelector("#adminModal").classList.add("hidden");
document.querySelector("#adminModal").addEventListener("click",e=>{if(e.target.id==="adminModal")e.currentTarget.classList.add("hidden")});
document.querySelectorAll(".tab").forEach(b=>b.onclick=()=>{document.querySelectorAll(".tab").forEach(x=>x.classList.toggle("active",x===b));document.querySelectorAll(".panel").forEach(p=>p.classList.toggle("hidden",p.id!==b.dataset.tab))});
document.querySelector("#movieForm").onsubmit=e=>{e.preventDefault();let f=new FormData(e.target);db.movies.push({id:crypto.randomUUID(),title:f.get("title").trim(),industry:f.get("industry"),year:f.get("year"),poster:f.get("poster"),meta:f.get("meta")});save();e.target.reset();document.querySelector('[data-tab="reportForm"]').click()};
document.querySelector("#reportForm").onsubmit=e=>{e.preventDefault();let f=new FormData(e.target);db.reports.push({id:crypto.randomUUID(),movieId:f.get("movieId"),date:f.get("date"),type:f.get("type"),amount:Number(f.get("amount")),currency:f.get("currency"),source:f.get("source").trim(),url:f.get("url"),status:f.get("status")});save();e.target.reset();alert("Collection report saved.")};
document.querySelector("#exportBtn").onclick=()=>{let blob=new Blob([JSON.stringify(db,null,2)],{type:"application/json"}),a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="ak-box-office-backup.json";a.click();URL.revokeObjectURL(a.href)};
document.querySelector("#importFile").onchange=async e=>{try{let obj=JSON.parse(await e.target.files[0].text());if(!Array.isArray(obj.movies)||!Array.isArray(obj.reports))throw Error();db=obj;save();alert("Backup imported.")}catch{alert("Invalid backup file.")}};
document.querySelector("#clearBtn").onclick=()=>{if(confirm("Delete all movies and reports stored in this browser?")){db={movies:[],reports:[]};save()}};
render();
