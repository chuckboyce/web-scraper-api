import { google } from "googleapis";
import { ScrapedData } from "./scraper";
import { getGoogleAuth } from "./googleAuth";

// Initialize Google Sheets API with service account
let sheetsInstance: ReturnType<typeof google.sheets> | null = null;

/**
 * Initialize Google Sheets API using unified auth
 */
export function initializeGoogleSheets() {
  try {
    const auth = getGoogleAuth();
    sheetsInstance = google.sheets({ version: "v4", auth });
    console.log("[Google Sheets] Initialized successfully");
  } catch (error) {
    throw new Error(`Failed to initialize Google Sheets: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Validate if a sheet exists and is accessible
 */
export async function validateSheetAccess(spreadsheetId: string): Promise<boolean> {
  if (!sheetsInstance) {
    throw new Error("Google Sheets not initialized");
  }

  try {
    const response = await sheetsInstance.spreadsheets.get({
      spreadsheetId,
      fields: "spreadsheetId",
    });

    return !!response.data.spreadsheetId;
  } catch (error) {
    return false;
  }
}

/**
 * Append scraping results to Google Sheet
 */
export async function appendScrapingResultsToSheet(
  spreadsheetId: string,
  url: string,
  status: string,
  scrapedData: ScrapedData | null,
  driveFolderLink: string | null
): Promise<void> {
  if (!sheetsInstance) {
    throw new Error("Google Sheets not initialized");
  }

  try {
    // Extract data from scrapedData
    const businessName = scrapedData?.metadata.title || "N/A";
    const ownerName = scrapedData?.contactInfo.contactNames[0] || "N/A";
    const ownerEmail = scrapedData?.contactInfo.emails[0] || "N/A";
    const socialsLinks = scrapedData?.socialMedia.map((s) => `${s.platform}: ${s.url}`).join("; ") || "N/A";

    // Prepare row data
    const values = [[businessName, url, status, "N/A", ownerName, ownerEmail, driveFolderLink || "N/A", socialsLinks]];

    // Append to sheet
    await sheetsInstance.spreadsheets.values.append({
      spreadsheetId,
      range: "A:H",
      valueInputOption: "USER_ENTERED",
      requestBody: {
        values,
      },
    });

    console.log(`[Google Sheets] Appended results for ${url} with status ${status}`);
  } catch (error) {
    throw new Error(`Failed to append to Google Sheet: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Update scraping results in Google Sheet (for rescrape)
 */
export async function updateScrapingResultsInSheet(
  spreadsheetId: string,
  url: string,
  status: string,
  scrapedData: ScrapedData | null,
  driveFolderLink: string | null
): Promise<void> {
  if (!sheetsInstance) {
    throw new Error("Google Sheets not initialized");
  }

  try {
    // Get all values to find the row with matching URL
    const getResponse = await sheetsInstance.spreadsheets.values.get({
      spreadsheetId,
      range: "A:H",
    });

    const rows = getResponse.data.values || [];
    let rowIndex = -1;

    // Find the row with matching URL (column B)
    for (let i = 0; i < rows.length; i++) {
      if (rows[i]?.[1] === url) {
        rowIndex = i;
        break;
      }
    }

    if (rowIndex === -1) {
      // URL not found, append as new row
      await appendScrapingResultsToSheet(spreadsheetId, url, status, scrapedData, driveFolderLink);
      return;
    }

    // Extract data from scrapedData
    const businessName = scrapedData?.metadata.title || "N/A";
    const ownerName = scrapedData?.contactInfo.contactNames[0] || "N/A";
    const ownerEmail = scrapedData?.contactInfo.emails[0] || "N/A";
    const socialsLinks = scrapedData?.socialMedia.map((s) => `${s.platform}: ${s.url}`).join("; ") || "N/A";

    // Update the row
    const values = [[businessName, url, status, "N/A", ownerName, ownerEmail, driveFolderLink || "N/A", socialsLinks]];

    const startRow = rowIndex + 1; // Convert to 1-indexed
    const range = `A${startRow}:H${startRow}`;

    await sheetsInstance.spreadsheets.values.update({
      spreadsheetId,
      range,
      valueInputOption: "USER_ENTERED",
      requestBody: {
        values,
      },
    });

    console.log(`[Google Sheets] Updated results for ${url} with status ${status}`);
  } catch (error) {
    throw new Error(`Failed to update Google Sheet: ${error instanceof Error ? error.message : String(error)}`);
  }
}
