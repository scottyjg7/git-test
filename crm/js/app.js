/* ============================================================
   LifeLine CRM — Sales Command Center
   App logic: rendering, charts, filters, kanban, modal, CRUD
   ============================================================ */

(function () {
  CrmStore.ensureSeeded();

  let leads = CrmStore.getLeads();
  let leadFilters = { search: "", state: "", stage: "", source: "" };
  let sortKey = "createdAt";
  let sortDir = "desc";
  let charts = {};

  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  const fmtMoney = (n, decimals = 0) =>
    "$" + Number(n || 0).toLocaleString(undefined, { maximumFractionDigits: decimals });

  const fmtDate = (iso) => {
    if (!iso) return "—";
    const d = new Date(iso);
    return d.toLocaleDateString(undefined, { month: "short", day: "numeric" });
  };

  const stageClass = (stage) => "badge-" + stage.toLowerCase();

  const daysBetween = (a, b) => Math.round((a - b) / 86400000);

  /* ---------------- Navigation ---------------- */

  function initNav() {
    $$(".nav-item[data-view]").forEach((item) => {
      item.addEventListener("click", () => {
        $$(".nav-item[data-view]").forEach((i) => i.classList.remove("active"));
        item.classList.add("active");
        $$(".view").forEach((v) => v.classList.remove("active"));
        $("#view-" + item.dataset.view).classList.add("active");
        if (item.dataset.view === "pipeline") renderKanban();
        if (item.dataset.view === "states") renderStates();
      });
    });
  }

  function initClock() {
    const el = $("#clock");
    function tick() {
      const now = new Date();
      el.textContent = now.toLocaleString(undefined, {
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
    const now = new Date();
    const weekAgo = new Date(now.getTime() - 7 * 86400000);
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const open = leads.filter((l) => !["Issued", "Lost"].includes(l.stage));
    const issued = leads.filter((l) => l.stage === "Issued");
    const lost = leads.filter((l) => l.stage === "Lost");
    const newThisWeek = leads.filter((l) => new Date(l.createdAt) >= weekAgo);
    const issuedMTD = issued.filter((l) => new Date(l.createdAt) >= monthStart);

    const pipelineValue = open.reduce((s, l) => s + l.premium * 12, 0);
    const closedTotal = issued.length + lost.length;
    const conversion = closedTotal ? Math.round((issued.length / closedTotal) * 100) : 0;
    const avgPremium = leads.length
      ? leads.reduce((s, l) => s + l.premium, 0) / leads.length
      : 0;

    const dueToday = open.filter((l) => {
      if (!l.nextFollowUp) return false;
      const d = new Date(l.nextFollowUp);
      return daysBetween(d, now) <= 0;
    });

    return {
      total: leads.length,
      newThisWeek: newThisWeek.length,
      pipelineValue,
      conversion,
      issuedMTD: issuedMTD.length,
      issuedMTDPremium: issuedMTD.reduce((s, l) => s + l.premium * 12, 0),
      avgPremium,
      dueToday: dueToday.length,
      open: open.length,
    };
  }

  function renderKpis() {
    const k = computeKpis();
    $("#kpi-total").textContent = k.total.toLocaleString();
    $("#kpi-total-sub").textContent = `${k.newThisWeek} new this week`;

    $("#kpi-pipeline").textContent = fmtMoney(k.pipelineValue);
    $("#kpi-pipeline-sub").textContent = `${k.open} active opportunities`;

    $("#kpi-conversion").textContent = k.conversion + "%";
    $("#kpi-conversion-sub").textContent = "closed-won rate";

    $("#kpi-issued").textContent = k.issuedMTD.toLocaleString();
    $("#kpi-issued-sub").textContent = fmtMoney(k.issuedMTDPremium) + " annualized";

    $("#kpi-avg-premium").textContent = fmtMoney(k.avgPremium, 0) + "/mo";
    $("#kpi-avg-premium-sub").textContent = "avg across all leads";

    $("#kpi-followups").textContent = k.dueToday.toLocaleString();
    $("#kpi-followups-sub").textContent = k.dueToday > 0 ? "needs attention" : "all clear";
    $("#kpi-followups-sub").className =
      "kpi-sub " + (k.dueToday > 0 ? "warn" : "up");
  }

  /* ---------------- Charts ---------------- */

  const CHART_COLORS = {
    accent: "#23e0c9",
    accent2: "#4f8dff",
    warn: "#ffb547",
    danger: "#ff5d7a",
    good: "#33e08a",
    purple: "#a78bfa",
    grid: "rgba(159, 179, 209, 0.12)",
    text: "#9fb3d1",
  };

  Chart.defaults.color = CHART_COLORS.text;
  Chart.defaults.font.family = "Inter, sans-serif";
  Chart.defaults.font.size = 11;

  function destroyChart(key) {
    if (charts[key]) {
      charts[key].destroy();
      delete charts[key];
    }
  }

  function renderFunnelChart() {
    const stages = ["New", "Contacted", "Quoted", "Application", "Underwriting", "Issued"];
    const counts = stages.map((s) => leads.filter((l) => l.stage === s).length);
    destroyChart("funnel");
    charts.funnel = new Chart($("#chart-funnel"), {
      type: "bar",
      data: {
        labels: stages,
        datasets: [
          {
            data: counts,
            backgroundColor: [
              CHART_COLORS.accent2,
              CHART_COLORS.purple,
              CHART_COLORS.warn,
              CHART_COLORS.accent,
              "#1ec2ad",
              CHART_COLORS.good,
            ],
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
          x: { grid: { color: CHART_COLORS.grid }, ticks: { precision: 0 } },
          y: { grid: { display: false } },
        },
      },
    });
  }

  function renderStateChart() {
    const counts = LICENSED_STATES.map((s) => ({
      code: s.code,
      count: leads.filter((l) => l.state === s.code).length,
    })).sort((a, b) => b.count - a.count);

    destroyChart("state");
    charts.state = new Chart($("#chart-states"), {
      type: "bar",
      data: {
        labels: counts.map((c) => c.code),
        datasets: [
          {
            data: counts.map((c) => c.count),
            backgroundColor: CHART_COLORS.accent,
            borderRadius: 4,
            barThickness: 12,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { display: false }, ticks: { autoSkip: false } },
          y: { grid: { color: CHART_COLORS.grid }, ticks: { precision: 0 } },
        },
      },
    });
  }

  function renderSourceChart() {
    const counts = SOURCES.map((s) => leads.filter((l) => l.source === s).length);
    destroyChart("source");
    charts.source = new Chart($("#chart-source"), {
      type: "doughnut",
      data: {
        labels: SOURCES,
        datasets: [
          {
            data: counts,
            backgroundColor: [
              CHART_COLORS.accent,
              CHART_COLORS.accent2,
              CHART_COLORS.purple,
              CHART_COLORS.warn,
              CHART_COLORS.good,
              CHART_COLORS.danger,
              "#5b7fb5",
            ],
            borderWidth: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: "68%",
        plugins: {
          legend: {
            position: "right",
            labels: { boxWidth: 10, boxHeight: 10, padding: 10, font: { size: 10 } },
          },
        },
      },
    });
  }

  function renderPremiumTrendChart() {
    const months = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      months.push(d);
    }
    const labels = months.map((d) => d.toLocaleDateString(undefined, { month: "short" }));
    const data = months.map((monthStart, idx) => {
      const monthEnd =
        idx < months.length - 1
          ? months[idx + 1]
          : new Date(now.getFullYear(), now.getMonth() + 1, 1);
      return leads
        .filter(
          (l) =>
            l.stage === "Issued" &&
            new Date(l.createdAt) >= monthStart &&
            new Date(l.createdAt) < monthEnd
        )
        .reduce((s, l) => s + l.premium * 12, 0);
    });

    destroyChart("trend");
    charts.trend = new Chart($("#chart-trend"), {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            data,
            borderColor: CHART_COLORS.accent,
            backgroundColor: "rgba(35, 224, 201, 0.12)",
            fill: true,
            tension: 0.35,
            pointBackgroundColor: CHART_COLORS.accent,
            pointRadius: 4,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { grid: { display: false } },
          y: {
            grid: { color: CHART_COLORS.grid },
            ticks: { callback: (v) => "$" + v / 1000 + "k" },
          },
        },
      },
    });
  }

  function renderCharts() {
    renderFunnelChart();
    renderStateChart();
    renderSourceChart();
    renderPremiumTrendChart();
  }

  /* ---------------- Activity + follow-ups ---------------- */

  function renderActivity() {
    const el = $("#activity-list");
    const recent = [...leads]
      .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
      .slice(0, 8);

    if (!recent.length) {
      el.innerHTML = `<div class="empty-state">No recent activity yet.</div>`;
      return;
    }

    el.innerHTML = recent
      .map((l) => {
        const dotClass =
          l.stage === "Issued" ? "good" : l.stage === "Lost" ? "danger" : "";
        return `
        <li class="activity-item">
          <span class="dot ${dotClass}"></span>
          <div class="body">
            <div class="name">${l.firstName} ${l.lastName} <span class="lead-sub">· ${l.state}</span></div>
            <div class="meta">${l.stage} · ${l.product} · ${fmtDate(l.createdAt)}</div>
          </div>
        </li>`;
      })
      .join("");
  }

  function renderFollowups() {
    const el = $("#followup-list");
    const now = new Date();
    const upcoming = leads
      .filter((l) => l.nextFollowUp && !["Issued", "Lost"].includes(l.stage))
      .sort((a, b) => new Date(a.nextFollowUp) - new Date(b.nextFollowUp))
      .slice(0, 8);

    if (!upcoming.length) {
      el.innerHTML = `<div class="empty-state">No follow-ups scheduled. 🎉</div>`;
      return;
    }

    el.innerHTML = upcoming
      .map((l) => {
        const d = new Date(l.nextFollowUp);
        const overdue = d < now;
        const diff = daysBetween(d, now);
        const label = overdue
          ? `${Math.abs(diff)}d overdue`
          : diff === 0
          ? "Today"
          : `in ${diff}d`;
        return `
        <li class="followup-item ${overdue ? "overdue" : ""}">
          <span class="dot ${overdue ? "danger" : "warn"}"></span>
          <div class="body">
            <div class="name">${l.firstName} ${l.lastName} <span class="lead-sub">· ${l.state}</span></div>
            <div class="meta">${label} · ${l.product} · ${l.phone}</div>
          </div>
        </li>`;
      })
      .join("");
  }

  /* ---------------- Leads table ---------------- */

  function populateFilterOptions() {
    const stateSelect = $("#filter-state");
    stateSelect.innerHTML =
      `<option value="">All States</option>` +
      LICENSED_STATES.map((s) => `<option value="${s.code}">${s.code} — ${s.name}</option>`).join("");

    const stageSelect = $("#filter-stage");
    stageSelect.innerHTML =
      `<option value="">All Stages</option>` +
      STAGES.map((s) => `<option value="${s}">${s}</option>`).join("");

    const sourceSelect = $("#filter-source");
    sourceSelect.innerHTML =
      `<option value="">All Sources</option>` +
      SOURCES.map((s) => `<option value="${s}">${s}</option>`).join("");

    const leadStateSelect = $("#lead-state");
    leadStateSelect.innerHTML = LICENSED_STATES.map(
      (s) => `<option value="${s.code}">${s.code} — ${s.name}</option>`
    ).join("");

    const leadProductSelect = $("#lead-product");
    leadProductSelect.innerHTML = PRODUCTS.map((p) => `<option value="${p}">${p}</option>`).join("");

    const leadSourceSelect = $("#lead-source");
    leadSourceSelect.innerHTML = SOURCES.map((s) => `<option value="${s}">${s}</option>`).join("");

    const leadStageSelect = $("#lead-stage");
    leadStageSelect.innerHTML = STAGES.map((s) => `<option value="${s}">${s}</option>`).join("");
  }

  function getFilteredLeads() {
    let result = [...leads];
    const { search, state, stage, source } = leadFilters;

    if (search) {
      const q = search.toLowerCase();
      result = result.filter(
        (l) =>
          `${l.firstName} ${l.lastName}`.toLowerCase().includes(q) ||
          l.email.toLowerCase().includes(q) ||
          l.phone.includes(q)
      );
    }
    if (state) result = result.filter((l) => l.state === state);
    if (stage) result = result.filter((l) => l.stage === stage);
    if (source) result = result.filter((l) => l.source === source);

    result.sort((a, b) => {
      let av = a[sortKey];
      let bv = b[sortKey];
      if (sortKey === "createdAt" || sortKey === "nextFollowUp") {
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

  function renderLeadsTable() {
    const rows = getFilteredLeads();
    const tbody = $("#leads-tbody");
    $("#leads-count").textContent = `${rows.length} lead${rows.length === 1 ? "" : "s"}`;

    if (!rows.length) {
      const msg = leads.length
        ? "No leads match these filters."
        : "No leads yet. Click “+ New Lead” to add your first one.";
      tbody.innerHTML = `<tr><td colspan="8"><div class="empty-state">${msg}</div></td></tr>`;
      return;
    }

    tbody.innerHTML = rows
      .map((l) => {
        return `
        <tr data-id="${l.id}">
          <td>
            <div class="lead-name">${l.firstName} ${l.lastName}</div>
            <div class="lead-sub">${l.email}</div>
          </td>
          <td><span class="state-chip">${l.state}</span> <span class="lead-sub">${l.city}</span></td>
          <td>${l.product}</td>
          <td>${l.source}</td>
          <td><span class="badge ${stageClass(l.stage)}">${l.stage}</span></td>
          <td>${fmtMoney(l.premium)}/mo</td>
          <td>${l.nextFollowUp ? fmtDate(l.nextFollowUp) : "—"}</td>
          <td>
            <div class="row-actions">
              <button class="icon-btn" title="Call" data-action="call" data-id="${l.id}">📞</button>
              <button class="icon-btn" title="Email" data-action="email" data-id="${l.id}">✉️</button>
              <button class="icon-btn" title="Advance stage" data-action="advance" data-id="${l.id}">➜</button>
              <button class="icon-btn" title="Delete" data-action="delete" data-id="${l.id}">🗑</button>
            </div>
          </td>
        </tr>`;
      })
      .join("");
  }

  function initTableEvents() {
    $("#leads-tbody").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-action]");
      if (!btn) return;
      const id = btn.dataset.id;
      const lead = leads.find((l) => l.id === id);
      if (!lead) return;

      if (btn.dataset.action === "call") {
        window.location.href = `tel:${lead.phone.replace(/[^\d+]/g, "")}`;
      } else if (btn.dataset.action === "email") {
        window.location.href = `mailto:${lead.email}`;
      } else if (btn.dataset.action === "advance") {
        const order = ["New", "Contacted", "Quoted", "Application", "Underwriting", "Issued"];
        const idx = order.indexOf(lead.stage);
        if (idx !== -1 && idx < order.length - 1) {
          CrmStore.updateLead(id, { stage: order[idx + 1] });
          refreshAll();
          showToast(`${lead.firstName} moved to ${order[idx + 1]}`);
        }
      } else if (btn.dataset.action === "delete") {
        if (confirm(`Delete lead ${lead.firstName} ${lead.lastName}?`)) {
          CrmStore.deleteLead(id);
          refreshAll();
          showToast("Lead deleted");
        }
      }
    });

    $$(".leads-table thead th[data-sort]").forEach((th) => {
      th.addEventListener("click", () => {
        const key = th.dataset.sort;
        if (sortKey === key) {
          sortDir = sortDir === "asc" ? "desc" : "asc";
        } else {
          sortKey = key;
          sortDir = "asc";
        }
        renderLeadsTable();
      });
    });

    $("#search-input").addEventListener("input", (e) => {
      leadFilters.search = e.target.value;
      renderLeadsTable();
    });
    $("#filter-state").addEventListener("change", (e) => {
      leadFilters.state = e.target.value;
      renderLeadsTable();
    });
    $("#filter-stage").addEventListener("change", (e) => {
      leadFilters.stage = e.target.value;
      renderLeadsTable();
    });
    $("#filter-source").addEventListener("change", (e) => {
      leadFilters.source = e.target.value;
      renderLeadsTable();
    });
  }

  /* ---------------- Licensed states view ---------------- */

  function renderStates() {
    const el = $("#states-grid");
    el.innerHTML = LICENSED_STATES.map((s) => {
      const stateLeads = leads.filter((l) => l.state === s.code);
      const open = stateLeads.filter((l) => !["Issued", "Lost"].includes(l.stage));
      const issued = stateLeads.filter((l) => l.stage === "Issued");
      const value = open.reduce((sum, l) => sum + l.premium * 12, 0);
      return `
        <div class="state-card" data-state="${s.code}">
          <div class="code">${s.code}</div>
          <div class="name">${s.name}</div>
          <div class="stats">
            <div><b>${stateLeads.length}</b>leads</div>
            <div><b>${issued.length}</b>issued</div>
            <div><b>${fmtMoney(value / 1000, 1)}k</b>pipeline</div>
          </div>
        </div>`;
    }).join("");

    $$(".state-card", el).forEach((card) => {
      card.addEventListener("click", () => {
        leadFilters.state = card.dataset.state;
        $("#filter-state").value = card.dataset.state;
        $$(".nav-item[data-view]").forEach((i) => i.classList.remove("active"));
        $('.nav-item[data-view="leads"]').classList.add("active");
        $$(".view").forEach((v) => v.classList.remove("active"));
        $("#view-leads").classList.add("active");
        renderLeadsTable();
      });
    });

    $("#licensed-count").textContent = LICENSED_STATES.length;
  }

  /* ---------------- Kanban ---------------- */

  function renderKanban() {
    const board = $("#kanban-board");
    const cols = STAGES.filter((s) => s !== "Lost").concat(["Lost"]);
    board.innerHTML = cols
      .map((stage) => {
        const stageLeads = leads.filter((l) => l.stage === stage);
        return `
        <div class="kanban-col" data-stage="${stage}">
          <div class="kanban-col-head"><span>${stage}</span><span>${stageLeads.length}</span></div>
          <div class="kanban-drop" data-stage="${stage}">
            ${stageLeads
              .map(
                (l) => `
              <div class="kanban-card" draggable="true" data-id="${l.id}">
                <div class="name">${l.firstName} ${l.lastName}</div>
                <div class="meta">${l.state} · ${l.product}</div>
                <div class="meta">${fmtMoney(l.premium)}/mo</div>
              </div>`
              )
              .join("")}
          </div>
        </div>`;
      })
      .join("");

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
        const newStage = col.dataset.stage;
        CrmStore.updateLead(id, { stage: newStage });
        refreshAll();
        showToast("Stage updated to " + newStage);
      });
    });
  }

  /* ---------------- Add Lead modal ---------------- */

  function initModal() {
    const backdrop = $("#lead-modal-backdrop");
    const openBtns = $$("[data-open-modal]");
    const closeBtns = $$("[data-close-modal]");
    const form = $("#lead-form");

    openBtns.forEach((b) =>
      b.addEventListener("click", () => {
        form.reset();
        $("#lead-stage").value = "New";
        backdrop.classList.add("active");
      })
    );
    closeBtns.forEach((b) => b.addEventListener("click", () => backdrop.classList.remove("active")));
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) backdrop.classList.remove("active");
    });

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const fd = new FormData(form);
      const stateCode = fd.get("state");
      const stateMeta = LICENSED_STATES.find((s) => s.code === stateCode);

      const lead = {
        firstName: fd.get("firstName").trim(),
        lastName: fd.get("lastName").trim(),
        phone: fd.get("phone").trim(),
        email: fd.get("email").trim(),
        state: stateCode,
        city: fd.get("city").trim() || (stateMeta ? stateMeta.city : ""),
        age: Number(fd.get("age")) || null,
        product: fd.get("product"),
        source: fd.get("source"),
        stage: fd.get("stage"),
        premium: Number(fd.get("premium")) || 0,
        coverage: Number(fd.get("coverage")) || 0,
        nextFollowUp: fd.get("nextFollowUp") ? new Date(fd.get("nextFollowUp")).toISOString() : null,
        notes: fd.get("notes").trim(),
      };

      CrmStore.addLead(lead);
      backdrop.classList.remove("active");
      refreshAll();
      showToast(`New lead added: ${lead.firstName} ${lead.lastName} (${lead.state})`);
    });
  }

  /* ---------------- Clear all data ---------------- */

  function initReset() {
    $("#btn-reset").addEventListener("click", () => {
      if (confirm("Clear all leads from this CRM? This cannot be undone.")) {
        leads = CrmStore.clearAllLeads();
        refreshAll();
        showToast("All leads cleared");
      }
    });
  }

  /* ---------------- Toast ---------------- */

  let toastTimer = null;
  function showToast(msg) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 3200);
  }

  /* ---------------- Refresh ---------------- */

  function refreshAll() {
    leads = CrmStore.getLeads();
    renderKpis();
    renderCharts();
    renderActivity();
    renderFollowups();
    renderLeadsTable();
    if ($("#view-pipeline").classList.contains("active")) renderKanban();
    if ($("#view-states").classList.contains("active")) renderStates();
  }

  /* ---------------- Init ---------------- */

  document.addEventListener("DOMContentLoaded", () => {
    initNav();
    initClock();
    populateFilterOptions();
    initTableEvents();
    initModal();
    initReset();
    refreshAll();
  });
})();
