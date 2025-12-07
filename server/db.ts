import { eq, desc } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertUser, users, scrapingJobs, scrapedContent, scrapedImages, contactInfo, headerFooters, socialMediaLinks, InsertContactInfo } from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

/**
 * Scraping Jobs Queries
 */
export async function getScrapingJobById(jobId: number) {
  const db = await getDb();
  if (!db) return undefined;
  
  const result = await db.select().from(scrapingJobs).where(eq(scrapingJobs.id, jobId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function getUserScrapingJobs(userId: number) {
  const db = await getDb();
  if (!db) return [];
  
  return await db.select().from(scrapingJobs).where(eq(scrapingJobs.userId, userId)).orderBy(desc(scrapingJobs.createdAt));
}

export async function createScrapingJob(userId: number, url: string): Promise<number> {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const result = await db.insert(scrapingJobs).values({
    userId,
    url,
    status: "pending",
  });
  
  // Get the inserted job ID from the result
  const insertedId = (result as any).insertId;
  if (!insertedId) throw new Error("Failed to create scraping job");
  
  return insertedId;
}

export async function updateScrapingJobStatus(jobId: number, status: string, errorMessage?: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  await db.update(scrapingJobs).set({
    status: status as any,
    errorMessage,
    updatedAt: new Date(),
  }).where(eq(scrapingJobs.id, jobId));
}

export async function deleteScrapingJob(jobId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  // Delete all related data
  await db.delete(scrapedContent).where(eq(scrapedContent.jobId, jobId));
  await db.delete(scrapedImages).where(eq(scrapedImages.jobId, jobId));
  await db.delete(contactInfo).where(eq(contactInfo.jobId, jobId));
  await db.delete(headerFooters).where(eq(headerFooters.jobId, jobId));
  await db.delete(socialMediaLinks).where(eq(socialMediaLinks.jobId, jobId));
  await db.delete(scrapingJobs).where(eq(scrapingJobs.id, jobId));
}

/**
 * Scraped Content Queries
 */
export async function getScrapedContentByJobId(jobId: number) {
  const db = await getDb();
  if (!db) return undefined;
  
  const result = await db.select().from(scrapedContent).where(eq(scrapedContent.jobId, jobId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createScrapedContent(jobId: number, textContent: string, metadata?: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  await db.insert(scrapedContent).values({
    jobId,
    textContent,
    metadata,
  });
}

/**
 * Scraped Images Queries
 */
export async function getScrapedImagesByJobId(jobId: number) {
  const db = await getDb();
  if (!db) return [];
  
  return await db.select().from(scrapedImages).where(eq(scrapedImages.jobId, jobId));
}

export async function createScrapedImage(jobId: number, imageUrl: string, localPath: string, altText?: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  await db.insert(scrapedImages).values({
    jobId,
    imageUrl,
    localPath,
    altText,
  });
}

/**
 * Contact Info Queries
 */
export async function getContactInfoByJobId(jobId: number) {
  const db = await getDb();
  if (!db) return undefined;
  
  const result = await db.select().from(contactInfo).where(eq(contactInfo.jobId, jobId)).limit(1);
  return result.length > 0 ? result[0] : undefined;
}

export async function createContactInfo(jobId: number, data: Partial<InsertContactInfo>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const existing = await getContactInfoByJobId(jobId);
  
  if (existing) {
    await db.update(contactInfo).set({
      ...data,
      updatedAt: new Date(),
    }).where(eq(contactInfo.jobId, jobId));
  } else {
    await db.insert(contactInfo).values({
      jobId,
      ...data,
    });
  }
}

/**
 * Header/Footer Queries
 */
export async function getHeaderFootersByJobId(jobId: number) {
  const db = await getDb();
  if (!db) return [];
  
  return await db.select().from(headerFooters).where(eq(headerFooters.jobId, jobId));
}

export async function createHeaderFooter(jobId: number, type: "header" | "footer", content: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  await db.insert(headerFooters).values({
    jobId,
    type,
    content,
  });
}

/**
 * Social Media Links Queries
 */
export async function getSocialMediaLinksByJobId(jobId: number) {
  const db = await getDb();
  if (!db) return [];
  
  return await db.select().from(socialMediaLinks).where(eq(socialMediaLinks.jobId, jobId));
}

export async function createSocialMediaLink(jobId: number, platform: string, url: string) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  await db.insert(socialMediaLinks).values({
    jobId,
    platform,
    url,
  });
}
