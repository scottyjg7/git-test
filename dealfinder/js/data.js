/* ============================================================
   Deal Finder — Data Layer
   Target markets, verified source directories, financing
   partners, seed deal generation, and localStorage persistence.
   ============================================================ */

const DF_STORAGE_KEY = "dealfinder_deals_v1";
const DF_SEED_FLAG_KEY = "dealfinder_seeded_v1";

/* ---------------- Target markets ---------------- */
/* Rent figures are rough planning estimates only — always confirm
   the real Payment Standard / FMR with HUD or the local PHA. */

const MARKETS = [
  {
    code: "MIAMIDADE_FL",
    county: "Miami-Dade County",
    state: "FL",
    region: "South Florida",
    city: "Miami",
    rentRange: [1600, 2200],
  },
  {
    code: "BROWARD_FL",
    county: "Broward County",
    state: "FL",
    region: "South Florida",
    city: "Fort Lauderdale",
    rentRange: [1700, 2300],
  },
  {
    code: "PALMBEACH_FL",
    county: "Palm Beach County",
    state: "FL",
    region: "South Florida",
    city: "West Palm Beach",
    rentRange: [1700, 2400],
  },
  {
    code: "LEE_FL",
    county: "Lee County",
    state: "FL",
    region: "Southwest Florida",
    city: "Fort Myers",
    rentRange: [1500, 2100],
  },
  {
    code: "LEE_SANIBEL_FL",
    county: "Lee County",
    state: "FL",
    region: "Southwest Florida",
    city: "Sanibel",
    rentRange: [1800, 2600],
  },
  {
    code: "ORANGE_FL",
    county: "Orange County",
    state: "FL",
    region: "Central Florida",
    city: "Orlando",
    rentRange: [1500, 1900],
  },
  {
    code: "POLK_FL",
    county: "Polk County",
    state: "FL",
    region: "Central Florida",
    city: "Winter Haven",
    rentRange: [1300, 1700],
  },
  {
    code: "CUYAHOGA_OH",
    county: "Cuyahoga County",
    state: "OH",
    region: "Cleveland Metro",
    city: "Cleveland",
    rentRange: [900, 1300],
  },
  {
    code: "JEFFERSON_AR",
    county: "Jefferson County",
    state: "AR",
    region: "Pine Bluff",
    city: "Pine Bluff",
    rentRange: [650, 950],
  },
];

const SOURCE_TYPES = ["Tax Deed Sale", "Sheriff Sale", "Gov/HUD Auction", "Short Sale", "MLS Deep Discount"];

const DEAL_STATUSES = ["Watching", "Researching Title", "Bid Submitted", "Won", "Closed", "Lost"];
const OPEN_DEAL_STATUSES = ["Watching", "Researching Title", "Bid Submitted", "Won"];

/* ---------------- Verified official source directory ---------------- */
/* Every link below was checked against a live web search before being
   hardcoded. County auction platforms and rules change — always confirm
   dates/deposits on the official site before bidding. */

const OFFICIAL_SOURCES = [
  {
    market: "Miami-Dade County, FL",
    tag: "South Florida",
    links: [
      { label: "Miami-Dade Clerk — Property Tax Deeds", url: "https://www.miamidadeclerk.gov/clerk/property-tax-deeds.page", type: "Tax Deed Sale" },
      { label: "Miami-Dade Tax Collector — Tax Deed Applications", url: "https://mdctaxcollector.gov/tax-deed-applications-and-deedexpress", type: "Tax Deed Sale" },
    ],
  },
  {
    market: "Broward County, FL",
    tag: "South Florida",
    links: [
      { label: "Broward County — Lands Available for Taxes", url: "https://www.broward.org/RecordsTaxesTreasury/TaxesFees/Pages/LandsAvailableforTaxes.aspx", type: "Tax Deed Sale" },
    ],
  },
  {
    market: "Palm Beach County, FL",
    tag: "South Florida",
    links: [
      { label: "Palm Beach Clerk & Comptroller — Tax Deeds", url: "https://www.mypalmbeachclerk.com/departments/courts/tax-deeds", type: "Tax Deed Sale" },
    ],
  },
  {
    market: "Lee County, FL (Fort Myers / Sanibel)",
    tag: "Southwest Florida",
    links: [
      { label: "Lee County Clerk of Court — Tax Deed Sales", url: "https://www.leeclerk.org/departments/courts/property-sales/tax-deed-sales", type: "Tax Deed Sale" },
      { label: "Lee County Tax Collector", url: "https://leetc.com/", type: "Tax Deed Sale" },
    ],
  },
  {
    market: "Orange County, FL (Orlando)",
    tag: "Central Florida",
    links: [
      { label: "Orange County Comptroller — Tax Deed Sales", url: "https://www.occompt.com/191/Tax-Deed-Sales", type: "Tax Deed Sale" },
    ],
  },
  {
    market: "Polk County, FL (Winter Haven)",
    tag: "Central Florida",
    links: [
      { label: "Polk County Clerk — Tax Deeds", url: "https://www.polkclerkfl.gov/189/Tax-Deeds", type: "Tax Deed Sale" },
      { label: "RealTDA — Polk County Tax Deed Auctions", url: "https://www.realtda.com/", type: "Tax Deed Sale" },
    ],
  },
  {
    market: "Cuyahoga County, OH (Cleveland)",
    tag: "Cleveland Metro",
    links: [
      { label: "Cuyahoga County Sheriff — Foreclosure Sales", url: "https://cuyahogacounty.gov/sheriff/civil/foreclosure-sales", type: "Sheriff Sale" },
      { label: "Cuyahoga County Sheriff Sale Auction (bidding site)", url: "https://cuyahoga.sheriffsaleauction.ohio.gov/", type: "Sheriff Sale" },
    ],
  },
  {
    market: "Jefferson County, AR (Pine Bluff)",
    tag: "Arkansas",
    links: [
      { label: "AR Commissioner of State Lands — Auction Catalog", url: "https://cosl.org/Home/Contents", type: "Gov/HUD Auction" },
      { label: "AR Commissioner of State Lands — Jefferson Co. Post-Auction List", url: "https://cosl.org/Home/PostAuctionView?county=JEFFERSON", type: "Gov/HUD Auction" },
    ],
  },
  {
    market: "Any other Florida county",
    tag: "Statewide",
    links: [
      { label: "Florida Court Clerks & Comptrollers — Find a Clerk", url: "https://www.flclerks.com/page/findaclerk", type: "Tax Deed Sale" },
    ],
  },
];

/* ---------------- National deal-sourcing platforms ---------------- */

const DEAL_PLATFORMS = [
  { name: "HUD Home Store", url: "https://www.hudhomestore.gov/", desc: "Official U.S. government listing site for HUD-owned (foreclosed FHA) homes — often the cheapest REO inventory. Bids must go through a HUD-registered broker.", type: "Gov/HUD Auction" },
  { name: "Bid4Assets", url: "https://www.bid4assets.com/county-tax-sales", desc: "Runs online tax deed, sheriff, and government surplus auctions for 100+ counties nationwide.", type: "Tax Deed Sale" },
  { name: "Auction.com", url: "https://www.auction.com/", desc: "The largest foreclosure / bank-owned auction marketplace — filter by price and state.", type: "Gov/HUD Auction" },
  { name: "Xome", url: "https://www.xome.com/auctions/foreclosuresales", desc: "Foreclosure and REO auction platform, often lists inventory Auction.com doesn't have.", type: "Gov/HUD Auction" },
  { name: "Hubzu", url: "https://www.hubzu.com/foreclosures", desc: "Online real estate auctions for foreclosed and bank-owned homes.", type: "Gov/HUD Auction" },
  { name: "RealtyTrac", url: "https://www.realtytrac.com/", desc: "Foreclosure and pre-foreclosure data aggregator with auction dates and distress indicators.", type: "Gov/HUD Auction" },
  { name: "Foreclosure.com", url: "https://www.foreclosure.com/", desc: "Large national database of pre-foreclosures, auctions, and bank-owned listings.", type: "Gov/HUD Auction" },
  { name: "PropStream", url: "https://www.propstream.com/", desc: "Investor data platform — 160M+ properties, distress/absentee-owner lead lists, skip tracing.", type: "MLS Deep Discount" },
  { name: "DealMachine", url: "https://www.dealmachine.com/", desc: "Off-market deal sourcing — driving-for-dollars, owner skip tracing, direct-mail campaigns.", type: "MLS Deep Discount" },
];

/* ---------------- Financing partners ---------------- */

const FINANCING_PARTNERS = [
  {
    category: "DSCR / Buy-and-Hold Rental Loans",
    desc: "Qualify off the property's rent, not your personal income — a fit for Section 8 buy-and-hold plays.",
    lenders: [
      { name: "Visio Lending", url: "https://www.visiolending.com/", desc: "One of the most established DSCR lenders for single-family rental portfolios, including Section 8 properties." },
      { name: "Lima One Capital", url: "https://www.limaone.com/", desc: "DSCR and portfolio/blanket loans — strong for investors scaling past a few doors." },
      { name: "Kiavi", url: "https://www.kiavi.com/", desc: "Fully digital DSCR and bridge lending with fast closes for experienced investors." },
    ],
  },
  {
    category: "Hard Money / Fix-and-Flip",
    desc: "Short-term rehab capital for distressed tax deed, sheriff sale, or auction buys that need work before renting or reselling.",
    lenders: [
      { name: "RCN Capital", url: "https://www.rcncapital.com/", desc: "Purchase + rehab and bridge loans for non-owner-occupied properties; also offers DSCR." },
      { name: "New Silver", url: "https://newsilver.com/", desc: "Tech-forward hard money lender, known for fast underwriting and close times as short as ~5 days." },
      { name: "Groundfloor", url: "https://www.groundfloor.com/", desc: "Crowdfunded fix-and-flip financing — an alternative path if you don't fit traditional hard-money criteria." },
    ],
  },
];

const FMR_LOOKUP_URL = "https://www.huduser.gov/portal/datasets/fmr.html";

/* ---------------- Helpers ---------------- */

function dfRand(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}
function dfPick(arr) {
  return arr[dfRand(0, arr.length - 1)];
}
function dfUid() {
  return "dl_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 9);
}
function dfDaysAgoISO(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString();
}
function dfDaysFromNowISO(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString();
}

const STREET_NAMES = [
  "Maple", "Oak", "Cedar", "Pine", "Elm", "Palm", "Sunset", "Highland", "Magnolia", "Live Oak",
  "Riverside", "Lakeview", "Orange Blossom", "Bayshore", "Coral", "Willow", "Hickory", "Grove", "Sherman", "Union",
];
const STREET_TYPES = ["St", "Ave", "Dr", "Ln", "Ct", "Rd", "Way", "Blvd"];

function weightedSourceType() {
  const table = [
    ["Tax Deed Sale", 32],
    ["Sheriff Sale", 24],
    ["Gov/HUD Auction", 18],
    ["Short Sale", 14],
    ["MLS Deep Discount", 12],
  ];
  const total = table.reduce((s, [, w]) => s + w, 0);
  let r = dfRand(1, total);
  for (const [t, w] of table) {
    if (r <= w) return t;
    r -= w;
  }
  return "Tax Deed Sale";
}

function weightedStatus() {
  const table = [
    ["Watching", 38],
    ["Researching Title", 20],
    ["Bid Submitted", 14],
    ["Won", 8],
    ["Closed", 10],
    ["Lost", 10],
  ];
  const total = table.reduce((s, [, w]) => s + w, 0);
  let r = dfRand(1, total);
  for (const [s, w] of table) {
    if (r <= w) return s;
    r -= w;
  }
  return "Watching";
}

function makeDeal(market) {
  const status = weightedStatus();
  const isClosedOut = status === "Closed" || status === "Lost" || status === "Won";
  const price = Math.random() < 0.62 ? dfRand(2500, 30000) : dfRand(30001, 50000);
  const beds = dfRand(1, 2) === 1 ? dfRand(2, 3) : 3;
  const sqft = dfRand(700, 1700);
  const arv = Math.round(price * (dfRand(180, 340) / 100) / 500) * 500;
  const rent = dfRand(market.rentRange[0], market.rentRange[1]);
  const source = weightedSourceType();
  const createdDaysAgo = dfRand(0, 60);

  const auctionDate = isClosedOut ? null : dfDaysFromNowISO(dfRand(2, 45));

  return {
    id: dfUid(),
    address: `${dfRand(100, 9899)} ${dfPick(STREET_NAMES)} ${dfPick(STREET_TYPES)}`,
    city: market.city,
    county: market.county,
    state: market.state,
    marketCode: market.code,
    source,
    status,
    price,
    beds,
    sqft,
    arv,
    estRent: rent,
    auctionDate,
    link: "",
    notes: "",
    createdAt: dfDaysAgoISO(createdDaysAgo),
  };
}

function generateSeedDeals() {
  const deals = [];
  MARKETS.forEach((market) => {
    const count = dfRand(5, 9);
    for (let i = 0; i < count; i++) {
      deals.push(makeDeal(market));
    }
  });
  return deals;
}

const DealStore = {
  getDeals() {
    const raw = localStorage.getItem(DF_STORAGE_KEY);
    return raw ? JSON.parse(raw) : [];
  },
  saveDeals(deals) {
    localStorage.setItem(DF_STORAGE_KEY, JSON.stringify(deals));
  },
  ensureSeeded() {
    if (!localStorage.getItem(DF_SEED_FLAG_KEY)) {
      this.saveDeals(generateSeedDeals());
      localStorage.setItem(DF_SEED_FLAG_KEY, "1");
    }
  },
  resetDemoData() {
    const deals = generateSeedDeals();
    this.saveDeals(deals);
    localStorage.setItem(DF_SEED_FLAG_KEY, "1");
    return deals;
  },
  addDeal(deal) {
    const deals = this.getDeals();
    deal.id = dfUid();
    deal.createdAt = new Date().toISOString();
    deals.unshift(deal);
    this.saveDeals(deals);
    return deal;
  },
  updateDeal(id, patch) {
    const deals = this.getDeals();
    const idx = deals.findIndex((d) => d.id === id);
    if (idx !== -1) {
      deals[idx] = { ...deals[idx], ...patch };
      this.saveDeals(deals);
      return deals[idx];
    }
    return null;
  },
  deleteDeal(id) {
    this.saveDeals(this.getDeals().filter((d) => d.id !== id));
  },
};
