import { google } from "googleapis";
import { ScrapedData } from "./scraper";

// Initialize Google Sheets API with service account
let sheetsInstance: ReturnType<typeof google.sheets> | null = null;

/**
 * Initialize Google Sheets API with service account credentials
 */
export function initializeGoogleSheets(serviceAccountJson: string) {
  try {
    const credentials = JSON.parse(serviceAccountJson);

    const auth = new google.auth.GoogleAuth({
      credentials,
      scopes: ["https://www.googleapis.com/auth/spreadsheets"],
    });

    sheetsInstance = google.sheets({ version: "v4", auth });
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
 * Create header row in the sheet if it doesn't exist
 */
async function ensureHeaderRow(spreadsheetId: string, sheetName: string = "Scraping Results") {
  if (!sheetsInstance) {
    throw new Error("Google Sheets not initialized");
  }

  try {
    // Get all sheets to find our sheet
    const spreadsheet = await sheetsInstance.spreadsheets.get({
      spreadsheetId,
      fields: "sheets(properties(title))",
    });

    const sheets = spreadsheet.data.sheets || [];
    const sheetExists = sheets.some((sheet) => sheet.properties?.title === sheetName);

    if (!sheetExists) {
      // Create the sheet
      await sheetsInstance.spreadsheets.batchUpdate({
        spreadsheetId,
        requestBody: {
          requests: [
            {
              addSheet: {
                properties: {
                  title: sheetName,
                },
              },
            },
          ],
        },
      });
    }

    // Check if header row exists
    const values = await sheetsInstance.spreadsheets.values.get({
      spreadsheetId,
      range: `${sheetName}!A1:H1`,
    });

    const headerRow = values.data.values?.[0];
    const expectedHeaders = [
      "Business Name",
      "URL",
      "Status",
      "GBP Status",
      "Owner Name",
      "Owner Email",
      "Folder Link",
      "Socials",
    ];

    // If header row doesn't exist or is incomplete, write it
    if (!headerRow || headerRow.length === 0) {
      await sheetsInstance.spreadsheets.values.update({
        spreadsheetId,
        range: `${sheetName}!A1:H1`,
        valueInputOption: "RAW",
        requestBody: {
          values: [expectedHeaders],
        },
      });
    }
  } catch (error) {
    throw new Error(`Failed to ensure header row: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Extract business name from scraped data
 */
function extractBusinessName(url: string, scrapedData: ScrapedData | null): string {
  if (!scrapedData) return "";

  // Try to extract from metadata if available
  if (scrapedData.metadata?.title) {
    return scrapedData.metadata.title;
  }

  // Try to extract from contact info
  if (scrapedData.contactInfo?.contactNames?.[0]) {
    return scrapedData.contactInfo.contactNames[0];
  }

  // Fallback to domain name from URL
  try {
    const urlObj = new URL(url);
    return urlObj.hostname.replace("www.", "");
  } catch {
    return "";
  }
}

/**
 * Format social media links for the Socials column
 */
function formatSocialLinks(socialMedia: ScrapedData["socialMedia"]): string {
  if (!socialMedia || socialMedia.length === 0) {
    return "";
  }

  return socialMedia.map((sm) => `${sm.platform}: ${sm.url}`).join(" | ");
}

/**
 * Append scraping results to Google Sheet with custom structure
 */
export async function appendScrapingResultsToSheet(
  spreadsheetId: string,
  url: string,
  status: "SCRAPING_COMPLETED" | "SCRAPING_FAILED",
  scrapedData: ScrapedData | null,
  googleDriveFolderLink: string | null,
  sheetName: string = "Scraping Results"
): Promise<void> {
  if (!sheetsInstance) {
    throw new Error("Google Sheets not initialized");
  }

  try {
    // Ensure header row exists
    await ensureHeaderRow(spreadsheetId, sheetName);

    // Extract data for each column
    const businessName = extractBusinessName(url, scrapedData);
    const ownerName = scrapedData?.contactInfo?.contactNames?.[0] || "";
    const ownerEmail = scrapedData?.contactInfo?.emails?.[0] || "";
    const socials = formatSocialLinks(scrapedData?.socialMedia || []);
    const folderLink = googleDriveFolderLink || "";

    const row = [
      businessName,
      url,
      status,
      "", // GBP Status - left empty for manual entry
      ownerName,
      ownerEmail,
      folderLink,
      socials,
    ];

    // Append row to sheet
    await sheetsInstance.spreadsheets.values.append({
      spreadsheetId,
      range: `${sheetName}!A:H`,
      valueInputOption: "RAW",
      requestBody: {
        values: [row],
      },
    });
  } catch (error) {
    throw new Error(`Failed to append results to sheet: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Update an existing row in the sheet (for rescraping)
 */
export async function updateScrapingResultsInSheet(
  spreadsheetId: string,
  url: string,
  status: "SCRAPING_COMPLETED" | "SCRAPING_FAILED",
  scrapedData: ScrapedData | null,
  googleDriveFolderLink: string | null,
  sheetName: string = "Scraping Results"
): Promise<void> {
  if (!sheetsInstance) {
    throw new Error("Google Sheets not initialized");
  }

  try {
    // Get all rows to find the one with matching URL
    const values = await sheetsInstance.spreadsheets.values.get({
      spreadsheetId,
      range: `${sheetName}!B:B`,
    });

    const rows = values.data.values || [];
    let rowIndex = -1;

    for (let i = 1; i < rows.length; i++) {
      if (rows[i]?.[0] === url) {
        rowIndex = i + 1; // Google Sheets is 1-indexed
        break;
      }
    }

    if (rowIndex === -1) {
      // If URL not found, append as new row instead
      await appendScrapingResultsToSheet(spreadsheetId, url, status, scrapedData, googleDriveFolderLink, sheetName);
      return;
    }

    // Prepare updated row data
    const businessName = extractBusinessName(url, scrapedData);
    const ownerName = scrapedData?.contactInfo?.contactNames?.[0] || "";
    const ownerEmail = scrapedData?.contactInfo?.emails?.[0] || "";
    const socials = formatSocialLinks(scrapedData?.socialMedia || []);
    const folderLink = googleDriveFolderLink || "";

    const updatedRow = [
      businessName,
      url,
      status,
      "", // GBP Status - preserve existing value
      ownerName,
      ownerEmail,
      folderLink,
      socials,
    ];

    // Update the row
    await sheetsInstance.spreadsheets.values.update({
      spreadsheetId,
      range: `${sheetName}!A${rowIndex}:H${rowIndex}`,
      valueInputOption: "RAW",
      requestBody: {
        values: [updatedRow],
      },
    });
  } catch (error) {
    throw new Error(`Failed to update results in sheet: ${error instanceof Error ? error.message : String(error)}`);
  }
}
