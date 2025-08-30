const API_BASE = "https://starwars-databank-server.vercel.app/api/v1/characters/name/";
const resultsEl = document.getElementById("results");
const favsEl = document.getElementById("favs");
const resultCountEl = document.getElementById("resultCount");
const favCountEl = document.getElementById("favCount");
const cmpCountEl = document.getElementById("cmpCount");
const form = document.getElementById("searchForm");
const input = document.getElementById("q");
const typeaheadEl = document.getElementById("typeahead");
const toastEl = document.getElementById("toast");
const template = document.getElementById("cardTemplate");
const themeBtn = document.getElementById("themeBtn");
const helpBtn = document.getElementById("helpBtn");
const tabs = document.querySelectorAll(".tab");
const panels = { results: document.getElementById("resultsPanel"), favs: document.getElementById("favsPanel"), compare: document.getElementById("comparePanel") };
const clearCacheBtn = document.getElementById("clearCache");
const filtersWrap = document.getElementById("filters");
const filterChips = document.getElementById("filterChips");
const clearFiltersBtn = document.getElementById("clearFilters");

// Modal elements
const modal = document.getElementById("detailModal");
const modalClose = document.getElementById("modalClose");
const modalImg = document.getElementById("modalImg");
const modalFallback = document.getElementById("modalFallback");
const modalTitle = document.getElementById("modalTitle");
const modalDesc = document.getElementById("modalDesc");
const modalMeta = document.getElementById("modalMeta");
const modalFav = document.getElementById("modalFav");
const modalCompare = document.getElementById("modalCompare");
const modalMoreLike = document.getElementById("modalMoreLike");
const modalShare = document.getElementById("modalShare");

// Compare
const compareGrid = document.getElementById("compareGrid");

const FAVS_KEY = "bg:favs";
const CACHE_KEY = "bg:cache"; // session cache
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

// --- Analytics (stub) ---
const logEvent = (name, data = {}) => {
  // Replace with your endpoint if desired
  console.log("[analytics]", name, data);
};

// --- Utilities ---
const showToast = (msg) => {
  toastEl.textContent = msg;
  toastEl.classList.add("show");
  setTimeout(() => toastEl.classList.remove("show"), 2000);
};

const setLoading = (container = resultsEl, n = 3) => {
  container.innerHTML = "";
  for (let i = 0; i < n; i++) {
    const node = template.content.cloneNode(true);
    container.appendChild(node);
  }
};

const normalizeItems = (data) => Array.isArray(data) ? data : (data ? [data] : []);

const getFavs = () => JSON.parse(localStorage.getItem(FAVS_KEY) || "[]");
const setFavs = (arr) => {
  localStorage.setItem(FAVS_KEY, JSON.stringify(arr));
  favCountEl.textContent = String(arr.length);
  renderFavs();
};

const cacheGet = (q) => {
  const j = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "{}");
  const hit = j[q];
  if (!hit) return null;
  if (Date.now() - hit.t > CACHE_TTL_MS) { delete j[q]; sessionStorage.setItem(CACHE_KEY, JSON.stringify(j)); return null; }
  return hit.data;
};
const cacheSet = (q, data) => {
  const j = JSON.parse(sessionStorage.getItem(CACHE_KEY) || "{}");
  j[q] = { t: Date.now(), data };
  sessionStorage.setItem(CACHE_KEY, JSON.stringify(j));
};

// --- Fetch with client cache; SW adds stale-while-revalidate offline
const fetchCharacters = async (query) => {
  const key = query.trim();
  const cached = cacheGet(key);
  if (cached) return cached;

  const encoded = encodeURIComponent(key);
  const url = `${API_BASE}${encoded}`;
  try {
    const res = await fetch(url, { headers: { "Accept": "application/json" }});
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const items = normalizeItems(data);
    cacheSet(key, items);
    return items;
  } catch (err) {
    console.error(err);
    showToast("Connection failed. Working with any cached data…");
    const fallback = cacheGet(key) || [];
    return fallback;
  }
};

// --- Rendering ---
let currentItems = [];
let activeFilters = new Set();

const initials = (name="") => {
  const parts = name.split(/\s+/).filter(Boolean);
  return (parts[0]?.[0] || "?") + (parts[1]?.[0] || "");
};

const attachImageHandlers = (img, fallbackEl, skeleton) => {
  img.addEventListener("load", () => { img.style.opacity = "1"; skeleton?.remove(); fallbackEl.style.display="none"; });
  img.addEventListener("error", () => {
    skeleton?.remove();
    img.remove();
    fallbackEl.textContent = initials(img.alt || "");
    fallbackEl.style.display = "grid";
  });
};

const filterItems = () => {
  if (activeFilters.size === 0) return currentItems;
  return currentItems.filter(it => {
    const aff = (it.affiliations || []).map(String);
    const sp = it.species ? [String(it.species)] : [];
    const tags = new Set([...aff, ...sp]);
    return [...activeFilters].every(f => tags.has(f));
  });
};

const updateFiltersUI = () => {
  const pool = new Set();
  currentItems.forEach(it => {
    (it.affiliations || []).forEach(a => pool.add(String(a)));
    if (it.species) pool.add(String(it.species));
  });
  const list = [...pool].sort();
  if (!list.length) { filtersWrap.hidden = true; return; }
  filtersWrap.hidden = false;
  filterChips.innerHTML = "";
  list.forEach(val => {
    const chip = document.createElement("button");
    chip.className = "chip";
    chip.textContent = val;
    if (activeFilters.has(val)) chip.classList.add("active");
    chip.addEventListener("click", () => {
      if (activeFilters.has(val)) activeFilters.delete(val); else activeFilters.add(val);
      updateFiltersUI();
      renderCards(filterItems());
      clearFiltersBtn.hidden = activeFilters.size === 0;
    });
    filterChips.appendChild(chip);
  });
  clearFiltersBtn.hidden = activeFilters.size === 0;
};

const renderCards = (items, container = resultsEl) => {
  container.innerHTML = "";
  if (container === resultsEl) {
    resultCountEl.textContent = items.length ? `${items.length} result${items.length>1?"s":""}` : "";
  }
  if (!items?.length) {
    container.innerHTML = `<div class="placeholder"><p>No results. Try a different name or adjust filters.</p></div>`;
    return;
  }
  items.forEach((it) => {
    const node = template.content.cloneNode(true);
    const card = node.querySelector(".card");
    const img = node.querySelector(".card-img");
    const fallbackEl = node.querySelector(".fallback");
    const title = node.querySelector(".card-title");
    const desc = node.querySelector(".card-desc");
    const skeleton = node.querySelector(".skeleton-img");
    const moreBtn = node.querySelector(".more");
    const favBtn = node.querySelector(".fav");
    const cmpCheck = node.querySelector(".cmp-check");

    const name = it.name ?? "";
    title.textContent = name;
    desc.textContent = (it.description || "No description available.").replace(/<[^>]+>/g, "").trim();

    img.alt = name;
    if (it.image) img.src = it.image;
    attachImageHandlers(img, fallbackEl, skeleton);

    moreBtn.addEventListener("click", () => openModal(it));
    favBtn.addEventListener("click", () => toggleFav(it));
    cmpCheck.addEventListener("change", (e) => setCompare(it, e.target.checked));

    // Keyboard focus helpers
    card.tabIndex = 0;
    card.addEventListener("keydown", (e) => {
      if (e.key.toLowerCase() === "f") { e.preventDefault(); toggleFav(it); }
      if (e.key === "Enter") { openModal(it); }
    });

    container.appendChild(node);
  });
};

const renderFavs = () => {
  const favs = getFavs();
  favsEl.innerHTML = "";
  if (!favs.length) {
    favsEl.innerHTML = `<div class="placeholder"><p>No favorites yet. ⭐ Add some from search results.</p></div>`;
    return;
  }
  renderCards(favs, favsEl);
};

// --- Compare ---
let compareList = [];
const setCompare = (item, add) => {
  const exists = compareList.find(x => x.name === item.name);
  if (add && !exists) {
    if (compareList.length >= 2) { showToast("Max 2 items to compare"); return; }
    compareList.push(item);
  } else if (!add && exists) {
    compareList = compareList.filter(x => x.name !== item.name);
  }
  cmpCountEl.textContent = String(compareList.length);
  renderCompare();
  logEvent("compare_set", { names: compareList.map(x => x.name) });
};

const renderCompare = () => {
  compareGrid.innerHTML = "";
  if (compareList.length < 1) {
    compareGrid.innerHTML = `<div class="placeholder"><p>Select two characters with the <strong>Compare</strong> toggle on a card.</p></div>`;
    return;
  }
  compareList.forEach(it => {
    const div = document.createElement("div");
    div.className = "compare-card";
    div.innerHTML = `
      <header>
        <img src="${it.image || ""}" alt="${it.name}" onerror="this.style.display='none'">
        <h3>${it.name}</h3>
      </header>
      <div class="compare-body">
        ${row("Affiliations", (it.affiliations || []).join(", ") || "—")}
        ${row("Species", it.species || "—")}
        ${row("Masters", (it.masters || []).join(", ") || "—")}
        ${row("Apprentices", (it.apprentices || []).join(", ") || "—")}
        ${row("Homeworld", it.homeworld || "—")}
        ${row("Description", (it.description || "").replace(/<[^>]+>/g, "") || "—")}
      </div>
    `;
    compareGrid.appendChild(div);
  });
};
const row = (k, v) => `<div class="row"><strong>${k}</strong><br>${v}</div>`;

// --- Favorites ---
const toggleFav = (item) => {
  const favs = getFavs();
  const idx = favs.findIndex(f => f.name === item.name);
  if (idx >= 0) {
    favs.splice(idx, 1);
    showToast("Removed from favorites");
    logEvent("favorite_removed", { name: item.name });
  } else {
    favs.unshift(item);
    showToast("Added to favorites");
    logEvent("favorite_added", { name: item.name });
  }
  setFavs(favs);
};

// --- Typeahead ---
let activeIndex = -1;
let lastSuggestions = [];

const showTypeahead = (items) => {
  typeaheadEl.innerHTML = "";
  lastSuggestions = items.slice(0, 8);
  if (!lastSuggestions.length) { typeaheadEl.classList.remove("show"); input.setAttribute("aria-expanded","false"); return; }
  lastSuggestions.forEach((name, i) => {
    const li = document.createElement("li");
    li.textContent = name;
    li.setAttribute("role","option");
    li.id = `sug-${i}`;
    li.addEventListener("mousedown", (e) => {
      e.preventDefault();
      input.value = name;
      form.requestSubmit();
    });
    typeaheadEl.appendChild(li);
  });
  typeaheadEl.classList.add("show");
  input.setAttribute("aria-expanded","true");
  activeIndex = -1;
};

const moveActive = (dir) => {
  if (!lastSuggestions.length) return;
  activeIndex = (activeIndex + dir + lastSuggestions.length) % lastSuggestions.length;
  [...typeaheadEl.children].forEach((li, i) => li.setAttribute("aria-selected", i === activeIndex ? "true" : "false"));
};

// --- Modal ---
const openModal = (it) => {
  modalTitle.textContent = it.name ?? "";
  modalDesc.textContent = (it.description || "").replace(/<[^>]+>/g, "").trim();
  modalImg.src = it.image || "";
  modalImg.alt = it.name || "Character image";
  modalFallback.textContent = initials(it.name || "");
  modalFallback.style.display = it.image ? "none" : "grid";
  modalMeta.innerHTML = "";
  const metaPairs = [
    ["Affiliations", it.affiliations?.join?.(", ") || "—"],
    ["Masters", it.masters?.join?.(", ") || "—"],
    ["Apprentices", it.apprentices?.join?.(", ") || "—"],
    ["Homeworld", it.homeworld || "—"],
    ["Species", it.species || "—"],
  ];
  metaPairs.forEach(([k,v]) => {
    const div = document.createElement("div");
    div.innerHTML = `<strong>${k}:</strong><br>${v}`;
    modalMeta.appendChild(div);
  });
  modalFav.onclick = () => toggleFav(it);
  modalCompare.onclick = () => setCompare(it, true);
  modalShare.onclick = async () => {
    const url = new URL(location.href);
    url.searchParams.set("q", encodeURIComponent(it.name));
    history.replaceState(null, "", url);
    try { await navigator.clipboard.writeText(url.toString()); showToast("Link copied!"); }
    catch { showToast("Copy failed"); }
  };
  modalMoreLike.onclick = () => moreLikeThis(it);
  if (typeof modal.showModal === "function") modal.showModal();
};

modalClose?.addEventListener("click", () => modal.close());

// --- Theme ---
const applyTheme = (t) => { document.documentElement.setAttribute("data-theme", t); localStorage.setItem("bg:theme", t); };
themeBtn.addEventListener("click", () => {
  const curr = document.documentElement.getAttribute("data-theme");
  applyTheme(curr === "dark" ? "light" : "dark");
});
applyTheme(localStorage.getItem("bg:theme") || "dark");

// --- Tabs ---
const updateUrl = ({ q, tab }={}) => {
  const url = new URL(location.href);
  if (typeof q === "string") url.searchParams.set("q", q);
  if (typeof tab === "string") url.searchParams.set("tab", tab);
  return url;
};
tabs.forEach(btn => {
  btn.addEventListener("click", () => {
    tabs.forEach(b => { b.classList.remove("active"); b.setAttribute("aria-selected","false"); });
    btn.classList.add("active"); btn.setAttribute("aria-selected","true");
    const tab = btn.dataset.tab;
    Object.values(panels).forEach(p => p.hidden = true);
    panels[tab].hidden = false;
    if (tab === "favs") renderFavs();
    if (tab === "compare") renderCompare();
    history.replaceState(null, "", updateUrl({ tab }));
  });
});

// --- Events ---
form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const q = input.value.trim();
  if (!q) { showToast("Enter a name to search."); return; }
  logEvent("search_submit", { q });
  setLoading();
  const items = await fetchCharacters(q);
  currentItems = items;
  activeFilters.clear();
  updateFiltersUI();
  renderCards(items);
  history.replaceState(null, "", updateUrl({ q: encodeURIComponent(q), tab: "results" }));
  typeaheadEl.classList.remove("show");
  input.setAttribute("aria-expanded","false");
});

let t;
input.addEventListener("input", () => {
  clearTimeout(t);
  const q = input.value.trim();
  if (!q) { typeaheadEl.classList.remove("show"); input.setAttribute("aria-expanded","false"); return; }
  t = setTimeout(async () => {
    const items = await fetchCharacters(q);
    currentItems = items;
    updateFiltersUI();
    renderCards(filterItems());
    const names = [...new Set(items.map(it => it.name).filter(Boolean))];
    showTypeahead(names);
  }, 250);
});

input.addEventListener("keydown", (e) => {
  if (typeaheadEl.classList.contains("show")) {
    if (e.key === "ArrowDown") { e.preventDefault(); moveActive(1); }
    else if (e.key === "ArrowUp") { e.preventDefault(); moveActive(-1); }
    else if (e.key === "Enter" && activeIndex >= 0) {
      e.preventDefault();
      const name = lastSuggestions[activeIndex];
      input.value = name;
      form.requestSubmit();
      typeaheadEl.classList.remove("show");
    } else if (e.key === "Escape") {
      typeaheadEl.classList.remove("show");
      input.setAttribute("aria-expanded","false");
    }
  }
});

document.addEventListener("click", (e) => {
  if (!typeaheadEl.contains(e.target) && e.target !== input) {
    typeaheadEl.classList.remove("show");
    input.setAttribute("aria-expanded","false");
  }
});

clearCacheBtn.addEventListener("click", () => {
  sessionStorage.removeItem(CACHE_KEY);
  showToast("Cache cleared");
});

clearFiltersBtn.addEventListener("click", () => {
  activeFilters.clear();
  updateFiltersUI();
  renderCards(currentItems);
});

// Keyboard shortcuts
const shortcuts = document.getElementById("shortcuts");
const shortcutsClose = document.getElementById("shortcutsClose");
helpBtn.addEventListener("click", () => shortcuts.showModal());
shortcutsClose.addEventListener("click", () => shortcuts.close());

document.addEventListener("keydown", (e) => {
  if (e.key === "/") { e.preventDefault(); input.focus(); input.select(); }
  if (e.key === "Escape") {
    if (modal.open) modal.close();
    typeaheadEl.classList.remove("show");
  }
});

// --- More like this ---
const moreLikeThis = async (it) => {
  const terms = new Set();
  (it.affiliations || []).forEach(a => a && terms.add(String(a)));
  if (it.homeworld) terms.add(String(it.homeworld));
  if (it.species) terms.add(String(it.species));
  // Fallback: pick two distinctive words from description
  if (terms.size === 0 && it.description) {
    it.description.replace(/<[^>]+>/g, "").split(/\W+/).forEach(w => {
      if (w.length > 5) terms.add(w);
    });
  }
  if (terms.size === 0) { showToast("No related terms found."); return; }

  setLoading();
  const results = [];
  for (const t of [...terms].slice(0, 3)) {
    try {
      const arr = await fetchCharacters(t);
      arr.forEach(x => results.push(x));
    } catch {}
  }
  // unique by name, excluding the seed
  const uniq = [];
  const seen = new Set([it.name]);
  results.forEach(r => {
    if (r?.name && !seen.has(r.name)) { seen.add(r.name); uniq.push(r); }
  });
  if (!uniq.length) { showToast("No similar characters found"); return; }
  currentItems = uniq;
  activeFilters.clear();
  updateFiltersUI();
  renderCards(uniq);
  logEvent("more_like_this", { seed: it.name, count: uniq.length });
};

// --- Init from URL ---
const params = new URLSearchParams(location.search);
const initialQ = params.get("q");
const initialTab = params.get("tab");
if (initialTab === "favs") document.getElementById("tab-favs").click();
if (initialTab === "compare") document.getElementById("tab-compare").click();
if (initialQ) {
  try { input.value = decodeURIComponent(initialQ); } catch { input.value = initialQ; }
  form.requestSubmit();
}
favCountEl.textContent = String(getFavs().length);

// --- PWA: service worker ---
if ("serviceWorker" in navigator) {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("./sw.js").catch(console.warn);
  });
}
