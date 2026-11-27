# Mom's Recipes (`moms-recipes`)

Heirloom family recipes formatted in the **horizontal ingredient-to-action flow table** (the *Cooking For Engineers* tabular format where ingredients sit on the left and each mixing, folding, and baking step spans vertically across the rows it combines to the right).

Built on the **`shepherd-sites` architecture**:
- **Vite 6** Multi-Page Application (`index.html`, `recipes.html`, `recipe.html`, `submit.html`, `about.html`, `contact.html`, `privacy.html`, `terms.html`, `404.html`)
- **Strict TypeScript** (`tsc --noEmit` enforced on build, zero `any`, explicit `.js` ESM imports)
- **Dart Sass (`sass-embedded`)** following **SMACSS + Namespaced BEM (`mr-`)** with `:root` design tokens and mobile-first breakpoints (`$bp-md`, `$bp-nav`, `$bp-lg`)
- **Zod v4** runtime schema validation (`src/schemas/recipeSchema.ts`)
- **Cloudflare Workers with Static Assets**, `HTMLRewriter` Edge SEO, KV, and R2 (`worker/index.ts`, `wrangler.toml`)
- **WCAG 2.2 Level AA** accessible landmarks, keyboard-operable flow-table cells, ARIA tabs/accordions, high-contrast tokens, and `prefers-reduced-motion` support

---

## How the Recipe Flow Table Works (`src/components/RecipeFlowTable.ts`)

Each recipe defines a `FlowTableMatrix`:
1. **`prepBanners`**: Full-width header rows spanning across the top of the table (e.g., `"Butter and flour an 8x8-in pan"`, `"Preheat oven to 350°F (170°C)"`).
2. **`ingredients`**: Left-hand rows with both US volume (`4 oz`, `1 cup`, `1/4 tsp.`) and metric weights (`115 g`, `200 g`, `2.5 mL`), scalable dynamically across **½×**, **1×**, and **2×** batches.
3. **`actions`**: Right-hand step columns (`columnIndex`, `startRow`..`endRow`) that automatically compute HTML `<td rowspan="N">` cells so `"melt"`, `"mix"`, `"fold in"`, and `"bake 350°F (170°C) 30 to 40 min"` align directly to the right of the exact ingredients they combine.

---

## Cloudflare Setup & Provisioning Commands

1. **Authenticate Wrangler**:
   ```bash
   npx wrangler login
   npx wrangler whoami
   ```
2. **Create KV Namespaces** (copy the returned `id` values into `wrangler.toml`):
   ```bash
   npx wrangler kv namespace create USERS_KV
   npx wrangler kv namespace create TENANTS_KV
   ```
3. **Create R2 Buckets**:
   ```bash
   npx wrangler r2 bucket create moms-recipes-backups-r2
   npx wrangler r2 bucket create moms-recipes-media-r2
   ```
4. **Configure Local Development Secrets**:
   Copy `.dev.vars.example` to `.dev.vars` (gitignored):
   ```bash
   cp .dev.vars.example .dev.vars
   ```
5. **Configure Production Secrets**:
   ```bash
   npx wrangler secret put JWT_SECRET
   npx wrangler secret put SIGNUP_INVITE_CODE
   npx wrangler secret put SUPERADMIN_EMAILS
   npx wrangler secret put AGENT_API_KEY
   npx wrangler secret put APPROVAL_SIGNING_SECRET
   ```
6. **Local Development & Deployment**:
   ```bash
   # Fast frontend hot-reload (Vite):
   npm run dev

   # Full-stack local Cloudflare Worker + Static Assets + KV/R2 emulation:
   npm run build && npx wrangler dev

   # Production type-check, build, and deploy:
   npm run build && npx wrangler deploy
   ```
