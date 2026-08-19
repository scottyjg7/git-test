/* ============================================================
   LifeLine CRM — Data Layer
   Handles: licensed states, seed data generation, localStorage
   persistence, and CRUD helpers for leads.
   ============================================================ */

const CRM_STORAGE_KEY = "lifeline_crm_leads_v1";
const CRM_SEED_FLAG_KEY = "lifeline_crm_seeded_v1";

/* Licensed states — agent-provided list */
const LICENSED_STATES = [
  { code: "FL", name: "Florida", city: "Tampa" },
  { code: "AZ", name: "Arizona", city: "Phoenix" },
  { code: "GA", name: "Georgia", city: "Atlanta" },
  { code: "IN", name: "Indiana", city: "Indianapolis" },
  { code: "SC", name: "South Carolina", city: "Columbia" },
  { code: "TX", name: "Texas", city: "Houston" },
  { code: "MD", name: "Maryland", city: "Baltimore" },
  { code: "MI", name: "Michigan", city: "Grand Rapids" },
  { code: "NC", name: "North Carolina", city: "Charlotte" },
  { code: "OH", name: "Ohio", city: "Columbus" },
  { code: "TN", name: "Tennessee", city: "Nashville" },
  { code: "AL", name: "Alabama", city: "Birmingham" },
  { code: "LA", name: "Louisiana", city: "Baton Rouge" },
  { code: "PA", name: "Pennsylvania", city: "Pittsburgh" },
  { code: "NJ", name: "New Jersey", city: "Newark" },
  { code: "IL", name: "Illinois", city: "Chicago" },
  { code: "MS", name: "Mississippi", city: "Jackson" },
  { code: "VA", name: "Virginia", city: "Richmond" },
  { code: "CA", name: "California", city: "Sacramento" },
  { code: "MO", name: "Missouri", city: "Springfield" },
  { code: "AR", name: "Arkansas", city: "Little Rock" },
  { code: "CO", name: "Colorado", city: "Denver" },
];

const PRODUCTS = [
  "Term Life",
  "Whole Life",
  "Indexed Universal Life",
  "Final Expense",
  "Mortgage Protection",
  "Annuity",
];

const SOURCES = [
  "Referral",
  "Facebook Ads",
  "Google Ads",
  "Aged Lead List",
  "Cold Call",
  "Website Opt-In",
  "Direct Mail",
];

const STAGES = [
  "New",
  "Contacted",
  "Quoted",
  "Application",
  "Underwriting",
  "Issued",
  "Lost",
];

const OPEN_STAGES = ["New", "Contacted", "Quoted", "Application", "Underwriting"];

const FIRST_NAMES = [
  "James","Mary","Robert","Patricia","John","Jennifer","Michael","Linda","David","Elizabeth",
  "William","Barbara","Richard","Susan","Joseph","Jessica","Thomas","Sarah","Charles","Karen",
  "Christopher","Nancy","Daniel","Lisa","Matthew","Betty","Anthony","Margaret","Mark","Sandra",
  "Donald","Ashley","Steven","Kimberly","Paul","Emily","Andrew","Donna","Joshua","Michelle",
  "Kenneth","Dorothy","Kevin","Carol","Brian","Amanda","George","Melissa","Timothy","Deborah",
  "Ronald","Stephanie","Edward","Rebecca","Jason","Sharon","Jeffrey","Laura","Ryan","Cynthia",
];

const LAST_NAMES = [
  "Smith","Johnson","Williams","Brown","Jones","Garcia","Miller","Davis","Rodriguez","Martinez",
  "Hernandez","Lopez","Gonzalez","Wilson","Anderson","Thomas","Taylor","Moore","Jackson","Martin",
  "Lee","Perez","Thompson","White","Harris","Sanchez","Clark","Ramirez","Lewis","Robinson",
  "Walker","Young","Allen","King","Wright","Scott","Torres","Nguyen","Hill","Flores",
];

function rand(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pick(arr) {
  return arr[rand(0, arr.length - 1)];
}

function uid() {
  return "ld_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 9);
}

function daysAgoISO(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}

function daysFromNowISO(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

function weightedStage() {
  // funnel-shaped distribution: more at top, fewer as it narrows, plus closed outcomes
  const table = [
    ["New", 24],
    ["Contacted", 20],
    ["Quoted", 16],
    ["Application", 10],
    ["Underwriting", 8],
    ["Issued", 14],
    ["Lost", 8],
  ];
  const total = table.reduce((s, [, w]) => s + w, 0);
  let r = rand(1, total);
  for (const [stage, w] of table) {
    if (r <= w) return stage;
    r -= w;
  }
  return "New";
}

function makeLead(state) {
  const first = pick(FIRST_NAMES);
  const last = pick(LAST_NAMES);
  const stage = weightedStage();
  const createdDaysAgo = rand(0, 75);
  const product = pick(PRODUCTS);
  const coverage = product === "Final Expense" ? rand(5, 25) * 1000 : rand(10, 100) * 10000;
  const premium =
    product === "Final Expense"
      ? rand(35, 120)
      : product === "Annuity"
      ? rand(150, 600)
      : Math.round((coverage / 1000) * (rand(4, 12) / 10) * 10) / 10 + rand(10, 40);

  const isClosed = stage === "Issued" || stage === "Lost";
  const nextFollowUp = isClosed
    ? null
    : Math.random() < 0.7
    ? rand(0, 1) === 0
      ? daysAgoISO(rand(0, 4)) // overdue
      : daysFromNowISO(rand(0, 10)) // upcoming
    : null;

  return {
    id: uid(),
    firstName: first,
    lastName: last,
    phone: `(${rand(200, 989)}) ${rand(200, 989)}-${String(rand(0, 9999)).padStart(4, "0")}`,
    email: `${first.toLowerCase()}.${last.toLowerCase()}${rand(1, 99)}@example.com`,
    state: state.code,
    city: state.city,
    age: rand(24, 68),
    product,
    source: pick(SOURCES),
    stage,
    premium,
    coverage,
    createdAt: daysAgoISO(createdDaysAgo),
    nextFollowUp,
    notes: "",
  };
}

function generateSeedLeads() {
  const leads = [];
  LICENSED_STATES.forEach((state) => {
    const count = rand(6, 14);
    for (let i = 0; i < count; i++) {
      leads.push(makeLead(state));
    }
  });
  return leads;
}

const CrmStore = {
  getLeads() {
    const raw = localStorage.getItem(CRM_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  },

  saveLeads(leads) {
    localStorage.setItem(CRM_STORAGE_KEY, JSON.stringify(leads));
  },

  ensureSeeded() {
    if (!localStorage.getItem(CRM_SEED_FLAG_KEY)) {
      const leads = generateSeedLeads();
      this.saveLeads(leads);
      localStorage.setItem(CRM_SEED_FLAG_KEY, "1");
    }
  },

  resetDemoData() {
    const leads = generateSeedLeads();
    this.saveLeads(leads);
    localStorage.setItem(CRM_SEED_FLAG_KEY, "1");
    return leads;
  },

  addLead(lead) {
    const leads = this.getLeads();
    lead.id = uid();
    lead.createdAt = new Date().toISOString();
    leads.unshift(lead);
    this.saveLeads(leads);
    return lead;
  },

  updateLead(id, patch) {
    const leads = this.getLeads();
    const idx = leads.findIndex((l) => l.id === id);
    if (idx !== -1) {
      leads[idx] = { ...leads[idx], ...patch };
      this.saveLeads(leads);
      return leads[idx];
    }
    return null;
  },

  deleteLead(id) {
    const leads = this.getLeads().filter((l) => l.id !== id);
    this.saveLeads(leads);
  },
};
