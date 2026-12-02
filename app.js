
// AK BOX OFFICE TRACKER - SUPABASE VERSION

const SUPABASE_URL = "https://kghsijbypthiranlwefm.supabase.co/rest/v1/";
const SUPABASE_KEY = "sb_publishable_GtgvGoIgNzVfAwrgNlRNKQ_AWeHcGOj";

let db = { movies: [], reports: [] };
let client;

const $ = (id) => document.getElementById(id);

function loadSupabase() {
  return new Promise((resolve, reject) => {
    if (window.supabase) return resolve();

    const script = document.createElement("script");
    script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";
    script.onload = resolve;
    script.onerror = reject;
    document.head.appendChild(script);
  });
}

async function start() {
  try {
    await loadSupabase();

    client = window.supabase.createClient(
      SUPABASE_URL,
      SUPABASE_KEY
    );

    await refreshData();
    setupEvents();

    client.channel("ak-box-office-live")
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "movies"
      }, refreshData)
      .on("postgres_changes", {
        event: "*",
        schema: "public",
        table: "collection_reports"
      }, refreshData)
      .subscribe();

  } catch (error) {
    console.error(error);
    alert("Connection failed. Check your Supabase URL and key.");
  }
}

async function refreshData() {
  const [movies, reports] = await Promise.all([
    client.from("movies").select("*").order("created_at", { ascending: false }),
    client.from("collection_reports").select("*").order("collection_date", { ascending: false })
  ]);

  if (movies.error) throw movies.error;
  if (reports.error) throw reports.error;

  db.movies = movies.data || [];
  db.reports = reports.data || [];

  render();
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
  }[c]));
}

function latestReport(movieId) {
  return db.reports.find(r => r.movie_id === movieId) || {};
}

function render() {
  $("movieCount").textContent = db.movies.length;

  const india = db.reports.reduce(
    (sum, r) => sum + Number(r.india_net_cr || 0), 0
  );

  const worldwide = db.reports.reduce(
    (sum, r) => sum + Number(r.worldwide_gross_cr || 0), 0
  );

  $("indiaTotal").textContent = "₹" + india.toFixed(2) + " Cr";
  $("worldTotal").textContent = "₹" + worldwide.toFixed(2) + " Cr";

  $("lastUpdated").textContent = db.reports[0]
    ? db.reports[0].collection_date
    : "—";

  const search = ($("search").value || "").toLowerCase();
  const industry = $("industry").value;
  const sort = $("sort").value;

  let movies = db.movies.filter(m =>
    m.title.toLowerCase().includes(search) &&
    (industry === "all" || m.industry === industry)
  );

  movies.sort((a, b) => {
    const ra = latestReport(a.id);
    const rb = latestReport(b.id);

    if (sort === "title") return a.title.localeCompare(b.title);
    if (sort === "india") return Number(rb.india_net_cr || 0) - Number(ra.india_net_cr || 0);
    if (sort === "world") return Number(rb.worldwide_gross_cr || 0) - Number(ra.worldwide_gross_cr || 0);

    return new Date(b.created_at) - new Date(a.created_at);
  });

  $("movieGrid").innerHTML = movies.length
    ? movies.map(m => {
        const r = latestReport(m.id);
        return `
          <article class="movie-card">
            <img src="${escapeHTML(m.poster_url || "")}"
              alt="${escapeHTML(m.title)}"
              onerror="this.style.display='none'">
            <div class="movie-info">
              <h3>${escapeHTML(m.title)}</h3>
              <p>${escapeHTML(m.industry || "")}</p>
              <p>India Net: ₹${Number(r.india_net_cr || 0).toFixed(2)} Cr</p>
              <p>Worldwide: ₹${Number(r.worldwide_gross_cr || 0).toFixed(2)} Cr</p>
            </div>
          </article>`;
      }).join("")
    : '<div class="empty">No movies found. Open Admin to add a movie.</div>';

  $("reportMovie").innerHTML = db.movies.map(m =>
    `<option value="${escapeHTML(m.id)}">${escapeHTML(m.title)}</option>`
  ).join("");
}

function setupEvents() {
  $("adminBtn").onclick = () => $("adminModal").classList.remove("hidden");
  $("closeAdmin").onclick = () => $("adminModal").classList.add("hidden");

  document.querySelectorAll(".tab").forEach(tab => {
    tab.onclick = () => {
      document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
      document.querySelectorAll(".panel").forEach(p => p.classList.add("hidden"));
      tab.classList.add("active");
      $(tab.dataset.tab).classList.remove("hidden");
    };
  });

  ["search", "industry", "sort"].forEach(id => {
    $(id).addEventListener("input", render);
    $(id).addEventListener("change", render);
  });

  $("movieForm").onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const year = f.get("year");

    const { error } = await client.from("movies").insert({
      title: f.get("title").trim(),
      industry: f.get("industry"),
      release_date: year ? `${year}-01-01` : null,
      poster_url: f.get("poster") || null,
      language: null
    });

    if (error) return alert(error.message);

    e.target.reset();
    await refreshData();
    alert("Movie saved!");
  };

  $("reportForm").onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const type = f.get("type");
    const amount = Number(f.get("amount"));

    if (f.get("currency") !== "INR") {
      return alert("Please enter collection amounts in INR crore.");
    }

    const report = {
      movie_id: f.get("movieId"),
      collection_date: f.get("date"),
      source_name: f.get("source"),
      source_url: f.get("url") || null,
      india_net_cr: 0,
      india_gross_cr: 0,
      overseas_gross_cr: 0,
      worldwide_gross_cr: 0
    };

    if (type === "India Net") report.india_net_cr = amount;
    if (type === "India Gross" || type === "Domestic Gross") report.india_gross_cr = amount;
    if (type === "International Gross") report.overseas_gross_cr = amount;
    if (type === "Worldwide Gross") report.worldwide_gross_cr = amount;

    const { error } = await client.from("collection_reports").insert(report);

    if (error) return alert(error.message);

    e.target.reset();
    await refreshData();
    alert("Collection report saved!");
  };

  $("exportBtn").onclick = () => {
    const file = new Blob([JSON.stringify(db, null, 2)], {
      type: "application/json"
    });

    const link = document.createElement("a");
    link.href = URL.createObjectURL(file);
    link.download = "ak-box-office-backup.json";
    link.click();
    URL.revokeObjectURL(link.href);
  };
}

start();
