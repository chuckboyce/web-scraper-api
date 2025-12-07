import axios from "axios";
import { URL } from "url";

export interface SitemapRobotsData {
  sitemap: {
    content: string;
    exists: boolean;
    error?: string;
  };
  robots: {
    content: string;
    exists: boolean;
    error?: string;
  };
}

/**
 * Fetch sitemap.xml from a domain
 */
export async function fetchSitemap(baseUrl: string, timeout: number = 10000): Promise<{ content: string; exists: boolean; error?: string }> {
  try {
    const urlObj = new URL(baseUrl);
    const sitemapUrl = `${urlObj.protocol}//${urlObj.hostname}/sitemap.xml`;

    console.log(`[Sitemap] Fetching from ${sitemapUrl}`);

    const response = await axios.get(sitemapUrl, {
      timeout,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
    });

    return {
      content: response.data,
      exists: true,
    };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.warn(`[Sitemap] Failed to fetch sitemap: ${errorMsg}`);

    return {
      content: "",
      exists: false,
      error: errorMsg,
    };
  }
}

/**
 * Fetch robots.txt from a domain
 */
export async function fetchRobots(baseUrl: string, timeout: number = 10000): Promise<{ content: string; exists: boolean; error?: string }> {
  try {
    const urlObj = new URL(baseUrl);
    const robotsUrl = `${urlObj.protocol}//${urlObj.hostname}/robots.txt`;

    console.log(`[Robots] Fetching from ${robotsUrl}`);

    const response = await axios.get(robotsUrl, {
      timeout,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
    });

    return {
      content: response.data,
      exists: true,
    };
  } catch (error) {
    const errorMsg = error instanceof Error ? error.message : String(error);
    console.warn(`[Robots] Failed to fetch robots.txt: ${errorMsg}`);

    return {
      content: "",
      exists: false,
      error: errorMsg,
    };
  }
}

/**
 * Fetch both sitemap.xml and robots.txt from a domain
 */
export async function fetchSitemapAndRobots(baseUrl: string, timeout: number = 10000): Promise<SitemapRobotsData> {
  const [sitemap, robots] = await Promise.all([fetchSitemap(baseUrl, timeout), fetchRobots(baseUrl, timeout)]);

  return {
    sitemap,
    robots,
  };
}

/**
 * Parse sitemap.xml to extract all URLs
 */
export function parseSitemapUrls(sitemapContent: string): string[] {
  const urls = new Set<string>();

  try {
    // Simple regex-based parsing for sitemap XML
    // Matches <loc>URL</loc> patterns
    const locRegex = /<loc>([^<]+)<\/loc>/g;
    let match;

    while ((match = locRegex.exec(sitemapContent)) !== null) {
      const url = match[1]?.trim();
      if (url) {
        urls.add(url);
      }
    }

    console.log(`[Sitemap Parser] Extracted ${urls.size} URLs from sitemap`);
  } catch (error) {
    console.error(`[Sitemap Parser] Error parsing sitemap: ${error instanceof Error ? error.message : String(error)}`);
  }

  return Array.from(urls);
}

/**
 * Extract disallowed paths from robots.txt
 */
export function parseRobotsDisallowed(robotsContent: string): string[] {
  const disallowed = new Set<string>();

  try {
    const lines = robotsContent.split("\n");

    for (const line of lines) {
      const trimmed = line.trim();

      // Skip comments and empty lines
      if (!trimmed || trimmed.startsWith("#")) continue;

      // Look for Disallow directives
      if (trimmed.toLowerCase().startsWith("disallow:")) {
        const path = trimmed.substring(9).trim();
        if (path && path !== "/") {
          disallowed.add(path);
        }
      }
    }

    console.log(`[Robots Parser] Found ${disallowed.size} disallowed paths`);
  } catch (error) {
    console.error(`[Robots Parser] Error parsing robots.txt: ${error instanceof Error ? error.message : String(error)}`);
  }

  return Array.from(disallowed);
}
