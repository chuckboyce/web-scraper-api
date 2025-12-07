import { google } from "googleapis";
import { ScrapedData } from "./scraper";
import { fetchSitemapAndRobots } from "./sitemapRobots";

// Initialize Google Drive API with service account
let driveInstance: ReturnType<typeof google.drive> | null = null;

/**
 * Initialize Google Drive API with service account credentials
 */
export function initializeGoogleDrive(serviceAccountJson: string) {
  try {
    const credentials = JSON.parse(serviceAccountJson);

    const auth = new google.auth.GoogleAuth({
      credentials,
      scopes: ["https://www.googleapis.com/auth/drive"],
    });

    driveInstance = google.drive({ version: "v3", auth });
  } catch (error) {
    throw new Error(`Failed to initialize Google Drive: ${error instanceof Error ? error.message : String(error)}`);
  }
}

/**
 * Validate if a folder exists and is accessible
 */
export async function validateFolderAccess(folderId: string): Promise<boolean> {
  if (!driveInstance) {
    throw new Error("Google Drive not initialized");
  }

  try {
    const response = await driveInstance.files.get({
      fileId: folderId,
      fields: "id, mimeType",
    });

    // Check if it's a folder
    return response.data.mimeType === "application/vnd.google-apps.folder";
  } catch (error) {
    return false;
  }
}

/**
 * Create a folder in Google Drive
 */
async function createFolder(parentFolderId: string, folderName: string): Promise<string> {
  if (!driveInstance) {
    throw new Error("Google Drive not initialized");
  }

  const response = await driveInstance.files.create({
    requestBody: {
      name: folderName,
      mimeType: "application/vnd.google-apps.folder",
      parents: [parentFolderId],
    },
    fields: "id",
  });

  if (!response.data.id) {
    throw new Error("Failed to create folder");
  }

  return response.data.id;
}

/**
 * Upload a file to Google Drive
 */
async function uploadFile(parentFolderId: string, fileName: string, content: string, mimeType: string = "text/plain"): Promise<string> {
  if (!driveInstance) {
    throw new Error("Google Drive not initialized");
  }

  const response = await driveInstance.files.create({
    requestBody: {
      name: fileName,
      parents: [parentFolderId],
      mimeType,
    },
    media: {
      mimeType,
      body: content,
    },
    fields: "id",
  });

  if (!response.data.id) {
    throw new Error("Failed to upload file");
  }

  return response.data.id;
}

/**
 * Save scraped data to Google Drive
 */
export async function saveScrapedDataToDrive(parentFolderId: string, jobId: number, scrapedData: ScrapedData): Promise<{ folderId: string; files: Record<string, string> }> {
  if (!driveInstance) {
    throw new Error("Google Drive not initialized");
  }

  try {
    // Create job folder
    const jobFolderName = `Job_${jobId}_${new Date().toISOString().split("T")[0]}`;
    const jobFolderId = await createFolder(parentFolderId, jobFolderName);

    const files: Record<string, string> = {};

    // Create and upload text content
    const textFolderId = await createFolder(jobFolderId, "text");
    const textFileName = "content.md";
    files.text = await uploadFile(textFolderId, textFileName, scrapedData.textContent, "text/markdown");

    // Create and upload metadata
    const metadataFolderId = await createFolder(jobFolderId, "metadata");
    const metadataContent = JSON.stringify(scrapedData.metadata, null, 2);
    files.metadata = await uploadFile(metadataFolderId, "metadata.json", metadataContent, "application/json");

    // Create and upload contact info
    const contactFolderId = await createFolder(jobFolderId, "contact-info");
    const contactContent = JSON.stringify(scrapedData.contactInfo, null, 2);
    files.contactInfo = await uploadFile(contactFolderId, "contact-info.json", contactContent, "application/json");

    // Create and upload social media links
    const socialFolderId = await createFolder(jobFolderId, "social-media");
    const socialContent = JSON.stringify(scrapedData.socialMedia, null, 2);
    files.socialMedia = await uploadFile(socialFolderId, "social-media.json", socialContent, "application/json");

    // Create and upload images metadata
    const imagesFolderId = await createFolder(jobFolderId, "images");
    const imagesContent = JSON.stringify(scrapedData.images, null, 2);
    files.images = await uploadFile(imagesFolderId, "images.json", imagesContent, "application/json");

    // Create and upload headers
    const headersFolderId = await createFolder(jobFolderId, "headers");
    for (let i = 0; i < scrapedData.headers.length; i++) {
      const headerFileName = `header_${i + 1}.html`;
      files[`header_${i}`] = await uploadFile(headersFolderId, headerFileName, scrapedData.headers[i], "text/html");
    }

    // Create and upload footers
    const footersFolderId = await createFolder(jobFolderId, "footers");
    for (let i = 0; i < scrapedData.footers.length; i++) {
      const footerFileName = `footer_${i + 1}.html`;
      files[`footer_${i}`] = await uploadFile(footersFolderId, footerFileName, scrapedData.footers[i], "text/html");
    }

    // Fetch and upload sitemap.xml and robots.txt
    const siteInfoFolderId = await createFolder(jobFolderId, "site-info");
    try {
      const sitemapRobots = await fetchSitemapAndRobots(scrapedData.metadata.url);

      // Upload sitemap.xml if it exists
      if (sitemapRobots.sitemap.exists && sitemapRobots.sitemap.content) {
        files.sitemap = await uploadFile(siteInfoFolderId, "sitemap.xml", sitemapRobots.sitemap.content, "application/xml");
        console.log(`[Google Drive] Uploaded sitemap.xml for job ${jobId}`);
      } else {
        console.warn(`[Google Drive] Sitemap.xml not found for job ${jobId}`);
      }

      // Upload robots.txt if it exists
      if (sitemapRobots.robots.exists && sitemapRobots.robots.content) {
        files.robots = await uploadFile(siteInfoFolderId, "robots.txt", sitemapRobots.robots.content, "text/plain");
        console.log(`[Google Drive] Uploaded robots.txt for job ${jobId}`);
      } else {
        console.warn(`[Google Drive] robots.txt not found for job ${jobId}`);
      }
    } catch (siteInfoError) {
      console.error(`[Google Drive] Failed to fetch sitemap/robots: ${siteInfoError instanceof Error ? siteInfoError.message : String(siteInfoError)}`);
      // Continue without sitemap/robots - not critical
    }

    return {
      folderId: jobFolderId,
      files,
    };
  } catch (error) {
    throw new Error(`Failed to save scraped data to Google Drive: ${error instanceof Error ? error.message : String(error)}`);
  }
}
