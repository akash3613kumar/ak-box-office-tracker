
// AK BOX OFFICE TRACKER - DATA ENGINE V2

const SUPABASE_URL = "https://kghsijbypthiranlwefm.supabase.co";
const SUPABASE_KEY = "sb_publishable_GtgvGoIgNzVfAwrgNlRNKQ_AWeHcGOj";

let db = { movies: [], reports: [] };
let client;

const $ = id => document.getElementById(id);

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;",
    '"': "&quot;", "'": "&#39;"
  }[c]));
}

function money(value) {
  return value == null ? "—" : "₹" + Number(value).toFixed(2) + " Cr";
}

function dateSort(a, b) {
  return String(b.collection_date || "")
    .localeCompare(String(a.collection_date || ""));
}

async function loadSupabase() {
  if (window.supabase) return;

  const script = document.createElement("script");
  script.src = "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2";

  await new Promise((resolve, reject) => {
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

    createDetailsWindow();
    await refreshData();
    setupEvents();

    client.channel("ak-box-office-live")
      .on("postgres_changes", {
        event: "*", schema: "public", table: "movies"
      }, refreshData)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "collection_reports"
      }, refreshData)
      .subscribe();

  } catch (error) {
    console.error(error);
    alert("Connection error: " + error.message);
  }
}

async function refreshData() {
  const [movies, reports] = await Promise.all([
    client.from("movies").select("*")
      .order("created_at", { ascending: false }),

    client.from("collection_reports").select("*")
      .order("collection_date", { ascending: false })
  ]);

  if (movies.error) throw movies.error;
  if (reports.error) throw reports.error;

  db.movies = movies.data || [];
  db.reports = reports.data || [];

  render();
}

function reportsFor(movieId) {
  return db.reports
    .filter(r => r.movie_id === movieId)
    .sort(dateSort);
}

// One latest report per movie for dashboard totals.
// Never add all daily reports or combine multiple sources.
function latestReport(movieId) {
  return reportsFor(movieId)[0] || {};
}

function render() {
  $("movieCount").textContent = db.movies.length;

  let indiaTotal = 0;
  let worldTotal = 0;
  let lastDate = "";

  db.movies.forEach(movie => {
    const report = latestReport(movie.id);

    indiaTotal += Number(report.india_net_cr || 0);
    worldTotal += Number(report.worldwide_gross_cr || 0);

    if (report.collection_date > lastDate) {
      lastDate = report.collection_date;
    }
  });

  $("indiaTotal").textContent = money(indiaTotal);
  $("worldTotal").textContent = money(worldTotal);
  $("lastUpdated").textContent = lastDate || "—";

  const search = ($("search").value || "").toLowerCase();
  const industry = $("industry").value;
  const sort = $("sort").value;

  let movies = db.movies.filter(movie =>
    String(movie.title || "").toLowerCase().includes(search) &&
    (industry === "all" || movie.industry === industry)
  );

  movies.sort((a, b) => {
    const ra = latestReport(a.id);
    const rb = latestReport(b.id);

    if (sort === "title") {
      return a.title.localeCompare(b.title);
    }

    if (sort === "india") {
      return Number(rb.india_net_cr || 0) -
             Number(ra.india_net_cr || 0);
    }

    if (sort === "world") {
      return Number(rb.worldwide_gross_cr || 0) -
             Number(ra.worldwide_gross_cr || 0);
    }

    return dateSort(ra, rb);
  });

  $("movieGrid").innerHTML = movies.length
    ? movies.map(movie => {
        const report = latestReport(movie.id);
        const poster = movie.poster_url;

        return `
          <article class="movie-card"
            data-movie-id="${escapeHTML(movie.id)}"
            style="cursor:pointer">

            <div class="movie-poster"
              style="${poster
                ? `background-image:url('${escapeHTML(poster)}')`
                : ""}">
              ${poster ? "" : escapeHTML(movie.title)}
            </div>

            <div class="movie-info">
              <h3>${escapeHTML(movie.title)}</h3>
              <span class="tag">
                ${escapeHTML(movie.industry || "Cinema")}
              </span>

              <div class="figures">
                <div>
                  <small>India Net</small>
                  <b>${money(report.india_net_cr)}</b>
                </div>
                <div>
                  <small>Worldwide Gross</small>
                  <b>${money(report.worldwide_gross_cr)}</b>
                </div>
              </div>

              <div class="reports">
                Latest report: ${escapeHTML(report.collection_date || "No report")}
                <br>
                Source: ${escapeHTML(report.source_name || "Not available")}
              </div>
            </div>
          </article>`;
      }).join("")
    : '<div class="empty">No movies found.</div>';

  $("reportMovie").innerHTML = db.movies.map(movie =>
    `<option value="${escapeHTML(movie.id)}">
      ${escapeHTML(movie.title)}
    </option>`
  ).join("");
}

// Movie details popup
function createDetailsWindow() {
  if ($("movieDetails")) return;

  const modal = document.createElement("div");
  modal.id = "movieDetails";
  modal.className = "modal hidden";

  modal.innerHTML = `
    <div class="modal-card" style="width:min(850px,100%)">
      <div class="modal-head">
        <h2 id="detailTitle">Movie details</h2>
        <button id="closeDetails" class="close">✕</button>
      </div>
      <div id="detailContent"></div>
    </div>
  `;

  document.body.appendChild(modal);

  $("closeDetails").onclick = () =>
    modal.classList.add("hidden");

  modal.onclick = event => {
    if (event.target === modal) {
      modal.classList.add("hidden");
    }
  };
}

function openMovieDetails(movieId) {
  const movie = db.movies.find(m => m.id === movieId);
  if (!movie) return;

  const reports = reportsFor(movieId);
  const latest = reports[0] || {};

  $("detailTitle").textContent = movie.title;

  const poster = movie.poster_url
    ? `<img src="${escapeHTML(movie.poster_url)}"
        alt="${escapeHTML(movie.title)}"
        style="width:150px;max-height:220px;object-fit:cover;border-radius:8px"
        onerror="this.style.display='none'">`
    : "";

  const reportRows = reports.map(r => `
    <tr>
      <td>${escapeHTML(r.collection_date || "—")}</td>
      <td>${escapeHTML(r.day_number ?? "—")}</td>
      <td>${money(r.india_net_cr)}</td>
      <td>${money(r.india_gross_cr)}</td>
      <td>${money(r.overseas_gross_cr)}</td>
      <td>${money(r.worldwide_gross_cr)}</td>
      <td>${escapeHTML(r.source_name || "—")}
        <br>${escapeHTML(r.report_status || "Reported")}
        ${r.source_url
          ? `<br><a href="${escapeHTML(r.source_url)}"
              target="_blank" rel="noopener">Source</a>`
          : ""}
      </td>
    </tr>
  `).join("");

  $("detailContent").innerHTML = `
    <div style="display:flex;gap:20px;flex-wrap:wrap;margin:20px 0">
      ${poster}
      <div>
        <p>${escapeHTML(movie.industry || "Cinema")}</p>
        <p>Release date: ${escapeHTML(movie.release_date || "—")}</p>
        <p>Latest report: ${escapeHTML(latest.collection_date || "—")}</p>
        <p>Source: ${escapeHTML(latest.source_name || "—")}</p>
      </div>
    </div>

    <h3>Latest reported figures</h3>
    <div class="figures">
      <div><small>India Net</small><b>${money(latest.india_net_cr)}</b></div>
      <div><small>India Gross</small><b>${money(latest.india_gross_cr)}</b></div>
      <div><small>Overseas Gross</small><b>${money(latest.overseas_gross_cr)}</b></div>
      <div><small>Worldwide Gross</small><b>${money(latest.worldwide_gross_cr)}</b></div>
    </div>

    <h3 style="margin-top:25px">Day-wise collection & source history</h3>
    <p style="color:#9aa5b5;font-size:12px">
      Each source report is shown separately. Daily figures are not added
      together or presented as lifetime totals.
    </p>

    <div style="overflow-x:auto">
      <table style="width:100%;border-collapse:collapse;font-size:12px">
        <thead>
          <tr>
            <th>Date</th><th>Day</th><th>India Net</th>
            <th>India Gross</th><th>Overseas</th>
            <th>Worldwide</th><th>Source / Status</th>
          </tr>
        </thead>
        <tbody>
          ${reportRows || '<tr><td colspan="7">No reports available.</td></tr>'}
        </tbody>
      </table>
    </div>
  `;

  $("movieDetails").classList.remove("hidden");
}

function setupEvents() {
  $("adminBtn").onclick = () =>
    $("adminModal").classList.remove("hidden");

  $("closeAdmin").onclick = () =>
    $("adminModal").classList.add("hidden");

  $("movieGrid").onclick = event => {
    const card = event.target.closest("[data-movie-id]");
    if (card) openMovieDetails(card.dataset.movieId);
  };

  document.querySelectorAll(".tab").forEach(tab => {
    tab.onclick = () => {
      document.querySelectorAll(".tab")
        .forEach(t => t.classList.remove("active"));

      document.querySelectorAll(".panel")
        .forEach(p => p.classList.add("hidden"));

      tab.classList.add("active");
      $(tab.dataset.tab).classList.remove("hidden");
    };
  });

  ["search", "industry", "sort"].forEach(id => {
    $(id).addEventListener("input", render);
    $(id).addEventListener("change", render);
  });

  $("movieForm").onsubmit = async event => {
    event.preventDefault();

    const form = new FormData(event.target);
    const year = form.get("year");

    const { error } = await client.from("movies").insert({
      title: form.get("title").trim(),
      industry: form.get("industry"),
      release_date: year ? `${year}-01-01` : null,
      poster_url: form.get("poster") || null
    });

    if (error) return alert(error.message);

    event.target.reset();
    await refreshData();
    alert("Movie saved!");
  };

  $("reportForm").onsubmit = async event => {
    event.preventDefault();

    const form = new FormData(event.target);
    const type = form.get("type");
    const amount = Number(form.get("amount"));

    if (form.get("currency") !== "INR") {
      return alert("Please enter amounts in INR crore.");
    }

    if (!Number.isFinite(amount) || amount < 0) {
      return alert("Enter a valid collection amount.");
    }

    const report = {
      movie_id: form.get("movieId"),
      collection_date: form.get("date"),
      source_name: form.get("source"),
      source_url: form.get("url") || null,
      report_status: form.get("status") || "Reported",
      india_net_cr: 0,
      india_gross_cr: 0,
      overseas_gross_cr: 0,
      worldwide_gross_cr: 0
    };

    if (type === "India Net") report.india_net_cr = amount;
    if (type === "India Gross" || type === "Domestic Gross") {
      report.india_gross_cr = amount;
    }
    if (type === "International Gross") {
      report.overseas_gross_cr = amount;
    }
    if (type === "Worldwide Gross") {
      report.worldwide_gross_cr = amount;
    }

    const { error } = await client
      .from("collection_reports")
      .insert(report);

    if (error) return alert(error.message);

    event.target.reset();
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
