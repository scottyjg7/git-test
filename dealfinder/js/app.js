/* ============================================================
   Deal Finder — App logic
   ============================================================ */

(function () {
  DealStore.ensureSeeded();

  let deals = DealStore.getDeals();
  let filters = { search: "", market: "", source: "", status: "", maxPrice: 50000 };
  let sortKey = "createdAt";
  let sortDir = "desc";
  let charts = {};

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const fmtMoney = (n, decimals = 0) =>
    "$" + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: decimals });
  const fmtDate = (iso) => {
    if (!iso) return "—";
    return new Date(iso).toLocaleDateString(undefined, { month: "short", day: "numeric" });
  };
  const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
  const marketByCode = (code) => MARKETS.find((m) => m.code === code);

  function rentToPriceRatio(rent, price) {
    if (!price) return 0;
    return (rent / price) * 100;
  }
  function roughCapRate(rent, price) {
    if (!price) return 0;
    const noi = rent * 12 * 0.6;
    return (noi / price) * 100;
  }

  /* ---------------- Nav ---------------- */

  function initNav() {
    $$(".nav-item[data-view]").forEach((item) => {
      item.addEventListener("click", () => {
        $$(".nav-item[data-view]").forEach((i) => i.classList.remove("active"));
        item.classList.add("active");
        $$(".view").forEach((v) => v.classList.remove("active"));
        $("#view-" + item.dataset.view).classList.add("active");
        if (item.dataset.view === "pipeline") renderKanban();
      });
    });
  }

  function initClock() {
    const el = $("#clock");
    function tick() {
      el.textContent = new Date().toLocaleString(undefined, {
        weekday: "short",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
      });
    }
    tick();
    setInterval(tick, 1000);
  }

  /* ---------------- KPIs ---------------- */

  function computeKpis() {
    const open = deals.filter((d) => OPEN_DEAL_STATUSES.includes(d.status));
    const prime = deals.filter((d) => d.price <= 30000);
    const won = deals.filter((d) => d.status === "Won" || d.status === "Closed");
    const avgPrice = deals.length ? deals.reduce((s, d) => s + d.price, 0) / deals.length : 0;
    const avgRatio = deals.length
      ? deals.reduce((s, d) => s + rentToPriceRatio(d.estRent, d.price), 0) / deals.length
      : 0;
    const now = new Date();
    const in7 = new Date(now.getTime() + 7 * 86400000);
    const upcomingAuctions = open.filter(
      (d) => d.auctionDate && new Date(d.auctionDate) >= now && new Date(d.auctionDate) <= in7
    );

    return {
      total: deals.length,
      open: open.length,
      prime: prime.length,
      avgPrice,
      avgRatio,
      won: won.length,
      upcomingAuctions: upcomingAuctions.length,
    };
  }

  function renderKpis() {
    const k = computeKpis();
    $("#kpi-total").textContent = k.total.toLocaleString();
    $("#kpi-total-sub").textContent = `${k.open} active in pipeline`;

    $("#kpi-prime").textContent = k.prime.toLocaleString();
    $("#kpi-prime-sub").textContent = "priced at $30k or less";

    $("#kpi-avgprice").textContent = fmtMoney(k.avgPrice);
    $("#kpi-avgprice-sub").textContent = "across all tracked deals";

    $("#kpi-ratio").textContent = k.avgRatio.toFixed(2) + "%";
    $("#kpi-ratio-sub").textContent = "avg monthly rent ÷ price";

    $("#kpi-won").textContent = k.won.toLocaleString();
    $("#kpi-won-sub").textContent = "won or closed";

    $("#kpi-auctions").textContent = k.upcomingAuctions.toLocaleString();
    $("#kpi-auctions-sub").textContent = "in the next 7 days";
  }

  /* ---------------- Charts ---------------- */

  const COLORS = {
    accent: "#23e0c9",
    accent2: "#4f8dff",
    warn: "#ffb547",
    danger: "#ff5d7a",
    good: "#33e08a",
    purple: "#a78bfa",
    grid: "rgba(159, 179, 209, 0.12)",
    text: "#9fb3d1",
  };
  Chart.defaults.color = COLORS.text;
  Chart.defaults.font.family = "Inter, sans-serif";
  Chart.defaults.font.size = 11;

  function destroyChart(key) {
    if (charts[key]) {
      charts[key].destroy();
      delete charts[key];
    }
  }

  function renderSourceChart() {
    const counts = SOURCE_TYPES.map((s) => deals.filter((d) => d.source === s).length);
    destroyChart("source");
    charts.source = new Chart($("#chart-source"), {
      type: "doughnut",
      data: {
        labels: SOURCE_TYPES,
        datasets: [
          {
            data: counts,
            backgroundColor: [COLORS.accent2, COLORS.purple, COLORS.accent, COLORS.warn, COLORS.danger],
            borderWidth: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "68%",
        plugins: { legend: { position: "right", labels: { boxWidth: 10, boxHeight: 10, padding: 10, font: { size: 10 } } } },
      },
    });
  }

  function renderMarketChart() {
    const counts = MARKETS.map((m) => ({
      label: `${m.city}, ${m.state}`,
      count: deals.filter((d) => d.marketCode === m.code).length,
    })).sort((a, b) => b.count - a.count);

    destroyChart("market");
    charts.market = new Chart($("#chart-market"), {
      type: "bar",
      data: {
        labels: counts.map((c) => c.label),
        datasets: [{ data: counts.map((c) => c.count), backgroundColor: COLORS.accent, borderRadius: 4, barThickness: 14 }],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { color: COLORS.grid }, ticks: { precision: 0 } },
          y: { grid: { display: false } },
        },
      },
    });
  }

  function renderPriceChart() {
    const bands = [
      ["$0–10k", 0, 10000],
      ["$10–20k", 10000, 20000],
      ["$20–30k", 20000, 30000],
      ["$30–40k", 30000, 40000],
      ["$40–50k", 40000, 50000],
    ];
    const counts = bands.map(([, lo, hi]) => deals.filter((d) => d.price > lo && d.price <= hi).length);
    destroyChart("price");
    charts.price = new Chart($("#chart-price"), {
      type: "bar",
      data: {
        labels: bands.map((b) => b[0]),
        datasets: [
          {
            data: counts,
            backgroundColor: [COLORS.good, COLORS.good, COLORS.good, COLORS.warn, COLORS.warn],
            borderRadius: 6,
            barThickness: 28,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { display: false } },
          y: { grid: { color: COLORS.grid }, ticks: { precision: 0 } },
        },
      },
    });
  }

  function renderStatusChart() {
    const counts = DEAL_STATUSES.map((s) => deals.filter((d) => d.status === s).length);
    destroyChart("status");
    charts.status = new Chart($("#chart-status"), {
      type: "bar",
      data: {
        labels: DEAL_STATUSES,
        datasets: [
          {
            data: counts,
            backgroundColor: [COLORS.accent2, COLORS.purple, COLORS.warn, COLORS.accent, COLORS.good, COLORS.danger],
            borderRadius: 6,
            barThickness: 22,
          },
        ],
      },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { color: COLORS.grid }, ticks: { precision: 0 } },
          y: { grid: { display: false } },
        },
      },
    });
  }

  function renderCharts() {
    renderSourceChart();
    renderMarketChart();
    renderPriceChart();
    renderStatusChart();
  }

  /* ---------------- Quick calculator ---------------- */

  function initCalculator() {
    const priceInput = $("#calc-price");
    const rentInput = $("#calc-rent");

    function update() {
      const price = Number(priceInput.value) || 0;
      const rent = Number(rentInput.value) || 0;
      const ratio = rentToPriceRatio(rent, price);
      const cap = roughCapRate(rent, price);
      const annualRent = rent * 12;

      $("#calc-ratio").textContent = price ? ratio.toFixed(2) + "%" : "—";
      $("#calc-ratio").className = "v " + (ratio >= 2 ? "good" : ratio >= 1 ? "" : "warn");

      $("#calc-cap").textContent = price ? cap.toFixed(1) + "%" : "—";
      $("#calc-cap").className = "v " + (cap >= 12 ? "good" : cap >= 7 ? "" : "warn");

      $("#calc-annual").textContent = fmtMoney(annualRent);
    }

    priceInput.addEventListener("input", update);
    rentInput.addEventListener("input", update);
    update();
  }

  /* ---------------- Filters & table ---------------- */

  function populateFilterOptions() {
    const marketSelect = $("#filter-market");
    marketSelect.innerHTML =
      `<option value="">All Markets</option>` +
      MARKETS.map((m) => `<option value="${m.code}">${m.city}, ${m.state} — ${m.county}</option>`).join("");

    const sourceSelect = $("#filter-source");
    sourceSelect.innerHTML = `<option value="">All Sources</option>` + SOURCE_TYPES.map((s) => `<option value="${s}">${s}</option>`).join("");

    const statusSelect = $("#filter-status");
    statusSelect.innerHTML = `<option value="">All Statuses</option>` + DEAL_STATUSES.map((s) => `<option value="${s}">${s}</option>`).join("");

    const dealMarket = $("#deal-market");
    dealMarket.innerHTML = MARKETS.map((m) => `<option value="${m.code}">${m.city}, ${m.state} — ${m.county}</option>`).join("");

    const dealSource = $("#deal-source");
    dealSource.innerHTML = SOURCE_TYPES.map((s) => `<option value="${s}">${s}</option>`).join("");

    const dealStatus = $("#deal-status");
    dealStatus.innerHTML = DEAL_STATUSES.map((s) => `<option value="${s}">${s}</option>`).join("");
  }

  function getFiltered() {
    let result = [...deals];
    const { search, market, source, status, maxPrice } = filters;

    if (search) {
      const q = search.toLowerCase();
      result = result.filter((d) => `${d.address} ${d.city}`.toLowerCase().includes(q));
    }
    if (market) result = result.filter((d) => d.marketCode === market);
    if (source) result = result.filter((d) => d.source === source);
    if (status) result = result.filter((d) => d.status === status);
    result = result.filter((d) => d.price <= maxPrice);

    result.sort((a, b) => {
      let av = a[sortKey];
      let bv = b[sortKey];
      if (sortKey === "createdAt" || sortKey === "auctionDate") {
        av = av ? new Date(av).getTime() : 0;
        bv = bv ? new Date(bv).getTime() : 0;
      }
      if (typeof av === "string") av = av.toLowerCase();
      if (typeof bv === "string") bv = bv.toLowerCase();
      if (av < bv) return sortDir === "asc" ? -1 : 1;
      if (av > bv) return sortDir === "asc" ? 1 : -1;
      return 0;
    });
    return result;
  }

  function renderTable() {
    const rows = getFiltered();
    $("#deals-count").textContent = `${rows.length} deal${rows.length === 1 ? "" : "s"}`;

    const tbody = $("#deals-tbody");
    if (!rows.length) {
      const msg = deals.length
        ? "No deals match these filters."
        : "No deals tracked yet. Click “+ Track Deal” to add your first one.";
      tbody.innerHTML = `<tr><td colspan="9"><div class="empty-state">${msg}</div></td></tr>`;
      return;
    }

    tbody.innerHTML = rows
      .map((d) => {
        const ratio = rentToPriceRatio(d.estRent, d.price);
        const priceBand = d.price <= 30000 ? `<span class="price-band prime">≤$30k</span>` : `<span class="price-band extended">$30–50k</span>`;
        return `
        <tr data-id="${d.id}">
          <td>
            <div class="lead-name">${d.address}</div>
            <div class="lead-sub">${d.city}, ${d.state} · ${d.county}</div>
          </td>
          <td><span class="badge badge-${slug(d.source)}">${d.source}</span></td>
          <td>${fmtMoney(d.price)} ${priceBand}</td>
          <td>${fmtMoney(d.estRent)}/mo</td>
          <td>${ratio.toFixed(2)}%</td>
          <td><span class="badge badge-${slug(d.status)}">${d.status}</span></td>
          <td>${d.auctionDate ? fmtDate(d.auctionDate) : "—"}</td>
          <td>${d.link ? `<a class="res-link" style="display:inline-flex;padding:4px 8px" href="${d.link}" target="_blank" rel="noopener">Listing ↗</a>` : "—"}</td>
          <td>
            <div class="row-actions">
              <button class="icon-btn" title="Advance status" data-action="advance" data-id="${d.id}">➜</button>
              <button class="icon-btn" title="Delete" data-action="delete" data-id="${d.id}">🗑</button>
            </div>
          </td>
        </tr>`;
      })
      .join("");
  }

  function initTableEvents() {
    $("#deals-tbody").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      const id = btn.dataset.id;
      const deal = deals.find((d) => d.id === id);
      if (!deal) return;

      if (btn.dataset.action === "advance") {
        const order = ["Watching", "Researching Title", "Bid Submitted", "Won", "Closed"];
        const idx = order.indexOf(deal.status);
        if (idx !== -1 && idx < order.length - 1) {
          DealStore.updateDeal(id, { status: order[idx + 1] });
          refreshAll();
          showToast(`${deal.address} moved to ${order[idx + 1]}`);
        }
      } else if (btn.dataset.action === "delete") {
        if (confirm(`Remove ${deal.address} from your tracker?`)) {
          DealStore.deleteDeal(id);
          refreshAll();
          showToast("Deal removed");
        }
      }
    });

    $$(".leads-table thead th[data-sort]").forEach((th) => {
      th.addEventListener("click", () => {
        const key = th.dataset.sort;
        if (sortKey === key) sortDir = sortDir === "asc" ? "desc" : "asc";
        else {
          sortKey = key;
          sortDir = "asc";
        }
        renderTable();
      });
    });

    $("#search-input").addEventListener("input", (e) => {
      filters.search = e.target.value;
      renderTable();
    });
    $("#filter-market").addEventListener("change", (e) => {
      filters.market = e.target.value;
      renderTable();
    });
    $("#filter-source").addEventListener("change", (e) => {
      filters.source = e.target.value;
      renderTable();
    });
    $("#filter-status").addEventListener("change", (e) => {
      filters.status = e.target.value;
      renderTable();
    });
    $("#filter-price").addEventListener("input", (e) => {
      filters.maxPrice = Number(e.target.value);
      $("#filter-price-value").textContent = fmtMoney(filters.maxPrice);
      renderTable();
    });
  }

  /* ---------------- Kanban ---------------- */

  function renderKanban() {
    const board = $("#kanban-board");
    board.innerHTML = DEAL_STATUSES.map((status) => {
      const items = deals.filter((d) => d.status === status);
      return `
        <div class="kanban-col" data-status="${status}">
          <div class="kanban-col-head"><span>${status}</span><span>${items.length}</span></div>
          <div class="kanban-drop" data-status="${status}">
            ${items
              .map(
                (d) => `
              <div class="kanban-card" draggable="true" data-id="${d.id}">
                <div class="name">${d.address}</div>
                <div class="meta">${d.city}, ${d.state} · ${d.source}</div>
                <div class="meta">${fmtMoney(d.price)} · ${rentToPriceRatio(d.estRent, d.price).toFixed(1)}% rent/price</div>
              </div>`
              )
              .join("")}
          </div>
        </div>`;
    }).join("");

    $$(".kanban-card", board).forEach((card) => {
      card.addEventListener("dragstart", (e) => {
        e.dataTransfer.setData("text/plain", card.dataset.id);
        setTimeout(() => card.classList.add("dragging"), 0);
      });
      card.addEventListener("dragend", () => card.classList.remove("dragging"));
    });

    $$(".kanban-col", board).forEach((col) => {
      col.addEventListener("dragover", (e) => {
        e.preventDefault();
        col.classList.add("drag-over");
      });
      col.addEventListener("dragleave", () => col.classList.remove("drag-over"));
      col.addEventListener("drop", (e) => {
        e.preventDefault();
        col.classList.remove("drag-over");
        const id = e.dataTransfer.getData("text/plain");
        const newStatus = col.dataset.status;
        DealStore.updateDeal(id, { status: newStatus });
        refreshAll();
        showToast("Status updated to " + newStatus);
      });
    });
  }

  /* ---------------- Resource directories ---------------- */

  function renderSources() {
    const el = $("#sources-grid");
    el.innerHTML = OFFICIAL_SOURCES.map(
      (src) => `
      <div class="resource-card">
        <div class="head">
          <h4>${src.market}</h4>
          <span class="region-tag">${src.tag}</span>
        </div>
        <ul>
          ${src.links
            .map(
              (l) => `<li><a class="res-link" href="${l.url}" target="_blank" rel="noopener"><span>${l.label}</span><span class="arrow">↗</span></a></li>`
            )
            .join("")}
        </ul>
      </div>`
    ).join("");

    const platEl = $("#platforms-grid");
    platEl.innerHTML = DEAL_PLATFORMS.map(
      (p) => `
      <div class="resource-card">
        <div class="head">
          <h4>${p.name}</h4>
          <span class="region-tag">${p.type}</span>
        </div>
        <p class="desc">${p.desc}</p>
        <ul><li><a class="res-link" href="${p.url}" target="_blank" rel="noopener"><span>Visit site</span><span class="arrow">↗</span></a></li></ul>
      </div>`
    ).join("");
  }

  function renderFinancing() {
    const el = $("#financing-list");
    el.innerHTML = FINANCING_PARTNERS.map(
      (section) => `
      <div class="finance-section">
        <div class="finance-section-head">
          <h4>${section.category}</h4>
          <span>${section.desc}</span>
        </div>
        <div class="lender-grid">
          ${section.lenders
            .map(
              (l) => `
            <div class="lender-card">
              <div class="lname">${l.name}</div>
              <p>${l.desc}</p>
              <a class="btn btn-sm" href="${l.url}" target="_blank" rel="noopener">Visit ${l.name} ↗</a>
            </div>`
            )
            .join("")}
        </div>
      </div>`
    ).join("");

    $("#fmr-link").href = FMR_LOOKUP_URL;
  }

  /* ---------------- Add Deal modal ---------------- */

  function initModal() {
    const backdrop = $("#deal-modal-backdrop");
    const form = $("#deal-form");

    $$("[data-open-modal]").forEach((b) =>
      b.addEventListener("click", () => {
        form.reset();
        $("#deal-status").value = "Watching";
        backdrop.classList.add("active");
      })
    );
    $$("[data-close-modal]").forEach((b) => b.addEventListener("click", () => backdrop.classList.remove("active")));
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) backdrop.classList.remove("active");
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const marketCode = fd.get("marketCode");
      const market = marketByCode(marketCode);

      const deal = {
        address: fd.get("address").trim(),
        city: fd.get("city").trim() || (market ? market.city : ""),
        county: market ? market.county : "",
        state: market ? market.state : "",
        marketCode,
        source: fd.get("source"),
        status: fd.get("status"),
        price: Number(fd.get("price")) || 0,
        beds: Number(fd.get("beds")) || null,
        sqft: Number(fd.get("sqft")) || null,
        arv: Number(fd.get("arv")) || 0,
        estRent: Number(fd.get("estRent")) || 0,
        auctionDate: fd.get("auctionDate") ? new Date(fd.get("auctionDate")).toISOString() : null,
        link: fd.get("link").trim(),
        notes: fd.get("notes").trim(),
      };

      DealStore.addDeal(deal);
      backdrop.classList.remove("active");
      refreshAll();
      showToast(`New deal added: ${deal.address}`);
    });
  }

  function initReset() {
    $("#btn-reset").addEventListener("click", () => {
      if (confirm("Clear all tracked deals? This cannot be undone.")) {
        deals = DealStore.clearAllDeals();
        refreshAll();
        showToast("All deals cleared");
      }
    });
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
  }

  function refreshAll() {
    deals = DealStore.getDeals();
    renderKpis();
    renderCharts();
    renderTable();
    if ($("#view-pipeline").classList.contains("active")) renderKanban();
  }

  document.addEventListener("DOMContentLoaded", () => {
    initNav();
    initClock();
    populateFilterOptions();
    initTableEvents();
    initModal();
    initReset();
    initCalculator();
    renderSources();
    renderFinancing();
    refreshAll();
  });
})();
