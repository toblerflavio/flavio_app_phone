import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// relative addresses: the app lives under /flavio_app_phone/ on GitHub Pages
export default defineConfig({ base: "./", plugins: [react()], server: { port: 8020 }, preview: { port: 8020 } });
