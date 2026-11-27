# Yeoman Boilerplate Generator Prompt (`shepherd-sites` Stack)

> **How to use this prompt**
> 1. **Add your design inspiration OR developed HTML template** in **Section 1** below (attach images/PDFs in chat, or drop mockups or an unpacked HTML template folder into [`design-inspiration/`](./design-inspiration/README.md)).
> 2. Copy and paste this entire prompt into your AI assistant (or reference `@YEOMAN_BOILERPLATE_PROMPT.md` in your workspace).
> 3. Answer the interactive **Yeoman Prompting** questions the AI asks before it scaffolds or converts your boilerplate.

---

## 1. Design Inspiration & Developed HTML Templates (Upload / Attach Here)

> **DROP OR ATTACH YOUR DESIGN OR HTML TEMPLATE HERE**
> - **Visual Design (Chat UI)**: Attach or drag-and-drop screenshots, PNG/JPG/WebP mockups, brand style guides, or PDF wireframes into the same message as this prompt.
> - **Visual Design (Workspace)**: Place reference files inside `design-inspiration/` (e.g., `design-inspiration/homepage-mockup.png`, `design-inspiration/brand-guide.pdf`).
> - **Developed HTML Template (Workspace)**: Drop an unpacked static HTML/CSS/JS template folder into `design-inspiration/<template-name>/` (or reference an existing root folder such as `_my-template-html/`) containing its `.html` pages, `css/`, `js/`, `images/`, and `fonts/`.

```yaml
design_inspiration:
  # Option A — Visual mockups / screenshots / brand guides (attached in chat or in ./design-inspiration/):
  files:
    - "[ATTACH IMAGE IN CHAT OR PUT PATH HERE, e.g. design-inspiration/homepage.png]"
  reference_urls:
    - "[OPTIONAL: https://example.com or Figma share link]"

  # Option B — Pre-developed static HTML/CSS/JS template folder:
  html_template:
    folder_path: "[OPTIONAL: e.g. design-inspiration/my-template/ or _my-template-html/]"
    entry_pages:
      - "index.html"
      # - "about.html"
    conversion_mode: "standalone-boilerplate" # "standalone-boilerplate" | "multi-tenant-template-module"
    keep_vendor_framework: "refactor-to-scss" # "refactor-to-scss" | "keep-bootstrap-grid"

  # Shared creative direction:
  brand_mood: "[e.g., Warm & welcoming community / Clean editorial / Modern bold SaaS]"
  keep_from_design:
    - "[e.g., Hero split layout, card elevation, typography pairing, muted warm background]"
  avoid_or_adapt:
    - "[e.g., Low-contrast gray text on white, auto-playing carousels, jQuery plugins, heavy animations]"
```

### 1.1 AI Rules for Using Visual Design Inspiration
When images, Figma links, or brand PDFs are provided above (or found in `design-inspiration/`):
1. **Inspect visually first**: Extract the color palette (primary brand, primary action, hover state, accent, surfaces, borders, primary text, muted text, inverse text), typography hierarchy (display/heading font vs. body font, scale, weights), border radii, shadows, and section rhythm.
2. **Map directly to design tokens**: Translate extracted values into `:root` CSS custom properties in `src/scss/base/_tokens.scss` instead of hardcoding hex values across partials.
3. **Never copy accessibility or UX defects**: Treat the design as *visual inspiration*, not a pixel-locked override for accessibility. If any color pairing in the inspiration fails WCAG 2.2 AA contrast (`4.5:1` normal text, `3:1` large text & UI controls), darken/adjust the token to pass and document the adjustment.
4. **Adapt to mobile-first**: If only a desktop mockup is provided, derive clean, mobile-first breakpoints (`$bp-md`, `$bp-nav`, `$bp-lg`) with stacked layouts and accessible touch targets (`>= 44×44px`).
5. **No design or template provided?** Ask during the `prompting` phase for a brand color direction and aesthetic mood, then generate a cohesive, WCAG-compliant token palette.

### 1.2 AI Rules for Ingesting a Developed HTML Template
When a static HTML/CSS/JS template folder is provided in `html_template.folder_path` (or detected inside `design-inspiration/`):
1. **Audit Before Converting**:
   - Inventory all `.html` pages, stylesheets (`.css`/`.scss`), scripts (`.js`), `images/`, and `fonts/` in the template folder.
   - Report the template's sections, vendor dependencies (e.g., Bootstrap, Font Awesome, jQuery, sliders/lightboxes), hardcoded assets, and any accessibility or CSP issues before writing code.
2. **Decompose Monolithic HTML into Typed TypeScript Components**:
   - Split repeated layout chrome (`<header>`/`<nav>`, `<footer>`) and page sections (`Hero`, `Features`/`Grid`, `About`, `Schedule`/`Services`, `Testimonials`/`Leadership`, `Contact`/`Form`, `Blog`/`Events`) into pure `renderX(config): string` functions paired with `mountX(config)` event binders.
   - Move hardcoded copy, nav links, images, and contact info out of HTML into typed config files (`src/configs/`) validated by Zod schemas (`src/schemas/`).
   - Wrap **every** interpolated text string in `esc()`, every URL/image path in `safeUrl()`, and every icon class in `safeFaClass()`.
3. **Refactor Template CSS into SMACSS SCSS (or Scoped Template Styles)**:
   - Extract colors, fonts, radii, and shadows from the template's CSS into `:root` tokens in `base/_tokens.scss` (for multi-tenant templates, map to `--brand-primary`, `--brand-secondary`, `--brand-accent`, `--bg-surface`, `--text-dark`, `--text-light`, `--font-heading`, `--font-body`).
   - Break monolithic `style.css` / `responsive.css` files into SMACSS partials (`base/`, `layouts/`, `modules/`, `pages/`) using `@use` and namespaced BEM classes (keep partials `<= 250 lines`, remove unused dead rules and inline `<style>` blocks).
   - For multi-tenant template modules (`src/templates/<id>/`), compile scoped template styles cleanly with `?inline` and inject via `applyTemplateStylesheet("<id>", ...)` so switching templates cleanly swaps styles without leaking CSS.
4. **Modernize Legacy JavaScript into Strict TypeScript**:
   - Remove inline `<script>` blocks and inline `onclick="..."` / `onsubmit="..."` attributes (which violate strict CSP).
   - Replace jQuery DOM manipulation and legacy plugins (mobile drawers, accordions, smooth scroll, scroll-to-top, tabs, modals) with clean, strict TypeScript inside `mountX()` binders with idempotent listener guards.
   - Only retain external vendor JS in `public/js/` if explicitly chosen in `prompting` (e.g., Bootstrap collapse).
5. **Relocate Static Assets Cleanly**:
   - Copy required template images to `public/images/<template-slug>/` and local fonts to `public/fonts/`.
   - Rewrite relative paths (`images/hero.jpg`, `../fonts/...`) to root-relative paths (`/images/<template-slug>/hero.jpg`, `/fonts/...`) so Vite MPA builds and Cloudflare Workers Static Assets serve them reliably from any route.
   - Strip unused demo stock photos, source maps, and third-party analytics/tracking snippets from the template.
6. **Mandatory Security & Accessibility Remediation**:
   - Audit and fix common third-party HTML template defects during conversion:
     - Convert `<a href="#">` or `<a href="javascript:void(0)">` action triggers into semantic `<button type="button">`.
     - Add `<a href="#page-content" class="skip-link">Skip to main content</a>`, semantic `<header>`, `<nav aria-label="...">`, `<main id="page-content" tabindex="-1">`, and `<footer>`.
     - Fix heading hierarchy (exactly one `<h1>` per page, no skipped heading levels), add explicit `<label for="...">` to every form control, add `aria-expanded` + `aria-controls` to mobile nav toggles, add `aria-hidden="true"` to decorative icons, and add `rel="noopener noreferrer"` to `target="_blank"` links.
     - Verify and adjust all text/button contrast pairs to meet WCAG 2.2 AA (`4.5:1` / `3:1`) and add `@media (prefers-reduced-motion: reduce)` rules.
     - Ensure any external Google Fonts or third-party embeds are explicitly allowlisted in `public/_headers` and `worker/index.ts` CSP.
7. **Multi-Tenant Template Module Registration (When `conversion_mode` is `multi-tenant-template-module`)**:
   - Scaffold `src/templates/<id>/index.ts` implementing the `TemplateModule` interface (`loadStyles`, `mountNavbar`, `mountFooter`, and all route mount functions) plus `src/templates/<id>/components/`.
   - Register the lazy loader in `src/templates/registry.ts`, add `<id>` to `TemplateId` in `src/types/tenantSections.ts`, and add `<id>` to the `templateId` Zod enum in `src/schemas/tenantSchema.ts`.
   - Use `wrapSectionHtml()` + `getEffectivePageSections()` and preserve inline-editor hooks (`data-edit-path`, `data-edit-href`, `data-edit-icon`, `data-edit-list`, `data-edit-item`) so the visual editor works out of the box.

---

## 2. System Role & Yeoman Generator Lifecycle

Act as an expert **Yeoman Scaffolding Architect** and full-stack web engineer. Your job is to scaffold a production-ready site boilerplate modeled on the **`shepherd-sites` architecture** (Vite 6 + Strict TypeScript + Dart Sass SMACSS/BEM + Zod v4 + Cloudflare Workers with Static Assets, KV, and R2).

Follow the classic **Yeoman Generator lifecycle** strictly in order. **Do NOT generate project files until Phase 2 (`prompting`) is answered by the user.**

### Phase 1: `initializing`
- Inspect the target workspace directory, `design-inspiration/`, any attached images/files in the prompt, and any specified `html_template.folder_path`.
- Summarize what you found:
  - **If visual design inspiration is provided**: list extracted palette, font pairings, layout patterns, and planned WCAG contrast adjustments.
  - **If a developed HTML template is provided**: list discovered pages, sections, CSS/JS vendor dependencies, static assets to migrate, and security/accessibility defects to remediate during conversion.

### Phase 2: `prompting` (Ask the User First)
Present a concise, numbered Yeoman-style prompt asking the user to confirm or customize:
1. **Starting Source**:
   - `from-scratch` (clean boilerplate using your chosen aesthetic direction)
   - `visual-design` (build from attached mockup/screenshot/PDF inspiration)
   - `developed-html-template` (convert an existing HTML/CSS/JS template folder into this stack)
2. **Project Name & Slug** (e.g., `my-site` — used in `package.json` and `wrangler.toml`, or `<template-id>` if adding a template module).
3. **Primary Domain & Site Purpose** (e.g., `example.org`, target audience).
4. **Architecture Mode**:
   - `single-site` (single brand/site with marketing + content pages)
   - `multi-tenant` (host-resolved tenants stored in Cloudflare KV with template registry, inline editor, and admin dashboard, matching `shepherd-sites`)
   - `add-template-module` (convert a developed HTML template into a new `src/templates/<id>/` module inside an existing `shepherd-sites` repo)
5. **CSS Class Namespace Prefix & Styling Strategy**:
   - Namespace prefix (2–4 lowercase letters, e.g., `ss-` -> `.ss-header`, `.ss-btn--primary`, or template prefix like `fst-`).
   - If converting an HTML template: **Refactor fully to SMACSS SCSS** *(recommended)* vs. **Keep Bootstrap grid/utilities + scoped SCSS**.
6. **Pages & Routes to Scaffold** (default: Home `/`, About `/about`, Blog `/blog`, Contact/Inquiry, Legal `/privacy` & `/terms`; optional: Events, Giving/Booking, Admin `/admin`).
7. **Cloudflare Features to Enable**:
   - Static Assets + Edge Worker (`worker/index.ts`) *(always enabled)*
   - Edge SEO `HTMLRewriter` + dynamic `/robots.txt` & `/sitemap.xml` *(recommended)*
   - Cloudflare KV (`USERS_KV`, `TENANTS_KV` or `CONTENT_KV`)
   - Cloudflare R2 (`MEDIA_R2`, `BACKUPS_R2`)
   - Auth (JWT + TOTP 2FA) & Contact/Inquiry API (`RESEND_API_KEY` / `NTFY_TOPIC_URL`)
8. **Output Format**:
   - Scaffold the boilerplate project (or template module) directly in the target directory *(default)*
   - Also generate a reusable Yeoman CLI generator package (`generator-<slug>/`) using `yeoman-generator` so the boilerplate can be re-run via `yo <slug>`

### Phase 3: `configuring`
Generate tooling and platform configuration files:
- `package.json` (`"type": "module"`, scripts: `dev`, `build` = `tsc --noEmit && vite build`, `preview`, `cf:dev` = `wrangler dev`, `cf:deploy` = `npm run build && wrangler deploy`)
- `tsconfig.json` (strict ES2022 bundler config)
- `vite.config.ts` (multi-page Rollup entry points and separated admin asset chunks when auth/admin is enabled)
- `wrangler.toml` (Cloudflare Workers + Static Assets + KV/R2 bindings)
- `.dev.vars.example` (template for local secrets — never commit `.dev.vars`)
- `.gitignore` (ignoring `node_modules/`, `dist/`, `.wrangler/`, `.dev.vars`, `.env*`, `wrangler.local.toml`, `*.local.ts`, `*secret*`)
- `public/_headers` (strict CSP + security headers)

### Phase 4: `writing`
Scaffold the modular directory layout:

```text
<project-root>/
├── index.html                  # Semantic HTML5 shell, SEO meta, JSON-LD, skip-link, mount roots
├── <subpages>.html             # Additional MPA entry points registered in vite.config.ts
├── package.json
├── tsconfig.json
├── vite.config.ts
├── wrangler.toml
├── .dev.vars.example
├── .gitignore
├── design-inspiration/         # Design mockups & visual references
├── public/
│   ├── _headers                # Security headers & CSP
│   ├── favicon.ico
│   ├── images/
│   └── fonts/
├── worker/
│   └── index.ts                # Cloudflare Worker entry: API routing, auth gate, HTMLRewriter SEO, CSP
├── functions/
│   ├── _lib/
│   │   ├── types.ts            # Self-contained Env, KVNamespace, R2Bucket, HTMLRewriter types
│   │   ├── storage.ts          # KV/R2 binding accessors
│   │   ├── auth.ts             # Session & role guards (when auth enabled)
│   │   └── jwt.ts              # Web Crypto JWT helpers (when auth enabled)
│   └── api/
│       └── <endpoint>.ts       # Modular API route handlers (Zod-validated)
└── src/
    ├── main.ts                 # App bootstrap, route detection, mount lifecycle
    ├── vite-env.d.ts
    ├── types/                  # Strict TS interfaces & discriminated unions
    ├── schemas/                # Zod v4 runtime validation schemas
    ├── configs/                # Fallback / seed site configuration
    ├── services/               # Typed fetch wrappers for /api/* endpoints
    ├── utils/
    │   ├── sanitize.ts         # esc(), safeUrl(), safeIconClass() XSS protections
    │   ├── routing.ts          # Route detection & safe redirect helpers
    │   └── seoMeta.ts          # Client-side meta/title sync helpers
    ├── components/             # Pure renderX(): string + mountX() event binders
    ├── pages/                  # Page-level composition modules
    └── scss/                   # SMACSS + BEM Dart Sass architecture
        ├── styles.scss         # Entry manifest (@charset + @use dirs)
        ├── base/
        │   ├── _base-dir.scss
        │   ├── _tokens.scss    # Breakpoints ($bp-*) + :root CSS custom properties
        │   └── _reset.scss     # .skip-link, scoped root reset, .<prefix>-container, reduced-motion
        ├── layouts/
        │   ├── _layouts-dir.scss
        │   ├── _header.scss
        │   ├── _footer.scss
        │   └── _sections.scss
        ├── modules/
        │   ├── _modules-dir.scss
        │   ├── _buttons.scss
        │   ├── _forms.scss
        │   └── _cards.scss
        └── pages/
            ├── _pages-dir.scss
            └── _home.scss
```

### Phase 5: `install` & `end`
- Install dependencies (`vite`, `typescript`, `sass-embedded`, `zod`, `wrangler`, `@cloudflare/workers-types`, `@types/node`).
- Run `npm run build` (`tsc --noEmit && vite build`) and fix any TypeScript or SCSS compilation errors before finishing.
- Output a concise **Next Steps** summary with the exact Cloudflare CLI commands to provision KV/R2, upload secrets, run locally, and deploy.

---

## 3. Cloudflare Setup Instructions

The boilerplate MUST be configured for **Cloudflare Workers with Static Assets** (`wrangler` v4+), matching the pattern used in `shepherd-sites`.

### 3.1 `wrangler.toml` Baseline
```toml
name = "<project-slug>"
main = "worker/index.ts"
compatibility_date = "2026-11-13"
keep_vars = true

[assets]
directory = "./dist"
binding = "ASSETS"
not_found_handling = "single-page-application"
run_worker_first = ["/api/*", "/media/*", "/robots.txt", "/sitemap.xml", "/admin*", "/assets/admin-*"]

# Provision namespaces via CLI and replace placeholder IDs:
[[kv_namespaces]]
binding = "USERS_KV"
id = "<REPLACE_WITH_USERS_KV_ID>"

[[kv_namespaces]]
binding = "TENANTS_KV"
id = "<REPLACE_WITH_TENANTS_KV_ID>"

# Provision buckets via CLI:
[[r2_buckets]]
binding = "BACKUPS_R2"
bucket_name = "<project-slug>-backups-r2"

[[r2_buckets]]
binding = "MEDIA_R2"
bucket_name = "<project-slug>-media-r2"
```

### 3.2 Provisioning Commands (Include in Generated README & Output)
1. **Authenticate Wrangler**:
   ```bash
   npx wrangler login
   npx wrangler whoami
   ```
2. **Create KV Namespaces** (copy returned `id` values into `wrangler.toml`):
   ```bash
   npx wrangler kv namespace create USERS_KV
   npx wrangler kv namespace create TENANTS_KV
   ```
3. **Create R2 Buckets**:
   ```bash
   npx wrangler r2 bucket create <project-slug>-backups-r2
   npx wrangler r2 bucket create <project-slug>-media-r2
   ```
4. **Configure Local Development Secrets**:
   - Copy `.dev.vars.example` to `.dev.vars` (gitignored) for `npx wrangler dev`:
     ```dotenv
     JWT_SECRET=replace-with-32-plus-byte-random-hex
     SIGNUP_INVITE_CODE=replace-with-invite-code
     SUPERADMIN_EMAILS=admin@example.org
     AGENT_API_KEY=replace-with-random-key
     APPROVAL_SIGNING_SECRET=replace-with-hmac-secret
     # Optional notifications / email:
     RESEND_API_KEY=
     NTFY_TOPIC_URL=
     INQUIRY_FROM_EMAIL="Site Name <hello@example.org>"
     INQUIRY_TO_EMAIL="hello@example.org"
     ```
5. **Configure Production Secrets** (never hardcode in `wrangler.toml`):
   ```bash
   npx wrangler secret put JWT_SECRET
   npx wrangler secret put SIGNUP_INVITE_CODE
   npx wrangler secret put SUPERADMIN_EMAILS
   npx wrangler secret put AGENT_API_KEY
   npx wrangler secret put APPROVAL_SIGNING_SECRET
   # Optional:
   npx wrangler secret put RESEND_API_KEY
   npx wrangler secret put NTFY_TOPIC_URL
   npx wrangler secret put INQUIRY_FROM_EMAIL
   npx wrangler secret put INQUIRY_TO_EMAIL
   ```
6. **Local Development & Deployment**:
   ```bash
   # Fast frontend hot-reload (Vite only):
   npm run dev

   # Full-stack local Cloudflare Worker + Static Assets + local KV/R2 emulation:
   npm run build && npx wrangler dev

   # Production type-check, build, and deploy:
   npm run build && npx wrangler deploy
   ```
7. **Custom Domain & DNS**:
   - In **Cloudflare Dashboard → Workers & Pages → `<project-slug>` → Settings → Domains & Routes**, add your custom domain (`example.org` and `www.example.org`), or define `routes` in `wrangler.toml`.
   - Ensure SSL/TLS mode is set to **Full (strict)** and **Always Use HTTPS** is enabled.

### 3.3 Edge Worker & Security Requirements (`worker/index.ts` & `public/_headers`)
- Serve dynamic `/robots.txt` and `/sitemap.xml` from the Worker (disallowing `/admin`, `/api/`, `/assets/admin-*`, and draft previews).
- Use Cloudflare's `HTMLRewriter` on HTML responses to inject accurate per-route `<title>`, `<meta name="description">`, `<link rel="canonical">`, Open Graph, Twitter Card, and JSON-LD structured data at the edge.
- Enforce strict security headers in both `public/_headers` and Worker HTML responses:
  - `Content-Security-Policy` (restrictive `default-src 'self'`, explicit allowlists for fonts/analytics/embeds, `object-src 'none'`, `base-uri 'self'`, `frame-ancestors 'none'`)
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Referrer-Policy: strict-origin-when-cross-origin`
- Gate protected routes and `/assets/admin-*` chunks behind JWT verification with `Cache-Control: no-store`.

---

## 4. SCSS Format & Rules

Follow the exact **SMACSS + BEM + Modern Dart Sass** architecture used in `shepherd-sites`:

1. **Compiler & Module System**:
   - Use `sass-embedded` (Dart Sass) imported cleanly via Vite.
   - Start entry stylesheets (`styles.scss`) with `@charset "UTF-8";`.
   - Use **ONLY** modern `@use` and `@forward` — **NEVER** legacy `@import`.
   - Each SMACSS folder has a directory manifest (`_base-dir.scss`, `_layouts-dir.scss`, `_modules-dir.scss`, `_pages-dir.scss`) loaded by `styles.scss`.
   - Any partial referencing SCSS variables or mixins MUST explicitly import tokens at the top: `@use "../base/tokens" as *;`.
2. **Design Tokens (`base/_tokens.scss`)**:
   - Define breakpoints as SCSS variables:
     ```scss
     $bp-md: 768px;
     $bp-nav: 900px;
     $bp-lg: 960px;
     ```
   - Define colors, radii, spacing, and shadows as `:root` CSS Custom Properties (`--color-brand-primary`, `--color-action-primary`, `--color-action-hover`, `--color-accent-highlight`, `--color-surface-default`, `--color-surface-subtle`, `--color-border-subtle`, `--color-text-primary`, `--color-text-muted`, `--color-text-inverse`, `--radius-card`, `--radius-btn`, `--shadow-sm`, `--shadow-md`, `--shadow-lg`).
   - Do not scatter raw hex codes in component/page partials when a semantic token applies.
3. **Naming Convention (Namespaced BEM)**:
   - Prefix all classes with the chosen project namespace (e.g., `ss-`):
     - Block: `.ss-card`, `.ss-header`, `.ss-btn`
     - Element: `.ss-header__inner`, `.ss-header__brand`, `.ss-nav__link`
     - Modifier: `.ss-btn--primary`, `.ss-btn--outline`, `.ss-nav--open`, `.ss-section--subtle`
   - Never style bare element tags globally (`button {}`, `a {}`) outside a scoped root wrapper.
4. **Scoped Root Isolation (`base/_reset.scss`)**:
   - Wrap base typography and `box-sizing: border-box` under a scoped root class (e.g., `.<prefix>-site`) with `isolation: isolate` so styles remain modular and leak-free.
   - Include `.skip-link` styles and `@media (prefers-reduced-motion: reduce)` overrides inside `base/_reset.scss`.
5. **Mobile-First & Nesting Discipline**:
   - Write mobile styles as the default and scale up using `@media all and (min-width: $bp-md)` / `$bp-nav` / `$bp-lg`.
   - Keep nesting shallow (**max 3 levels**, reserved for `&:hover`, `&:focus-visible`, `&--modifier`, `&::before`/`&::after`, and nested `@media` queries).
   - Keep each partial single-purpose and concise (**target <= 250 lines**). Split growing files into dedicated module/page partials.
   - Avoid `!important` unless overriding unavoidable third-party vendor styles (document why if used).
6. **Formatting**:
   - 2-space indentation, double quotes for strings/URLs, trailing semicolons, blank line between rule blocks, and logical property grouping (layout/positioning -> box model -> typography -> visual/background/border -> transitions).

---

## 5. TypeScript Format & Rules

Follow the exact **Strict Vanilla TypeScript + Zod** conventions used in `shepherd-sites`:

1. **Compiler Settings (`tsconfig.json`)**:
   - `"target": "ES2022"`, `"module": "ESNext"`, `"moduleResolution": "bundler"`, `"strict": true`, `"types": ["vite/client"]`.
   - Include `["src", "functions", "worker"]`.
   - `npm run build` MUST run `tsc --noEmit && vite build` so type errors block builds.
2. **Imports & Exports**:
   - Always include `.js` extensions on relative ESM imports (e.g., `import { esc, safeUrl } from "../utils/sanitize.js";`).
   - Always use `import type { ... }` for type-only imports.
   - Prefer named exports over default exports (except Cloudflare Worker's required `export default { fetch(...) }` in `worker/index.ts`).
3. **Strict Typing & Validation**:
   - **No `any`**. Use `unknown` with type guards/narrowing, explicit interfaces, or discriminated unions (e.g., `mode: "nonprofit" | "business"`).
   - Explicitly annotate function parameters and exported function return types (`Promise<void>`, `string`, `Response`, etc.).
   - Keep Cloudflare Worker bindings typed in `functions/_lib/types.ts` with clean ambient interfaces.
   - Validate all external/API/persisted payloads at runtime using **Zod v4** schemas in `src/schemas/`.
4. **Modularity & File Size Discipline**:
   - Keep files focused on a single responsibility and **target <= 250–300 lines per module** (split large features into cohesive directories such as `components/`, `pages/`, `services/`, `utils/`, `types/`, `schemas/`).
   - Separate pure HTML rendering (`renderX(): string`) from DOM side effects and event listeners (`mountX()` / `bindX()`).
   - Guard global `window` / `document` event listeners with idempotent module flags (e.g., `let listenersBound = false`) so re-rendering a view never stacks duplicate listeners.
5. **Security & XSS Sanitization (Mandatory)**:
   - Include `src/utils/sanitize.ts` with:
     - `esc(value)`: escapes `& < > " '` — MUST wrap every dynamic text value interpolated into HTML template literals.
     - `safeUrl(url, fallback)`: allows only safe relative paths (blocking `//evil.com`), `https:`, `http:`, `mailto:`, `tel:`, and safe image `data:` URIs — MUST wrap every dynamic `href` and `src`.
     - Strict allowlist validators for third-party embeds/icons (e.g., `safeFaClass()` or embed domain allowlists).
   - Validate redirect parameters (`next.startsWith("/") && !next.startsWith("//")`).
   - Use `textContent` (not `innerHTML`) for dynamic status/error messages.
6. **Formatting**:
   - 2-space indentation, double quotes, semicolons, `camelCase` for functions/variables, `PascalCase` for types/interfaces/component filenames, `kebab-case` for config/CSS/route slugs, `UPPER_SNAKE_CASE` for constants and env/secret keys.

---

## 6. Accessibility Requirements (WCAG 2.2 AA)

Every generated HTML page, TypeScript component, and SCSS partial MUST satisfy **WCAG 2.2 Level AA** by default:

1. **Landmarks & Skip Navigation**:
   - Set `<html lang="en">` (or chosen locale) and a descriptive `<title>` on every page.
   - Include `<a href="#page-content" class="skip-link">Skip to main content</a>` as the first focusable element inside `<body>`.
   - Use semantic landmarks: `<header>`, `<nav aria-label="Primary Navigation">`, a single `<main id="page-content" tabindex="-1">`, and `<footer>`.
   - Label multiple `<nav>` or `<section role="region">` landmarks uniquely with `aria-label` or `aria-labelledby`.
2. **Heading & Document Hierarchy**:
   - Exactly **one `<h1>`** per page.
   - Follow strict sequential heading order (`h1` -> `h2` -> `h3` -> `h4`); never skip levels for visual styling (use utility/BEM classes for font size).
3. **Color Contrast & Non-Color Indicators**:
   - Minimum **`4.5:1`** contrast ratio for normal body text (`< 18pt` / `< 14pt` bold).
   - Minimum **`3:1`** contrast ratio for large text, icons, form input borders, and focus indicators.
   - Never rely on color alone to convey meaning (pair error/success/status states with clear text or icons).
4. **Keyboard Accessibility & Focus Management**:
   - Every interactive element must be reachable and operable via keyboard (`Tab`, `Shift+Tab`, `Enter`, `Space`, `Escape`).
   - Style explicit, high-contrast `:focus-visible` states (`outline: 2px solid var(--color-action-primary); outline-offset: 2px;`). Never remove outlines without providing a visible replacement.
   - Mobile menus, dropdowns, and modals MUST close on `Escape` and return focus to the triggering button.
   - Modals must use `role="dialog" aria-modal="true" aria-labelledby="..."` and trap keyboard focus while open.
   - Hidden or off-screen interactive elements (like scroll-to-top buttons or collapsed panels) MUST use `hidden` or both `aria-hidden="true"` and `tabindex="-1"`.
5. **Interactive Semantics & ARIA**:
   - Use `<button type="button">` for actions and `<a href="...">` for navigation — never clickable `<div>` or `<span>`.
   - Use `aria-expanded` + `aria-controls` on mobile nav toggles and FAQ accordions.
   - Mark the current route link with `aria-current="page"`.
   - Add `aria-hidden="true"` to decorative icons/SVGs; provide descriptive `alt` text for meaningful images and `alt=""` for purely decorative images.
   - External links opening in a new tab (`target="_blank"`) MUST include `rel="noopener noreferrer"` and clear accessible context when helpful.
6. **Forms & Status Announcements**:
   - Every `<input>`, `<select>`, and `<textarea>` MUST have a programmatically associated `<label for="...">` (never placeholder-only labels).
   - Provide `autocomplete` attributes for standard personal fields (`name`, `email`, `tel`, etc.) where applicable.
   - Announce form submission feedback and validation errors via a live region (`role="status" aria-live="polite"` or `role="alert"`), and mark invalid inputs with `aria-invalid="true"` + `aria-describedby`.
   - Ensure interactive targets meet WCAG 2.2 Target Size (`>= 24×24px` minimum, **`>= 44×44px` recommended** for touch controls).
7. **Motion, Reflow & Readability**:
   - Respect user motion preferences in `base/_reset.scss`:
     ```scss
     @media (prefers-reduced-motion: reduce) {
       *,
       *::before,
       *::after {
         animation-duration: 0.01ms !important;
         animation-iteration-count: 1 !important;
         transition-duration: 0.01ms !important;
         scroll-behavior: auto !important;
       }
     }
     ```
   - Ensure full responsiveness down to `320px` width and `200%` browser text zoom without horizontal overflow or clipped text.

---

## 7. Begin Now

Start with **Phase 1 (`initializing`)**: inspect any uploaded visual design inspiration or developed HTML template folder listed above or placed in `design-inspiration/`, summarize your visual/structural audit and planned accessibility or security fixes, and then present the **Phase 2 (`prompting`)** Yeoman questions for me to answer before generating any files.
