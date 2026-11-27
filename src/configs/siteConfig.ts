import type { SiteConfig } from "../types/recipe.js";
import { FEATURED_RECIPES } from "./featuredRecipes.js";
import { MORE_RECIPES } from "./moreRecipes.js";

export const SITE_CONFIG: SiteConfig = {
  siteName: "Mom's Recipes",
  domain: "momsrecipebox.org",
  tagline: "Heirloom family recipes in step-by-step ingredient flow tables.",
  navLinks: [
    { label: "Home", href: "/index.html", routeId: "home" },
    { label: "Recipes", href: "/recipes.html", routeId: "recipes" },
    { label: "Flow-Table Guide", href: "/submit.html", routeId: "submit" },
    { label: "Our Kitchen", href: "/about.html", routeId: "about" },
    { label: "Contact", href: "/contact.html", routeId: "contact" },
  ],
  cooks: [
    {
      id: "cook-mom",
      name: "Mom (Evelyn)",
      role: "Chief Baker & Flow-Table Keeper",
      specialtyTag: "38 recipes",
      tone: "sage",
      photoUrl:
        "https://images.pexels.com/photos/1181742/pexels-photo-1181742.jpeg?auto=compress&cs=tinysrgb&w=600&h=680&fit=crop",
      photoAlt: "Portrait of Mom (Evelyn) smiling at her kitchen counter",
      bio: "Started redrawing her index cards into green-bordered flow tables in 2006 so nobody would ever forget the baking soda again.",
      recipeCount: 38,
      yearsCooking: 42,
    },
    {
      id: "cook-dad",
      name: "Dad (Arthur)",
      role: "Saturday Griddle & Roast Master",
      specialtyTag: "24 recipes",
      tone: "peach",
      photoUrl:
        "https://images.pexels.com/photos/7752846/pexels-photo-7752846.jpeg?auto=compress&cs=tinysrgb&w=600&h=680&fit=crop",
      photoAlt: "Portrait of Dad (Arthur) wearing glasses and smiling",
      bio: "Measures everything to the gram, preheats his cast iron for 20 minutes, and swears by lumpy buttermilk pancake batter.",
      recipeCount: 24,
      yearsCooking: 39,
    },
    {
      id: "cook-elena",
      name: "Aunt Elena",
      role: "Sunday Pasta & Sauce Keeper",
      specialtyTag: "19 recipes",
      tone: "sage",
      photoUrl:
        "https://images.pexels.com/photos/7516387/pexels-photo-7516387.jpeg?auto=compress&cs=tinysrgb&w=600&h=680&fit=crop",
      photoAlt: "Portrait of Aunt Elena smiling in a bright room",
      bio: "Teaches the parts old cookbooks skip: cold-oil garlic infusions, pasta water emulsions, and resting lasagna before slicing.",
      recipeCount: 19,
      yearsCooking: 28,
    },
    {
      id: "cook-tunde",
      name: "Uncle Tunde",
      role: "Cast-Iron & Skillet Specialist",
      specialtyTag: "16 recipes",
      tone: "peach",
      photoUrl:
        "https://images.pexels.com/photos/27268204/pexels-photo-27268204.jpeg?auto=compress&cs=tinysrgb&w=600&h=680&fit=crop",
      photoAlt: "Portrait of Uncle Tunde smiling in a white shirt",
      bio: "Browns butter right inside the skillet before baking cornbread and roasts lemon-thyme chicken every Sunday evening.",
      recipeCount: 16,
      yearsCooking: 22,
    },
  ],
  recipes: [...FEATURED_RECIPES, ...MORE_RECIPES],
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
        "Yes — click 'Print Recipe Table' above any flow table. Our print stylesheet strips navigation and sidebars so the green-bordered table prints cleanly on a single sheet.",
    },
  ],
};
