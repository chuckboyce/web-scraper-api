import { google } from "googleapis";

// Scopes required for both Google Drive and Google Sheets
const SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/drive",
];

// Unified Google Auth instance
let authInstance: InstanceType<typeof google.auth.GoogleAuth> | null = null;

/**
 * Initialize unified Google Auth with both Drive and Sheets scopes
 */
export function initializeGoogleAuth(serviceAccountJson: string) {
  try {
    const credentials = JSON.parse(serviceAccountJson);

    authInstance = new google.auth.GoogleAuth({
      credentials,
      scopes: SCOPES,
    });

    console.log("[Google Auth] Initialized with scopes:", SCOPES.join(", "));
  } catch (error) {
    throw new Error(`Failed to initialize Google Auth: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Get the unified auth instance
 */
export function getGoogleAuth() {
  if (!authInstance) {
    throw new Error("Google Auth not initialized. Call initializeGoogleAuth first.");
  }
  return authInstance;
}

/**
 * Check if Google Auth is initialized
 */
export function isGoogleAuthInitialized(): boolean {
  return authInstance !== null;
}
