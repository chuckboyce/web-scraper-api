import { int, mysqlEnum, mysqlTable, text, timestamp, varchar } from "drizzle-orm/mysql-core";

/**
 * Core user table backing auth flow.
 * Extend this file with additional tables as your product grows.
 * Columns use camelCase to match both database fields and generated types.
 */
export const users = mysqlTable("users", {
  /**
   * Surrogate primary key. Auto-incremented numeric value managed by the database.
   * Use this for relations between tables.
   */
  id: int("id").autoincrement().primaryKey(),
  /** Manus OAuth identifier (openId) returned from the OAuth callback. Unique per user. */
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Scraping jobs table - tracks all scraping requests and their status
 */
export const scrapingJobs = mysqlTable("scraping_jobs", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  url: varchar("url", { length: 2048 }).notNull(),
  status: mysqlEnum("status", ["pending", "scraping", "completed", "failed"]).default("pending").notNull(),
  errorMessage: text("errorMessage"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type ScrapingJob = typeof scrapingJobs.$inferSelect;
export type InsertScrapingJob = typeof scrapingJobs.$inferInsert;

/**
 * Scraped content table - stores extracted text content in markdown format
 */
export const scrapedContent = mysqlTable("scraped_content", {
  id: int("id").autoincrement().primaryKey(),
  jobId: int("jobId").notNull(),
  textContent: text("textContent").notNull(),
  metadata: text("metadata"), // JSON string with page title, description, etc.
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ScrapedContent = typeof scrapedContent.$inferSelect;
export type InsertScrapedContent = typeof scrapedContent.$inferInsert;

/**
 * Scraped images table - stores downloaded images and their metadata
 */
export const scrapedImages = mysqlTable("scraped_images", {
  id: int("id").autoincrement().primaryKey(),
  jobId: int("jobId").notNull(),
  imageUrl: varchar("imageUrl", { length: 2048 }).notNull(),
  localPath: varchar("localPath", { length: 2048 }).notNull(),
  altText: text("altText"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type ScrapedImage = typeof scrapedImages.$inferSelect;
export type InsertScrapedImage = typeof scrapedImages.$inferInsert;

/**
 * Contact information table - stores extracted contact details
 */
export const contactInfo = mysqlTable("contact_info", {
  id: int("id").autoincrement().primaryKey(),
  jobId: int("jobId").notNull(),
  email: varchar("email", { length: 320 }),
  phone: varchar("phone", { length: 50 }),
  address: text("address"),
  contactName: varchar("contactName", { length: 255 }),
  isManuallyEdited: int("isManuallyEdited").default(0).notNull(), // 0 = false, 1 = true
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type ContactInfo = typeof contactInfo.$inferSelect;
export type InsertContactInfo = typeof contactInfo.$inferInsert;

/**
 * Headers and footers table - stores unique headers and footers from scraped pages
 */
export const headerFooters = mysqlTable("header_footers", {
  id: int("id").autoincrement().primaryKey(),
  jobId: int("jobId").notNull(),
  type: mysqlEnum("type", ["header", "footer"]).notNull(),
  content: text("content").notNull(),
  isUnique: int("isUnique").default(1).notNull(), // 0 = false, 1 = true
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type HeaderFooter = typeof headerFooters.$inferSelect;
export type InsertHeaderFooter = typeof headerFooters.$inferInsert;

/**
 * Social media links table - stores extracted social media URLs
 */
export const socialMediaLinks = mysqlTable("social_media_links", {
  id: int("id").autoincrement().primaryKey(),
  jobId: int("jobId").notNull(),
  platform: varchar("platform", { length: 50 }).notNull(), // facebook, twitter, instagram, linkedin, etc.
  url: varchar("url", { length: 2048 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type SocialMediaLink = typeof socialMediaLinks.$inferSelect;
export type InsertSocialMediaLink = typeof socialMediaLinks.$inferInsert;

/**
 * API Keys table for external application authentication
 */
export const apiKeys = mysqlTable("api_keys", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  key: varchar("key", { length: 255 }).notNull().unique(),
  name: varchar("name", { length: 255 }).notNull(),
  description: text("description"),
  isActive: int("isActive").default(1).notNull(),
  lastUsedAt: timestamp("lastUsedAt"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  expiresAt: timestamp("expiresAt"),
});

export type ApiKey = typeof apiKeys.$inferSelect;
export type InsertApiKey = typeof apiKeys.$inferInsert;