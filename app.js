// AK Box Office Tracker
const SUPABASE_URL = "https://kghsijbypthiranlwefm.supabase.co";
const SUPABASE_KEY = "sb_publishable_GtgvGoIgNzVfAwrgNlRNKQ_AWeHcGOj";
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = id => document.getElementById(id);
const state = { movies: [], reports: [] };
const STATUS_RANK = { Official: 3, Reported: 2, Estimate: 1 };
const PAGES = ["dashboard", "movies", "movie", "method"];

// ---------- helpers ----------
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, c => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
}

function safeUrl(value) {
  const s = String(value || "").trim();
  return /^https?:\/\//i.test(s) ? s : "";
}

function cr(value) {
  if (value === null || value === undefined || value === "") return "—";
  return "₹" + Number(value).toLocaleString("en-IN", {
    minimumFractionDigits: 2, maximumFractionDigits: 2
  }) + " Cr";
}

function dateText(iso) {
  if (!iso) return "—";
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-IN", {
    day: "numeric", month: "short", year: "numeric"
  });
}

function setMsg(el, text, ok = false) {
  el.textContent = text;
  el.className = "msg " + (text ? (ok ? "ok" : "err") : "");
}

// ---------- data logic ----------
function reportsFor(movieId) {
  return state.reports
    .filter(r => r.movie_id === movieId)
    .sort((a, b) =>
      b.report_date.localeCompare(a.report_date) ||
      (STATUS_RANK[b.report_status] || 0) - (STATUS_RANK[a.report_status] || 0));
}

// Latest report for a movie, and the previous report from the same source
function summarize(movie) {
  const list = reportsFor(movie.id);
  const latest = list[0] || null;
  const prev = latest
    ? list.find(r => r.report_date < latest.report_date && r.source_name === latest.source_name)
    : null;
  return { movie, latest, prev, change: dayChange(latest, prev) };
}

// Percent change in day India net vs the previous report from the same source
function dayChange(cur, prev) {
  if (!cur || !prev || cur.day_india_net_cr == null || !prev.day_india_net_cr) return null;
  return ((cur.day_india_net_cr - prev.day_india_net_cr) / prev.day_india_net_cr) * 100;
}

function pctText(p) {
  if (p === null) return "—";
  return `${p >= 0 ? "▲" : "▼"} ${Math.abs(p).toFixed(1)}%`;
}

async function loadData() {
  const [movies, reports] = await Promise.all([
    sb.from("movies").select("*").order("title"),
    sb.from("collection_reports").select("*").order("report_date", { ascending: false })
  ]);
  if (movies.error) throw movies.error;
  if (reports.error) throw reports.error;
  state.movies = movies.data || [];
  state.reports = reports.data || [];
}

// ---------- rendering: dashboard ----------
function renderDashboard() {
  const rows = state.movies.map(summarize).filter(r => r.latest);

  const total = key => rows.reduce((t, r) => t + Number(r.latest[key] || 0), 0);
  $("statMovies").textContent = state.movies.length;
  $("statIndia").textContent = cr(total("india_net_cr"));
  $("statWorld").textContent = cr(total("worldwide_gross_cr"));

  const dates = rows.map(r => r.latest.report_date).sort();
  $("statUpdated").textContent = dates.length ? dateText(dates[dates.length - 1]) : "—";

  const movers = rows
    .filter(r => r.change !== null)
    .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))
    .slice(0, 5);

  rankList($("movers"), movers, r => `
    <span class="${r.change >= 0 ? "up" : "down"}">${pctText(r.change)}</span>`);

  topBy("india_net_cr", "topIndia");
  topBy("worldwide_gross_cr", "topWorld");
  topBy("overseas_gross_cr", "topOverseas");

  function topBy(field, elId) {
    const top = rows
      .filter(r => r.latest[field] != null)
      .sort((a, b) => b.latest[field] - a.latest[field])
      .slice(0, 5);
    rankList($(elId), top, r => `<b>${cr(r.latest[field])}</b>`);
  }
}

function rankList(el, items, valueHtml) {
  el.innerHTML = items.length
    ? items.map((r, i) => `
        <li>
          <a href="#movie/${esc(r.movie.id)}">
            <span class="pos">${i + 1}</span>
            <span class="name">${esc(r.movie.title)}</span>
            ${valueHtml(r)}
          </a>
        </li>`).join("")
    : `<li class="empty">No data yet</li>`;
}

// ---------- rendering: movies list ----------
function renderMovies() {
  const q = $("search").value.trim().toLowerCase();
  const industry = $("industry").value;
  const sort = $("sort").value;

  const rows = state.movies
    .map(summarize)
    .filter(r =>
      r.movie.title.toLowerCase().includes(q) &&
      (industry === "all" || r.movie.industry === industry));

  const field = sort === "india" ? "india_net_cr" : "worldwide_gross_cr";

  rows.sort((a, b) => {
    if (sort === "title") return a.movie.title.localeCompare(b.movie.title);
    if (sort === "recent") {
      return (b.latest?.report_date || "").localeCompare(a.latest?.report_date || "");
    }
    return Number(b.latest?.[field] ?? -1) - Number(a.latest?.[field] ?? -1);
  });

  $("movieGrid").innerHTML = rows.length
    ? rows.map(movieCard).join("")
    : `<p class="empty">No movies match your search.</p>`;
}

function movieCard({ movie, latest }) {
  const poster = safeUrl(movie.poster_url);
  const posterHtml = poster
    ? `<img class="poster-img" src="${esc(poster)}" alt="${esc(movie.title)}" loading="lazy" onerror="this.remove()">`
    : `<div class="poster-box">${esc(movie.title)}</div>`;

  return `
    <a class="card" href="#movie/${esc(movie.id)}">
      ${posterHtml}
      <div class="card-body">
        <h3>${esc(movie.title)}</h3>
        <span class="tag">${esc(movie.industry)}</span>
        <div class="figures">
          <div><small>India net</small><b>${cr(latest?.india_net_cr)}</b></div>
          <div><small>Worldwide</small><b>${cr(latest?.worldwide_gross_cr)}</b></div>
        </div>
        <div class="card-meta">
          ${latest
            ? `${dateText(latest.report_date)} · ${esc(latest.source_name)}`
            : "No reports yet"}
        </div>
      </div>
    </a>`;
}

// ---------- rendering: movie detail ----------
function renderMovieDetail(movieId) {
  const el = $("movieDetail");
  const movie = state.movies.find(m => m.id === movieId);

  if (!movie) {
    el.innerHTML = `<p class="empty">Movie not found. <a href="#movies">Back to movies</a></p>`;
    return;
  }

  const { latest } = summarize(movie);
  const list = reportsFor(movie.id);
  const poster = safeUrl(movie.poster_url);

  const rows = list.map(r => {
    const prev = list.find(x => x.report_date < r.report_date && x.source_name === r.source_name);
    const change = dayChange(r, prev);
    const cls = change === null ? "" : change >= 0 ? "up" : "down";
    const url = safeUrl(r.source_url);

    return `
      <tr>
        <td>${dateText(r.report_date)}</td>
        <td>${esc(r.day_number ?? "—")}</td>
        <td>${cr(r.day_india_net_cr)}</td>
        <td class="${cls}">${pctText(change)}</td>
        <td>${cr(r.india_net_cr)}</td>
        <td>${cr(r.india_gross_cr)}</td>
        <td>${cr(r.overseas_gross_cr)}</td>
        <td>${cr(r.worldwide_gross_cr)}</td>
        <td>${esc(r.source_name)} · ${esc(r.report_status)}
          ${url ? `· <a href="${esc(url)}" target="_blank" rel="noopener">Source</a>` : ""}
        </td>
      </tr>`;
  }).join("");

  el.innerHTML = `
    <div class="detail-head">
      ${poster ? `<img class="detail-poster" src="${esc(poster)}" alt="${esc(movie.title)}" onerror="this.remove()">` : ""}
      <div>
        <p class="eyebrow">${esc(movie.industry)}</p>
        <h1>${esc(movie.title)}</h1>
        <p>Release: ${dateText(movie.release_date)}</p>
        <p class="muted">
          ${latest
            ? `Latest report: ${dateText(latest.report_date)} · ${esc(latest.source_name)} (${esc(latest.report_status)})`
            : "No reports yet"}
        </p>
      </div>
    </div>

    <div class="stats">
      <article><span>India net (cumulative)</span><strong>${cr(latest?.india_net_cr)}</strong></article>
      <article><span>India gross (cumulative)</span><strong>${cr(latest?.india_gross_cr)}</strong></article>
      <article><span>Overseas gross (cumulative)</span><strong>${cr(latest?.overseas_gross_cr)}</strong></article>
      <article><span>Worldwide gross (cumulative)</span><strong>${cr(latest?.worldwide_gross_cr)}</strong></article>
    </div>

    <h2>Day-wise collections</h2>
    <p class="note">
      Each row is one source's report. Change compares day India net with that source's previous report.
      Figures from different sources are not added together.
    </p>

    <div class="table-wrap">
      ${list.length ? `
      <table>
        <thead>
          <tr>
            <th>Date</th><th>Day</th><th>Day India net</th><th>Change</th>
            <th>India net (cum.)</th><th>India gross (cum.)</th>
            <th>Overseas (cum.)</th><th>Worldwide (cum.)</th><th>Source</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>` : `<p class="empty">No reports have been added for this movie yet.</p>`}
    </div>
  `;
}

// ---------- rendering: admin ----------
function renderReportOptions() {
  $("reportMovie").innerHTML = state.movies
    .map(m => `<option value="${esc(m.id)}">${esc(m.title)}</option>`)
    .join("");
}

function renderAll() {
  renderDashboard();
  renderMovies();
  renderReportOptions();
  route();
}

// ---------- routing ----------
function route() {
  const [page, id] = (location.hash.slice(1) || "dashboard").split("/");
  const active = PAGES.includes(page) ? page : "dashboard";

  document.querySelectorAll(".page").forEach(s =>
    s.classList.toggle("active", s.dataset.page === active));

  document.querySelectorAll(".nav-link").forEach(a =>
    a.classList.toggle("active",
      a.dataset.page === active || (active === "movie" && a.dataset.page === "movies")));

  if (active === "movie") renderMovieDetail(id);
  window.scrollTo(0, 0);
}

// ---------- admin ----------
async function refreshAdminState() {
  const { data } = await sb.auth.getSession();
  const loggedIn = !!data.session;
  $("loginForm").classList.toggle("hidden", loggedIn);
  $("adminPanel").classList.toggle("hidden", !loggedIn);
}

function setupAdmin() {
  $("adminBtn").onclick = () => {
    $("adminModal").classList.remove("hidden");
    refreshAdminState();
  };
  $("closeAdmin").onclick = () => $("adminModal").classList.add("hidden");
  $("adminModal").onclick = e => {
    if (e.target.id === "adminModal") $("adminModal").classList.add("hidden");
  };

  document.querySelectorAll(".tab").forEach(tab => {
    tab.onclick = () => {
      document.querySelectorAll(".tab").forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      $("movieForm").classList.toggle("hidden", tab.dataset.tab !== "movieForm");
      $("reportForm").classList.toggle("hidden", tab.dataset.tab !== "reportForm");
    };
  });

  $("loginForm").onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const { error } = await sb.auth.signInWithPassword({
      email: f.get("email"),
      password: f.get("password")
    });
    if (error) return setMsg($("adminMsg"), error.message);
    e.target.reset();
    setMsg($("adminMsg"), "");
    refreshAdminState();
  };

  $("logoutBtn").onclick = async () => {
    await sb.auth.signOut();
    refreshAdminState();
  };

  $("movieForm").onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const { error } = await sb.from("movies").insert({
      title: f.get("title").trim(),
      industry: f.get("industry"),
      release_date: f.get("release_date") || null,
      poster_url: safeUrl(f.get("poster_url")) || null
    });
    if (error) return setMsg($("adminMsg"), error.message);
    e.target.reset();
    await reload("Movie saved.");
  };

  $("reportForm").onsubmit = async e => {
    e.preventDefault();
    const f = new FormData(e.target);
    const num = key => {
      const v = f.get(key);
      return v === "" || v === null ? null : Number(v);
    };

    const row = {
      movie_id: f.get("movie_id"),
      report_date: f.get("report_date"),
      day_number: num("day_number"),
      day_india_net_cr: num("day_india_net_cr"),
      india_net_cr: num("india_net_cr"),
      india_gross_cr: num("india_gross_cr"),
      overseas_gross_cr: num("overseas_gross_cr"),
      worldwide_gross_cr: num("worldwide_gross_cr"),
      source_name: f.get("source_name").trim(),
      source_url: safeUrl(f.get("source_url")) || null,
      report_status: f.get("report_status")
    };

    const hasFigure = ["day_india_net_cr", "india_net_cr", "india_gross_cr",
      "overseas_gross_cr", "worldwide_gross_cr"].some(k => row[k] !== null);
    if (!hasFigure) {
      return setMsg($("adminMsg"), "Enter at least one collection figure.");
    }

    const { error } = await sb.from("collection_reports").insert(row);
    if (error) {
      return setMsg($("adminMsg"), error.code === "23505"
        ? "A report for this movie, date and source already exists."
        : error.message);
    }
    e.target.reset();
    await reload("Report saved.");
  };
}

async function reload(message) {
  try {
    await loadData();
    renderAll();
    setMsg($("adminMsg"), message, true);
  } catch (err) {
    setMsg($("adminMsg"), err.message);
  }
}

// ---------- start ----------
async function init() {
  setupAdmin();
  window.addEventListener("hashchange", route);
  sb.auth.onAuthStateChange(() => refreshAdminState());

  ["search", "industry", "sort"].forEach(id => {
    $(id).addEventListener("input", renderMovies);
    $(id).addEventListener("change", renderMovies);
  });

  try {
    await loadData();
    renderAll();
  } catch (err) {
    console.error(err);
    setMsg($("globalMsg"), "Could not load data: " + err.message);
    route();
  }
}

init();
