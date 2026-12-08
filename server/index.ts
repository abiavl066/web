/**
 * Production Node.js server:
 *  - serves the built React app (dist/) with SPA fallback
 *  - proxies /api/* (REST + Socket.IO websockets) to the HR API, so the browser never hits CORS issues.
 * Build the frontend with VITE_API_URL=/api to route through this proxy.
 */
import express from "express";
import cors from "cors";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createProxyMiddleware } from "http-proxy-middleware";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TARGET = process.env.HR_API_URL || "https://hr-api.systemstag.com";
const PORT = Number(process.env.PORT || 8080);

const app = express();
app.disable("x-powered-by");
app.use(cors());

const proxy = createProxyMiddleware({
  target: TARGET,
  changeOrigin: true,
  ws: true,
  pathRewrite: { "^/api": "" },
});
app.use("/api", proxy);

app.get("/health", (_req, res) => res.json({ ok: true, target: TARGET }));

const dist = path.resolve(__dirname, "../dist");
app.use(express.static(dist, { maxAge: "1h", index: false }));
app.get("*", (_req, res) => res.sendFile(path.join(dist, "index.html")));

const server = app.listen(PORT, () => console.log(`JACOP 360 HR Admin on http://localhost:${PORT} → API ${TARGET}`));
server.on("upgrade", proxy.upgrade!);
