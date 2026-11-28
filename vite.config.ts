import { resolve } from "node:path";
import { defineConfig } from "vite";

export default defineConfig({
  build: {
    target: "es2022",
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(__dirname, "index.html"),
        recipes: resolve(__dirname, "recipes.html"),
        recipe: resolve(__dirname, "recipe.html"),
        cart: resolve(__dirname, "cart.html"),
        submit: resolve(__dirname, "submit.html"),
        admin: resolve(__dirname, "admin.html"),
        privacy: resolve(__dirname, "privacy.html"),
        terms: resolve(__dirname, "terms.html"),
        notFound: resolve(__dirname, "404.html"),
      },
    },
  },
});
