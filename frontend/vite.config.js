import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const isPreview = process.env.BASE44_PREVIEW_MODE === "1";
const sandboxDomain = process.env.BASE44_SANDBOX_HOST_DOMAIN;
const apiTarget = process.env.VITE_API_PROXY_TARGET || "http://127.0.0.1:8000";

const allowedHosts = ["localhost", "127.0.0.1"];
if (isPreview && sandboxDomain) {
  allowedHosts.push(`.${sandboxDomain}`);
}

export default defineConfig({
  plugins: [react()],
  server: {
    host: "0.0.0.0",
    port: 3000,
    strictPort: true,
    allowedHosts,
    watch: {
      usePolling: isPreview,
      interval: 300,
    },
    proxy: {
      "/api": {
        target: apiTarget,
        changeOrigin: true,
      },
    },
  },
});
