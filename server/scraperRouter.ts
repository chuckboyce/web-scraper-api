import { TRPCError } from "@trpc/server";
import { z } from "zod";
import {
  createContactInfo,
  createHeaderFooter,
  createScrapedContent,
  createScrapedImage,
  createScrapingJob,
  createSocialMediaLink,
  deleteScrapingJob,
  getContactInfoByJobId,
  getHeaderFootersByJobId,
  getScrapedContentByJobId,
  getScrapedImagesByJobId,
  getScrapingJobById,
  getSocialMediaLinksByJobId,
  getUserScrapingJobs,
  updateScrapingJobStatus,
} from "./db";
import { validateFolderAccess, saveScrapedDataToDrive } from "./googleDrive";
import { validateSheetAccess, appendScrapingResultsToSheet, updateScrapingResultsInSheet } from "./googleSheets";
import { scrapeWebsite } from "./scraper";
import { scrapeMultiplePages } from "./multiPageScraper";
import { protectedProcedure, sharedSecretProcedure, router } from "./_core/trpc";

export const scraperRouter = router({
  /**
   * Submit a URL for scraping (OAuth authenticated - for dashboard)
   */
  submitScrape: protectedProcedure
    .input(
      z.object({
        url: z.string().url("Invalid URL"),
        googleDriveFolderId: z.string().optional(),
        googleSheetId: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Use default sheet ID from environment if not provided
      const googleSheetId = input.googleSheetId || process.env.GOOGLE_SHEET_ID;
      try {
        // Validate Google Drive folder ID if provided
        if (input.googleDriveFolderId) {
          const isValid = await validateFolderAccess(input.googleDriveFolderId);
          if (!isValid) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Invalid or inaccessible Google Drive folder ID",
            });
          }
        }

        // Validate Google Sheet ID if provided
        if (googleSheetId) {
          const isValid = await validateSheetAccess(googleSheetId);
          if (!isValid) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Invalid or inaccessible Google Sheet ID",
            });
          }
        }

        // Create scraping job
        const jobId = await createScrapingJob(ctx.user.id, input.url);

        // Start scraping in background (fire and forget)
        scrapeAndSave(jobId, input.url, input.googleDriveFolderId, googleSheetId).catch((error) => {
          console.error(`Scraping failed for job ${jobId}:`, error);
          updateScrapingJobStatus(jobId, "failed", error instanceof Error ? error.message : String(error)).catch(console.error);
        });

        return {
          jobId,
          status: "pending",
          message: "Scraping job submitted successfully",
        };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to submit scraping job",
        });
      }
    }),

  /**
   * Submit a URL for scraping (Shared secret authenticated - for external apps)
   */
  submitScrapePublic: sharedSecretProcedure
    .input(
      z.object({
        url: z.string().url("Invalid URL"),
        googleDriveFolderId: z.string().optional(),
        googleSheetId: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Use default sheet ID from environment if not provided
      const googleSheetId = input.googleSheetId || process.env.GOOGLE_SHEET_ID;
      try {
        // Validate Google Drive folder ID if provided
        if (input.googleDriveFolderId) {
          const isValid = await validateFolderAccess(input.googleDriveFolderId);
          if (!isValid) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Invalid or inaccessible Google Drive folder ID",
            });
          }
        }

        // Validate Google Sheet ID if provided
        if (googleSheetId) {
          const isValid = await validateSheetAccess(googleSheetId);
          if (!isValid) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Invalid or inaccessible Google Sheet ID",
            });
          }
        }

        // Create scraping job (use ctx.user.id which is 0 for external API)
        const jobId = await createScrapingJob(ctx.user.id, input.url);

        // Start scraping in background (fire and forget)
        scrapeAndSave(jobId, input.url, input.googleDriveFolderId, googleSheetId).catch((error) => {
          console.error(`Scraping failed for job ${jobId}:`, error);
          updateScrapingJobStatus(jobId, "failed", error instanceof Error ? error.message : String(error)).catch(console.error);
        });

        return {
          jobId,
          status: "pending",
          message: "Scraping job submitted successfully",
        };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to submit scraping job",
        });
      }
    }),

  /**
   * Submit multiple pages from the same domain for scraping
   */
  submitMultiPageScrape: protectedProcedure
    .input(
      z.object({
        url: z.string().url("Invalid URL"),
        maxPages: z.number().int().min(1).max(50).default(5),
        googleDriveFolderId: z.string().optional(),
        googleSheetId: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Use default sheet ID from environment if not provided
      const googleSheetId = input.googleSheetId || process.env.GOOGLE_SHEET_ID;
      try {
        // Validate Google Drive folder ID if provided
        if (input.googleDriveFolderId) {
          const isValid = await validateFolderAccess(input.googleDriveFolderId);
          if (!isValid) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Invalid or inaccessible Google Drive folder ID",
            });
          }
        }

        // Validate Google Sheet ID if provided
        if (googleSheetId) {
          const isValid = await validateSheetAccess(googleSheetId);
          if (!isValid) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Invalid or inaccessible Google Sheet ID",
            });
          }
        }

        // Create scraping job
        const jobId = await createScrapingJob(ctx.user.id, input.url);

        // Start multi-page scraping in background (fire and forget)
        scrapeMultiPageAndSave(jobId, input.url, input.maxPages, input.googleDriveFolderId, googleSheetId).catch((error) => {
          console.error(`Multi-page scraping failed for job ${jobId}:`, error);
          updateScrapingJobStatus(jobId, "failed", error instanceof Error ? error.message : String(error)).catch(console.error);
        });

        return {
          jobId,
          status: "pending",
          message: `Multi-page scraping job submitted successfully (max ${input.maxPages} pages)`,
        };
      } catch (error) {
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to submit multi-page scraping job",
        });
      }
    }),

  /**
   * Get scraping results by job ID
   */
  getResults: protectedProcedure
    .input(z.object({ jobId: z.number() }))
    .query(async ({ ctx, input }) => {
      try {
        const job = await getScrapingJobById(input.jobId);

        if (!job) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Scraping job not found",
          });
        }

        // Check authorization
        if (job.userId !== ctx.user.id) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You do not have access to this scraping job",
          });
        }

        // Get all related data
        const content = await getScrapedContentByJobId(input.jobId);
        const images = await getScrapedImagesByJobId(input.jobId);
        const contactInfo = await getContactInfoByJobId(input.jobId);
        const headerFooters = await getHeaderFootersByJobId(input.jobId);
        const socialMedia = await getSocialMediaLinksByJobId(input.jobId);

        return {
          job,
          content,
          images,
          contactInfo,
          headerFooters,
          socialMedia,
        };
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to get scraping results",
        });
      }
    }),

  /**
   * List all scraping jobs for the current user
   */
  listJobs: protectedProcedure.query(async ({ ctx }) => {
    try {
      const jobs = await getUserScrapingJobs(ctx.user.id);
      return jobs;
    } catch (error) {
      throw new TRPCError({
        code: "INTERNAL_SERVER_ERROR",
        message: error instanceof Error ? error.message : "Failed to list scraping jobs",
      });
    }
  }),

  /**
   * Delete a scraping job
   */
  deleteJob: protectedProcedure
    .input(z.object({ jobId: z.number() }))
    .mutation(async ({ ctx, input }) => {
      try {
        const job = await getScrapingJobById(input.jobId);

        if (!job) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Scraping job not found",
          });
        }

        // Check authorization
        if (job.userId !== ctx.user.id) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You do not have access to this scraping job",
          });
        }

        await deleteScrapingJob(input.jobId);

        return {
          success: true,
          message: "Scraping job deleted successfully",
        };
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to delete scraping job",
        });
      }
    }),

  /**
   * Get scraping results by job ID (Shared secret authenticated - for external apps)
   */
  getResultsPublic: sharedSecretProcedure
    .input(z.object({ jobId: z.number() }))
    .query(async ({ input }) => {
      try {
        const job = await getScrapingJobById(input.jobId);

        if (!job) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Scraping job not found",
          });
        }

        // Get all related data
        const content = await getScrapedContentByJobId(input.jobId);
        const images = await getScrapedImagesByJobId(input.jobId);
        const contactInfo = await getContactInfoByJobId(input.jobId);
        const headerFooters = await getHeaderFootersByJobId(input.jobId);
        const socialMedia = await getSocialMediaLinksByJobId(input.jobId);

        return {
          job,
          content,
          images,
          contactInfo,
          headerFooters,
          socialMedia,
        };
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to get scraping results",
        });
      }
    }),

  /**
   * Delete a scraping job (Shared secret authenticated - for external apps)
   */
  deleteJobPublic: sharedSecretProcedure
    .input(z.object({ jobId: z.number() }))
    .mutation(async ({ input }) => {
      try {
        const job = await getScrapingJobById(input.jobId);

        if (!job) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Scraping job not found",
          });
        }

        await deleteScrapingJob(input.jobId);

        return {
          success: true,
          message: "Scraping job deleted successfully",
        };
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to delete scraping job",
        });
      }
    }),

  /**
   * Rescrape a job
   */
  rescrape: protectedProcedure
    .input(
      z.object({
        jobId: z.number(),
        googleDriveFolderId: z.string().optional(),
        googleSheetId: z.string().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      // Use default sheet ID from environment if not provided
      const googleSheetId = input.googleSheetId || process.env.GOOGLE_SHEET_ID;
      try {
        const job = await getScrapingJobById(input.jobId);

        if (!job) {
          throw new TRPCError({
            code: "NOT_FOUND",
            message: "Scraping job not found",
          });
        }

        // Check authorization
        if (job.userId !== ctx.user.id) {
          throw new TRPCError({
            code: "FORBIDDEN",
            message: "You do not have access to this scraping job",
          });
        }

        // Validate Google Drive folder ID if provided
        if (input.googleDriveFolderId) {
          const isValid = await validateFolderAccess(input.googleDriveFolderId);
          if (!isValid) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Invalid or inaccessible Google Drive folder ID",
            });
          }
        }

        // Validate Google Sheet ID if provided
        if (googleSheetId) {
          const isValid = await validateSheetAccess(googleSheetId);
          if (!isValid) {
            throw new TRPCError({
              code: "BAD_REQUEST",
              message: "Invalid or inaccessible Google Sheet ID",
            });
          }
        }

        // Update status to pending
        await updateScrapingJobStatus(input.jobId, "pending");

        // Start scraping in background
        scrapeAndSave(input.jobId, job.url, input.googleDriveFolderId, googleSheetId).catch((error) => {
          console.error(`Rescraping failed for job ${input.jobId}:`, error);
          updateScrapingJobStatus(input.jobId, "failed", error instanceof Error ? error.message : String(error)).catch(console.error);
        });

        return {
          success: true,
          message: "Rescraping job submitted successfully",
        };
      } catch (error) {
        if (error instanceof TRPCError) throw error;
        throw new TRPCError({
          code: "INTERNAL_SERVER_ERROR",
          message: error instanceof Error ? error.message : "Failed to rescrape job",
        });
      }
    }),
});

/**
 * Background scraping function with Google Sheets logging
 */
async function scrapeAndSave(jobId: number, url: string, googleDriveFolderId?: string, googleSheetId?: string) {
  let errorMessage: string | null = null;
  let scrapedData: any = null;
  let driveFolderLink: string | null = null;

  try {
    // Update status to scraping
    await updateScrapingJobStatus(jobId, "scraping");

    // Scrape the website
    scrapedData = await scrapeWebsite(url);

    // Save to database
    await createScrapedContent(jobId, scrapedData.textContent, JSON.stringify(scrapedData.metadata));

    // Save images
    for (const image of scrapedData.images) {
      await createScrapedImage(jobId, image.url, image.localPath, image.altText);
    }

    // Save contact info
    if (scrapedData.contactInfo.emails.length > 0 || scrapedData.contactInfo.phones.length > 0 || scrapedData.contactInfo.addresses.length > 0) {
      await createContactInfo(jobId, {
        email: scrapedData.contactInfo.emails[0],
        phone: scrapedData.contactInfo.phones[0],
        address: scrapedData.contactInfo.addresses[0],
        contactName: scrapedData.contactInfo.contactNames[0],
      });
    }

    // Save social media links
    for (const social of scrapedData.socialMedia) {
      await createSocialMediaLink(jobId, social.platform, social.url);
    }

    // Save headers and footers
    for (const header of scrapedData.headers) {
      await createHeaderFooter(jobId, "header", header);
    }

    for (const footer of scrapedData.footers) {
      await createHeaderFooter(jobId, "footer", footer);
    }

    // Save to Google Drive if folder ID provided
    if (googleDriveFolderId) {
      const result = await saveScrapedDataToDrive(googleDriveFolderId, jobId, scrapedData);
      driveFolderLink = result.folderLink;
    }

    // Update status to completed
    await updateScrapingJobStatus(jobId, "completed");
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : String(error);
    throw error;
  } finally {
    // Log to Google Sheet if sheet ID provided
    if (googleSheetId) {
      try {
        // Determine the status to log
        const sheetStatus = errorMessage ? "SCRAPING_FAILED" : "SCRAPING_COMPLETED";

        // Check if this is an update (rescrape) or new entry
        const existingContent = await getScrapedContentByJobId(jobId);
        if (existingContent) {
          // Update existing row (rescrape case)
          await updateScrapingResultsInSheet(
            googleSheetId,
            url,
            sheetStatus,
            scrapedData,
            driveFolderLink
          );
        } else {
          // Append new row (first scrape)
          await appendScrapingResultsToSheet(
            googleSheetId,
            url,
            sheetStatus,
            scrapedData,
            driveFolderLink
          );
        }
      } catch (sheetError) {
        console.error(`Failed to log to Google Sheet: ${sheetError instanceof Error ? sheetError.message : String(sheetError)}`);
        // Don't throw - sheet logging is optional
      }
    }
  }
}

/**
 * Background multi-page scraping function with Google Sheets logging
 */
async function scrapeMultiPageAndSave(jobId: number, startUrl: string, maxPages: number, googleDriveFolderId?: string, googleSheetId?: string) {
  let errorMessage: string | null = null;
  let scrapedData: any = null;
  let driveFolderLink: string | null = null;

  try {
    // Update status to scraping
    await updateScrapingJobStatus(jobId, "scraping");

    // Scrape multiple pages
    const multiPageData = await scrapeMultiplePages(startUrl, maxPages);

    // Use aggregated data for database storage
    scrapedData = multiPageData.aggregated;

    // Save to database
    await createScrapedContent(jobId, scrapedData.textContent, JSON.stringify(scrapedData.metadata));

    // Save images
    for (const image of scrapedData.images) {
      await createScrapedImage(jobId, image.url, image.localPath, image.altText);
    }

    // Save contact info
    if (scrapedData.contactInfo.emails.length > 0 || scrapedData.contactInfo.phones.length > 0 || scrapedData.contactInfo.addresses.length > 0) {
      await createContactInfo(jobId, {
        email: scrapedData.contactInfo.emails[0],
        phone: scrapedData.contactInfo.phones[0],
        address: scrapedData.contactInfo.addresses[0],
        contactName: scrapedData.contactInfo.contactNames[0],
      });
    }

    // Save social media links
    for (const social of scrapedData.socialMedia) {
      await createSocialMediaLink(jobId, social.platform, social.url);
    }

    // Save headers and footers
    for (const header of scrapedData.headers) {
      await createHeaderFooter(jobId, "header", header.content);
    }

    for (const footer of scrapedData.footers) {
      await createHeaderFooter(jobId, "footer", footer.content);
    }

    // Save to Google Drive if folder ID provided
    if (googleDriveFolderId) {
      const result = await saveScrapedDataToDrive(googleDriveFolderId, jobId, scrapedData);
      driveFolderLink = result.folderLink;
    }

    // Update status to completed
    await updateScrapingJobStatus(jobId, "completed");
  } catch (error) {
    errorMessage = error instanceof Error ? error.message : String(error);
    throw error;
  } finally {
    // Log to Google Sheet if sheet ID provided
    if (googleSheetId) {
      try {
        // Determine the status to log
        const sheetStatus = errorMessage ? "SCRAPING_FAILED" : "SCRAPING_COMPLETED";

        // Check if this is an update (rescrape) or new entry
        const existingContent = await getScrapedContentByJobId(jobId);
        if (existingContent) {
          // Update existing row (rescrape case)
          await updateScrapingResultsInSheet(
            googleSheetId,
            startUrl,
            sheetStatus,
            scrapedData,
            driveFolderLink
          );
        } else {
          // Append new row (first scrape)
          await appendScrapingResultsToSheet(
            googleSheetId,
            startUrl,
            sheetStatus,
            scrapedData,
            driveFolderLink
          );
        }
      } catch (sheetError) {
        console.error(`Failed to log to Google Sheet: ${sheetError instanceof Error ? sheetError.message : String(sheetError)}`);
        // Don't throw - sheet logging is optional
      }
    }
  }
}
