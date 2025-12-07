import axios from "axios";
import * as cheerio from "cheerio";
import { URL } from "url";
import { scrapeWebsite, ScrapedData } from "./scraper";

export interface MultiPageScrapedData {
  pages: Array<{
    url: string;
    title?: string;
    data: ScrapedData;
    order: number;
  }>;
  aggregated: {
    textContent: string;
    metadata: {
      title?: string;
      description?: string;
      domain: string;
      totalPages: number;
      scrapedAt: string;
    };
    images: Array<{
      url: string;
      altText?: string;
      localPath: string;
      pageUrl: string;
    }>;
    contactInfo: {
      emails: string[];
      phones: string[];
      addresses: string[];
      contactNames: string[];
    };
    socialMedia: Array<{
      platform: string;
      url: string;
      foundOnPages: string[];
    }>;
    headers: Array<{
      content: string;
      uniqueId: string;
    }>;
    footers: Array<{
      content: string;
      uniqueId: string;
    }>;
  };
}

/**
 * Extract internal links from HTML that belong to the same domain
 */
function extractInternalLinks(html: string, baseUrl: string): string[] {
  const $ = cheerio.load(html);
  const baseUrlObj = new URL(baseUrl);
  const domain = baseUrlObj.hostname;
  const links = new Set<string>();

  $("a[href]").each((i, elem) => {
    try {
      const href = $(elem).attr("href");
      if (!href) return;

      const absoluteUrl = new URL(href, baseUrl).href;
      const urlObj = new URL(absoluteUrl);

      // Only include links from the same domain
      if (urlObj.hostname === domain) {
        // Remove fragments and query parameters for consistency
        const cleanUrl = `${urlObj.protocol}//${urlObj.hostname}${urlObj.pathname}`;
        links.add(cleanUrl);
      }
    } catch (error) {
      // Invalid URL, skip
    }
  });

  return Array.from(links);
}

/**
 * Scrape multiple pages from the same domain
 */
export async function scrapeMultiplePages(
  startUrl: string,
  maxPages: number = 5,
  timeout: number = 10000
): Promise<MultiPageScrapedData> {
  const baseUrlObj = new URL(startUrl);
  const domain = baseUrlObj.hostname;
  const visited = new Set<string>();
  const toVisit = [startUrl];
  const scrapedPages: Array<{
    url: string;
    title?: string;
    data: ScrapedData;
    order: number;
  }> = [];

  let pageCount = 0;

  while (toVisit.length > 0 && pageCount < maxPages) {
    const url = toVisit.shift();
    if (!url || visited.has(url)) continue;

    visited.add(url);

    try {
      console.log(`[Multi-page Scraper] Scraping page ${pageCount + 1}/${maxPages}: ${url}`);

      // Scrape the page
      const scrapedData = await scrapeWebsite(url);

      // Extract the page title
      let pageTitle = scrapedData.metadata.title;
      if (!pageTitle) {
        try {
          const response = await axios.get(url, { timeout });
          const $ = cheerio.load(response.data);
          pageTitle = $("title").text() || $("h1").first().text();
        } catch (error) {
          // Use default title
          pageTitle = new URL(url).pathname || url;
        }
      }

      scrapedPages.push({
        url,
        title: pageTitle,
        data: scrapedData,
        order: pageCount,
      });

      pageCount++;

      // Extract new links from this page
      try {
        const response = await axios.get(url, { timeout });
        const newLinks = extractInternalLinks(response.data, url);

        // Add new links to visit queue
        for (const link of newLinks) {
          if (!visited.has(link) && toVisit.length < maxPages * 2) {
            toVisit.push(link);
          }
        }
      } catch (error) {
        console.warn(`[Multi-page Scraper] Failed to extract links from ${url}`);
      }
    } catch (error) {
      console.error(`[Multi-page Scraper] Failed to scrape ${url}:`, error instanceof Error ? error.message : String(error));
      // Continue with next page
    }
  }

  // Aggregate results from all pages
  const aggregated = aggregateScrapedData(scrapedPages, domain || "unknown");

  return {
    pages: scrapedPages,
    aggregated,
  };
}

/**
 * Aggregate data from multiple scraped pages
 */
function aggregateScrapedData(
  pages: Array<{
    url: string;
    title?: string;
    data: ScrapedData;
    order: number;
  }>,
  domain: string
): MultiPageScrapedData["aggregated"] {
  const allEmails = new Set<string>();
  const allPhones = new Set<string>();
  const allAddresses = new Set<string>();
  const allContactNames = new Set<string>();
  const allImages: Array<{
    url: string;
    altText?: string;
    localPath: string;
    pageUrl: string;
  }> = [];
  const socialMediaMap = new Map<string, Set<string>>();
  const headerMap = new Map<string, string>();
  const footerMap = new Map<string, string>();
  let aggregatedText = "";

  // Process each page
  for (const page of pages) {
    const { data, url } = page;

    // Aggregate text content
    aggregatedText += `\n\n## ${page.title || url}\n\n${data.textContent}`;

    // Aggregate contact info
    data.contactInfo.emails.forEach((email) => allEmails.add(email));
    data.contactInfo.phones.forEach((phone) => allPhones.add(phone));
    data.contactInfo.addresses.forEach((address) => allAddresses.add(address));
    data.contactInfo.contactNames.forEach((name) => allContactNames.add(name));

    // Aggregate images with page URL
    data.images.forEach((image) => {
      allImages.push({
        ...image,
        pageUrl: url,
      });
    });

    // Aggregate social media links
    data.socialMedia.forEach((social) => {
      const key = `${social.platform}:${social.url}`;
      if (!socialMediaMap.has(key)) {
        socialMediaMap.set(key, new Set());
      }
      socialMediaMap.get(key)!.add(url);
    });

    // Store unique headers and footers
    data.headers.forEach((header) => {
      const hash = hashContent(header);
      headerMap.set(hash, header);
    });

    data.footers.forEach((footer) => {
      const hash = hashContent(footer);
      footerMap.set(hash, footer);
    });
  }

  // Convert social media map to array
  const socialMedia = Array.from(socialMediaMap.entries()).map(([key, pages]) => {
    const [platform, url] = key.split(":");
    return {
      platform,
      url,
      foundOnPages: Array.from(pages),
    };
  });

  return {
    textContent: aggregatedText.trim(),
    metadata: {
      title: pages[0]?.title,
      description: pages[0]?.data.metadata.description,
      domain,
      totalPages: pages.length,
      scrapedAt: new Date().toISOString(),
    },
    images: allImages,
    contactInfo: {
      emails: Array.from(allEmails),
      phones: Array.from(allPhones),
      addresses: Array.from(allAddresses),
      contactNames: Array.from(allContactNames),
    },
    socialMedia,
    headers: Array.from(headerMap.entries()).map(([hash, content]) => ({
      content,
      uniqueId: hash,
    })),
    footers: Array.from(footerMap.entries()).map(([hash, content]) => ({
      content,
      uniqueId: hash,
    })),
  };
}

/**
 * Simple hash function for detecting duplicate headers/footers
 */
function hashContent(content: string): string {
  let hash = 0;
  for (let i = 0; i < content.length; i++) {
    const char = content.charCodeAt(i);
    hash = (hash << 5) - hash + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return Math.abs(hash).toString(16);
}
