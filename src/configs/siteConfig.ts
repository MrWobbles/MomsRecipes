import type { FlowTableMatrix, SiteConfig } from "../types/recipe.js";

/**
 * Reference diagram used only on the Flow-Table Guide (/submit.html) and Homepage
 * diagram explanation — NOT in the recipe catalogue (`recipes: []`).
 */
export const EXAMPLE_FLOW_TABLE: FlowTableMatrix = {
  prepBanners: [
    "Butter and flour an 8x8-in pan",
    "Preheat oven to 350°F (170°C)",
  ],
  columnCount: 5,
  ingredients: [
    {
      id: "ex-butter",
      amountText: "4 oz",
      baseAmount: 4,
      unit: "oz",
      metricText: "115 g",
      baseMetric: 115,
      metricUnit: "g",
      item: "unsalted butter",
    },
    {
      id: "ex-sugar",
      amountText: "1 cup",
      baseAmount: 1,
      unit: "cup",
      metricText: "200 g",
      baseMetric: 200,
      metricUnit: "g",
      item: "sugar",
    },
    {
      id: "ex-vanilla",
      amountText: "1/4 tsp.",
      baseAmount: 0.25,
      unit: "tsp.",
      metricText: "2.5 mL",
      baseMetric: 2.5,
      metricUnit: "mL",
      item: "vanilla extract",
    },
    {
      id: "ex-espresso",
      amountText: "1 shot",
      baseAmount: 1,
      unit: "shot",
      metricText: "4 Tbs; 60 mL",
      baseMetric: 60,
      metricUnit: "mL",
      item: "fresh brewed espresso or very strong coffee",
    },
    {
      id: "ex-eggs",
      amountText: "2 large",
      baseAmount: 2,
      unit: "large",
      metricText: "100 g",
      baseMetric: 100,
      metricUnit: "g",
      item: "eggs",
    },
    {
      id: "ex-flour",
      amountText: "1/2 cup",
      baseAmount: 0.5,
      unit: "cup",
      metricText: "80 g",
      baseMetric: 80,
      metricUnit: "g",
      item: "all-purpose flour",
    },
    {
      id: "ex-cocoa",
      amountText: "1/3 cup",
      baseAmount: 0.333,
      unit: "cup",
      metricText: "80 g",
      baseMetric: 80,
      metricUnit: "g",
      item: "Hershey's cocoa powder",
    },
    {
      id: "ex-soda",
      amountText: "1/4 tsp.",
      baseAmount: 0.25,
      unit: "tsp.",
      metricText: "1.3 g",
      baseMetric: 1.3,
      metricUnit: "g",
      item: "baking soda",
    },
    {
      id: "ex-salt",
      amountText: "1/4 tsp.",
      baseAmount: 0.25,
      unit: "tsp.",
      metricText: "1.5 g",
      baseMetric: 1.5,
      metricUnit: "g",
      item: "table salt",
    },
  ],
  actions: [
    {
      id: "ex-act-melt",
      columnIndex: 0,
      startRow: 0,
      endRow: 0,
      verb: "melt",
    },
    {
      id: "ex-act-mix-1",
      columnIndex: 1,
      startRow: 0,
      endRow: 3,
      verb: "mix",
    },
    {
      id: "ex-act-mix-2",
      columnIndex: 2,
      startRow: 0,
      endRow: 4,
      verb: "mix",
    },
    {
      id: "ex-act-fold",
      columnIndex: 3,
      startRow: 0,
      endRow: 8,
      verb: "fold in",
    },
    {
      id: "ex-act-bake",
      columnIndex: 4,
      startRow: 0,
      endRow: 8,
      verb: "bake",
      detail: "350°F\n(170°C)\n30 to 40\nmin",
    },
  ],
};

export const SITE_CONFIG: SiteConfig = {
  siteName: "Mom's Recipes",
  domain: "momsrecipebox.org",
  tagline: "Heirloom family recipes in step-by-step ingredient flow tables.",
  navLinks: [
    { label: "Home", href: "/index.html", routeId: "home" },
    { label: "Recipes", href: "/recipes.html", routeId: "recipes" },
    { label: "Walmart Cart", href: "/cart.html", routeId: "cart" },
    { label: "Flow-Table Guide", href: "/submit.html", routeId: "submit" },
  ],
  cooks: [],
  recipes: [],
  faqs: [
    {
      id: "faq-1",
      question: "How do I read the horizontal recipe flow table?",
      answer:
        "Read top-to-bottom for prep banners, then scan left-to-right across the ingredient rows. Whenever a step cell on the right spans multiple rows vertically, combine or perform that action ('melt', 'mix', 'fold in', 'bake') on all the rows it covers!",
    },
    {
      id: "faq-2",
      question: "Why does the flow table work better than a normal recipe?",
      answer:
        "Traditional recipes force your eyes to jump back and forth between a top ingredient list and dense paragraphs below. The flow table aligns every measurement directly to the left of the exact step where it enters the bowl.",
    },
    {
      id: "faq-3",
      question: "Can I scale a recipe or check off ingredients while I cook?",
      answer:
        "Yes! Every flow table includes ½×, 1×, and 2× batch scaling buttons that recalculate both US volume and metric gram weights automatically, plus interactive row checkboxes and action column highlights.",
    },
    {
      id: "faq-4",
      question: "Can I print a flow-table card for my kitchen binder?",
      answer:
        "Yes — click 'Print Table' above any flow table. Our print stylesheet strips navigation and chrome so the green-bordered table prints cleanly on a single sheet.",
    },
  ],
};
