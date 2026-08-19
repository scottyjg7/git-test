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

function uid() {
  return "ld_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 9);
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
      this.saveLeads([]);
      localStorage.setItem(CRM_SEED_FLAG_KEY, "1");
    }
  },

  clearAllLeads() {
    this.saveLeads([]);
    return [];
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
