import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic, setupVite } from "./vite";
import { initializeGoogleAuth } from "../googleAuth";
import { initializeGoogleDrive } from "../googleDrive";
import { initializeGoogleSheets } from "../googleSheets";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  // Initialize Google APIs with service account credentials
  const serviceAccountJson = process.env.GOOGLE_SERVICE_ACCOUNT_JSON;
  if (serviceAccountJson) {
    try {
      // Initialize unified Google Auth with both Drive and Sheets scopes
      initializeGoogleAuth(serviceAccountJson);
      // Initialize Drive and Sheets using the unified auth
      initializeGoogleDrive();
      initializeGoogleSheets();
      console.log("[Google APIs] Successfully initialized Google Drive and Sheets with unified auth");
    } catch (error) {
      console.warn("[Google APIs] Failed to initialize:", error instanceof Error ? error.message : String(error));
    }
  } else {
    console.warn("[Google APIs] GOOGLE_SERVICE_ACCOUNT_JSON not configured. Google Drive and Sheets features will be unavailable.");
  }

  const app = express();
  const server = createServer(app);
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  // OAuth callback under /api/oauth/callback
  registerOAuthRoutes(app);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    console.log(`Port ${preferredPort} is busy, using port ${port} instead`);
  }

  server.listen(port, () => {
    console.log(`Server running on http://localhost:${port}/`);
    const sheetId = process.env.GOOGLE_SHEET_ID;
    if (sheetId) {
      console.log("[Google Sheets] Default sheet ID configured for scraping results logging");
    }
  });
}

startServer().catch((error) => {
  console.error("[Server] Failed to start:", error);
  process.exit(1);
});
