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
      range: `${sheetName}!A1:L1`,
    });

    const headerRow = values.data.values?.[0];
    const expectedHeaders = [
      "Job ID",
      "URL",
      "Status",
      "Created Date",
      "Completed Date",
      "Contact Email",
      "Contact Phone",
      "Contact Address",
      "Images Count",
      "Social Media Links",
      "Google Drive Folder",
      "Error Message",
    ];

    // If header row doesn't exist or is incomplete, write it
    if (!headerRow || headerRow.length === 0) {
      await sheetsInstance.spreadsheets.values.update({
        spreadsheetId,
        range: `${sheetName}!A1:L1`,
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
 * Append scraping results to Google Sheet
 */
export async function appendScrapingResultsToSheet(
  spreadsheetId: string,
  jobId: number,
  url: string,
  status: string,
  createdDate: Date,
  completedDate: Date | null,
  scrapedData: ScrapedData | null,
  googleDriveFolderId: string | null,
  errorMessage: string | null,
  sheetName: string = "Scraping Results"
): Promise<void> {
  if (!sheetsInstance) {
    throw new Error("Google Sheets not initialized");
  }

  try {
    // Ensure header row exists
    await ensureHeaderRow(spreadsheetId, sheetName);

    // Prepare row data
    const contactEmail = scrapedData?.contactInfo?.emails?.[0] || "";
    const contactPhone = scrapedData?.contactInfo?.phones?.[0] || "";
    const contactAddress = scrapedData?.contactInfo?.addresses?.[0] || "";
    const imagesCount = scrapedData?.images?.length || 0;
    const socialMediaLinks = scrapedData?.socialMedia?.map((sm) => `${sm.platform}: ${sm.url}`).join("; ") || "";

    const row = [
      jobId,
      url,
      status,
      createdDate.toISOString(),
      completedDate ? completedDate.toISOString() : "",
      contactEmail,
      contactPhone,
      contactAddress,
      imagesCount,
      socialMediaLinks,
      googleDriveFolderId || "",
      errorMessage || "",
    ];

    // Append row to sheet
    await sheetsInstance.spreadsheets.values.append({
      spreadsheetId,
      range: `${sheetName}!A:L`,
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
  jobId: number,
  status: string,
  completedDate: Date | null,
  scrapedData: ScrapedData | null,
  errorMessage: string | null,
  sheetName: string = "Scraping Results"
): Promise<void> {
  if (!sheetsInstance) {
    throw new Error("Google Sheets not initialized");
  }

  try {
    // Get all rows to find the one with matching jobId
    const values = await sheetsInstance.spreadsheets.values.get({
      spreadsheetId,
      range: `${sheetName}!A:A`,
    });

    const rows = values.data.values || [];
    let rowIndex = -1;

    for (let i = 1; i < rows.length; i++) {
      if (parseInt(rows[i]?.[0]) === jobId) {
        rowIndex = i + 1; // Google Sheets is 1-indexed
        break;
      }
    }

    if (rowIndex === -1) {
      throw new Error(`Job ID ${jobId} not found in sheet`);
    }

    // Prepare updated row data
    const contactEmail = scrapedData?.contactInfo?.emails?.[0] || "";
    const contactPhone = scrapedData?.contactInfo?.phones?.[0] || "";
    const contactAddress = scrapedData?.contactInfo?.addresses?.[0] || "";
    const imagesCount = scrapedData?.images?.length || 0;
    const socialMediaLinks = scrapedData?.socialMedia?.map((sm) => `${sm.platform}: ${sm.url}`).join("; ") || "";

    const updatedRow = [
      jobId,
      "", // URL (don't update)
      status,
      "", // Created Date (don't update)
      completedDate ? completedDate.toISOString() : "",
      contactEmail,
      contactPhone,
      contactAddress,
      imagesCount,
      socialMediaLinks,
      "", // Google Drive Folder (don't update)
      errorMessage || "",
    ];

    // Update the row
    await sheetsInstance.spreadsheets.values.update({
      spreadsheetId,
      range: `${sheetName}!A${rowIndex}:L${rowIndex}`,
      valueInputOption: "RAW",
      requestBody: {
        values: [updatedRow],
      },
    });
  } catch (error) {
    throw new Error(`Failed to update results in sheet: ${error instanceof Error ? error.message : String(error)}`);
  }
}
