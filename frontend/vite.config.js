import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// Vite dev server runs on http://localhost:5173 by default, which matches
// FastAPI's CORS_ORIGINS setting in backend/app/config.py.
export default defineConfig({
  plugins: [react(), tailwindcss()],
});
