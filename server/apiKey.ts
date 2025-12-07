import { randomBytes } from "crypto";
import { eq, and } from "drizzle-orm";
import { apiKeys, InsertApiKey } from "../drizzle/schema";
import { getDb } from "./db";

/**
 * Generate a cryptographically secure API key
 */
export function generateApiKey(): string {
  return `sk_${randomBytes(32).toString("hex")}`;
}

/**
 * Hash an API key for storage (simple approach - in production, use bcrypt)
 * For this implementation, we'll store keys as-is but in production you should hash them
 */
export function hashApiKey(key: string): string {
  // In production, use bcrypt or similar
  // For now, we'll store the key directly but mark it as hashed conceptually
  return key;
}

/**
 * Create a new API key for a user
 */
export async function createApiKey(
  userId: number,
  name: string,
  description?: string,
  expiresAt?: Date
): Promise<{ key: string; id: number }> {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  const key = generateApiKey();
  const hashedKey = hashApiKey(key);

  const newKey: InsertApiKey = {
    userId,
    key: hashedKey,
    name,
    description,
    expiresAt,
    isActive: 1,
  };

  const result = await db.insert(apiKeys).values(newKey);

  return {
    key, // Return the unhashed key to the user (they won't see it again)
    id: result[0]?.insertId || 0,
  };
}

/**
 * Validate an API key and return the associated user ID
 */
export async function validateApiKey(key: string): Promise<number | null> {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  try {
    const hashedKey = hashApiKey(key);
    const now = new Date();

    const result = await db
      .select()
      .from(apiKeys)
      .where(
        and(
          eq(apiKeys.key, hashedKey),
          eq(apiKeys.isActive, 1),
          // Check if key is not expired
          (expiresAt) => expiresAt === null || expiresAt > now
        )
      )
      .limit(1);

    if (result.length === 0) {
      return null;
    }

    const apiKey = result[0];

    // Update last used timestamp
    await db
      .update(apiKeys)
      .set({ lastUsedAt: now })
      .where(eq(apiKeys.id, apiKey.id));

    return apiKey.userId;
  } catch (error) {
    console.error("Error validating API key:", error);
    return null;
  }
}

/**
 * Get all API keys for a user
 */
export async function getUserApiKeys(userId: number) {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  return await db.select().from(apiKeys).where(eq(apiKeys.userId, userId));
}

/**
 * Revoke an API key
 */
export async function revokeApiKey(keyId: number, userId: number): Promise<boolean> {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  // Verify the key belongs to the user
  const key = await db.select().from(apiKeys).where(eq(apiKeys.id, keyId)).limit(1);

  if (key.length === 0 || key[0].userId !== userId) {
    return false;
  }

  await db.update(apiKeys).set({ isActive: 0 }).where(eq(apiKeys.id, keyId));

  return true;
}

/**
 * Delete an API key
 */
export async function deleteApiKey(keyId: number, userId: number): Promise<boolean> {
  const db = await getDb();
  if (!db) {
    throw new Error("Database not available");
  }

  // Verify the key belongs to the user
  const key = await db.select().from(apiKeys).where(eq(apiKeys.id, keyId)).limit(1);

  if (key.length === 0 || key[0].userId !== userId) {
    return false;
  }

  await db.delete(apiKeys).where(eq(apiKeys.id, keyId));

  return true;
}
