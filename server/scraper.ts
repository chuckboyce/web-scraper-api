import axios from "axios";
import * as cheerio from "cheerio";
import { storagePut } from "./storage";

export interface ScrapedData {
  textContent: string;
  metadata: {
    title?: string;
    description?: string;
    url: string;
    scrapedAt: string;
  };
  images: Array<{
    url: string;
    altText?: string;
    localPath: string;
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
  }>;
  headers: string[];
  footers: string[];
}

/**
 * Extract text content from HTML and convert to markdown
 */
function extractTextContent($: cheerio.CheerioAPI): string {
  // Remove script and style elements
  $("script, style, noscript").remove();

  // Extract main content
  let content = "";

  // Try to find main content area
  const mainContent = $("main, article, [role='main']").first();
  const contentArea = mainContent.length > 0 ? mainContent : $("body");

  // Extract headings and paragraphs
  contentArea.find("h1, h2, h3, h4, h5, h6, p, ul, ol, blockquote, pre").each((i, elem) => {
    const $elem = $(elem);
    const tagName = elem.name.toLowerCase();
    const text = $elem.text().trim();

    if (text) {
      switch (tagName) {
        case "h1":
          content += `# ${text}\n\n`;
          break;
        case "h2":
          content += `## ${text}\n\n`;
          break;
        case "h3":
          content += `### ${text}\n\n`;
          break;
        case "h4":
          content += `#### ${text}\n\n`;
          break;
        case "h5":
          content += `##### ${text}\n\n`;
          break;
        case "h6":
          content += `###### ${text}\n\n`;
          break;
        case "p":
          content += `${text}\n\n`;
          break;
        case "ul":
        case "ol":
          $elem.find("li").each((j, li) => {
            const liText = $(li).text().trim();
            if (liText) {
              content += `- ${liText}\n`;
            }
          });
          content += "\n";
          break;
        case "blockquote":
          content += `> ${text}\n\n`;
          break;
        case "pre":
          content += `\`\`\`\n${text}\n\`\`\`\n\n`;
          break;
      }
    }
  });

  return content.trim();
}

/**
 * Extract metadata from HTML
 */
function extractMetadata($: cheerio.CheerioAPI, url: string) {
  const title = $("title").text() || $("meta[property='og:title']").attr("content") || "";
  const description = $("meta[name='description']").attr("content") || $("meta[property='og:description']").attr("content") || "";

  return {
    title,
    description,
    url,
    scrapedAt: new Date().toISOString(),
  };
}

/**
 * Extract images from HTML
 */
async function extractImages($: cheerio.CheerioAPI, url: string): Promise<ScrapedData["images"]> {
  const images: ScrapedData["images"] = [];
  const baseUrl = new URL(url).origin;

  const imgElements = $("img");
  for (let i = 0; i < Math.min(imgElements.length, 50); i++) {
    const $img = $(imgElements[i]);
    let imgUrl = $img.attr("src");

    if (!imgUrl) continue;

    // Convert relative URLs to absolute
    if (imgUrl.startsWith("/")) {
      imgUrl = baseUrl + imgUrl;
    } else if (!imgUrl.startsWith("http")) {
      imgUrl = baseUrl + "/" + imgUrl;
    }

    const altText = $img.attr("alt") || "";

    try {
      // Download image
      const response = await axios.get(imgUrl, { responseType: "arraybuffer", timeout: 5000 });
      const buffer = Buffer.from(response.data);

      // Determine file extension
      const contentType = response.headers["content-type"] || "image/jpeg";
      const ext = contentType.includes("png") ? "png" : contentType.includes("gif") ? "gif" : contentType.includes("webp") ? "webp" : "jpg";

      // Upload to S3
      const fileName = `images/${Date.now()}-${i}.${ext}`;
      const { url: s3Url } = await storagePut(fileName, buffer, contentType);

      images.push({
        url: imgUrl,
        altText: altText || undefined,
        localPath: s3Url,
      });
    } catch (error) {
      console.error(`Failed to download image ${imgUrl}:`, error);
    }
  }

  return images;
}

/**
 * Extract contact information (emails, phones, addresses)
 */
function extractContactInfo($: cheerio.CheerioAPI): ScrapedData["contactInfo"] {
  const contactInfo = {
    emails: [] as string[],
    phones: [] as string[],
    addresses: [] as string[],
    contactNames: [] as string[],
  };

  // Email regex
  const emailRegex = /[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g;

  // Phone regex (basic patterns)
  const phoneRegex = /(\+?1[-.\s]?)?\(?([0-9]{3})\)?[-.\s]?([0-9]{3})[-.\s]?([0-9]{4})/g;

  // Get all text content
  const bodyText = $("body").text();

  // Extract emails
  const emailMatches = bodyText.match(emailRegex);
  if (emailMatches) {
    contactInfo.emails = Array.from(new Set(emailMatches));
  }

  // Extract phone numbers
  const phoneMatches = bodyText.match(phoneRegex);
  if (phoneMatches) {
    contactInfo.phones = Array.from(new Set(phoneMatches));
  }

  // Extract addresses (look for common address patterns)
  const addressElements = $("address, [class*='address'], [class*='contact']");
  addressElements.each((i, elem) => {
    const text = $(elem).text().trim();
    if (text && text.length > 10) {
      contactInfo.addresses.push(text);
    }
  });

  // Extract contact names (look for common patterns)
  const contactNameElements = $("[class*='contact-name'], [class*='author'], [class*='person']");
  contactNameElements.each((i, elem) => {
    const text = $(elem).text().trim();
    if (text && text.length < 100) {
      contactInfo.contactNames.push(text);
    }
  });

  return contactInfo;
}

/**
 * Extract social media links
 */
function extractSocialMedia($: cheerio.CheerioAPI): ScrapedData["socialMedia"] {
  const socialMedia: ScrapedData["socialMedia"] = [];
  const socialPlatforms: Record<string, string[]> = {
    facebook: ["facebook.com", "fb.com"],
    twitter: ["twitter.com", "x.com"],
    instagram: ["instagram.com"],
    linkedin: ["linkedin.com"],
    youtube: ["youtube.com"],
    tiktok: ["tiktok.com"],
    github: ["github.com"],
    pinterest: ["pinterest.com"],
  };

  const links = $("a[href]");
  links.each((i, elem) => {
    const href = $(elem).attr("href");
    if (!href) return;

    for (const [platform, domains] of Object.entries(socialPlatforms)) {
      if (domains.some((domain) => href.includes(domain))) {
        // Check if already added
        if (!socialMedia.some((sm) => sm.url === href)) {
          socialMedia.push({
            platform,
            url: href,
          });
        }
      }
    }
  });

  return socialMedia;
}

/**
 * Extract header content
 */
function extractHeader($: cheerio.CheerioAPI): string {
  const headerElem = $("header").first();
  if (headerElem.length === 0) return "";

  return headerElem.html() || "";
}

/**
 * Extract footer content
 */
function extractFooter($: cheerio.CheerioAPI): string {
  const footerElem = $("footer").first();
  if (footerElem.length === 0) return "";

  return footerElem.html() || "";
}

/**
 * Main scraper function
 */
export async function scrapeWebsite(url: string): Promise<ScrapedData> {
  try {
    // Validate URL
    new URL(url);

    // Fetch the webpage
    const response = await axios.get(url, {
      timeout: 10000,
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36",
      },
    });

    const $ = cheerio.load(response.data);

    // Extract all data
    const textContent = extractTextContent($);
    const metadata = extractMetadata($, url);
    const images = await extractImages($, url);
    const contactInfo = extractContactInfo($);
    const socialMedia = extractSocialMedia($);
    const header = extractHeader($);
    const footer = extractFooter($);

    return {
      textContent,
      metadata,
      images,
      contactInfo,
      socialMedia,
      headers: header ? [header] : [],
      footers: footer ? [footer] : [],
    };
  } catch (error) {
    throw new Error(`Failed to scrape website: ${error instanceof Error ? error.message : String(error)}`);
  }
}
