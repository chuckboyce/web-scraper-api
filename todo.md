# Web Scraper API - Project TODO

## Database Schema
- [x] Create scraping_jobs table (id, url, status, created_at, updated_at)
- [x] Create scraped_content table (job_id, text_content, metadata)
- [x] Create scraped_images table (job_id, image_url, local_path)
- [x] Create contact_info table (job_id, email, phone, address)
- [x] Create headers_footers table (job_id, type, content, is_unique)
- [x] Create social_media_links table (job_id, platform, url)

## Backend Scraping Logic
- [x] Implement web scraper utility using cheerio/jsdom
- [x] Implement text extraction to markdown format
- [x] Implement image downloader with local path storage
- [x] Implement contact information extractor (email, phone, address)
- [x] Implement social media link extractor
- [x] Implement header/footer extractor
- [ ] Implement multi-page scraping from same domain
- [x] Implement Google Drive integration with service account
- [x] Implement Google Drive folder structure creation (job folder with subfolders)
- [x] Implement Google Drive file upload for text, images, and metadata

## tRPC API Routes
- [x] POST /api/scrape - Submit URL for scraping (submitScrape)
- [x] GET /api/scrape/:id - Get scraping results (getResults)
- [x] GET /api/scrapes - List all scraping jobs (listJobs)
- [x] DELETE /api/scrape/:id - Delete a scraping job (deleteJob)
- [x] POST /api/scrape/:id/rescrape - Rescrape a job (rescrape)

## Admin Dashboard UI
- [x] Create dashboard layout with sidebar navigation
- [x] Create scraping jobs list page with status display
- [x] Create scraping results detail page
- [ ] Create search and filter functionality
- [x] Create rescrape button functionality
- [x] Create delete confirmation dialog
- [x] Display extracted content (text, images, contact info, social media)
- [x] Display unique headers and footers in separate tab

## Google Sheets Integration
- [x] Implement Google Sheets API integration
- [x] Create function to append scraping results to sheet
- [x] Update scraper router to log results to sheet
- [x] Add sheet ID parameter to API request (optional)
- [x] Handle sheet validation and error cases
- [x] Initialize Google APIs on server startup with service account
- [x] Use default GOOGLE_SHEET_ID from environment secrets
- [ ] Update sheet structure to match custom columns (Business Name, URL, Status, GBP Status, Owner Name, Owner Email, Folder Link, Socials)
- [ ] Update Status field with SCRAPING_COMPLETED or SCRAPING_FAILED
- [ ] Extract and populate Business Name from scraped data
- [ ] Extract and populate Owner Name and Email from contact info
- [ ] Format social media links for Socials column
- [ ] Handle Folder Link from Google Drive upload

## Shared Secret Authentication
- [x] Remove API key system (tables, utilities, routers)
- [x] Create shared secret validation middleware
- [x] Create public procedures that accept shared secret authentication
- [x] Add SCRAPER_API_SECRET environment variable
- [x] Update scraperRouter to support shared secret
- [x] Document shared secret usage

## Multi-Page Scraping
- [x] Create link discovery utility to find internal links
- [x] Create page crawler that follows links within same domain
- [x] Add maxPages parameter to control crawl depth
- [x] Aggregate results from multiple pages
- [x] Store page-level metadata (URL, page title, crawl order)
- [x] Add crawl progress tracking
- [x] Handle duplicate content detection (headers/footers hashing)

## Sitemap and Robots.txt Integration
- [x] Create utility to fetch sitemap.xml from domain
- [x] Create utility to fetch robots.txt from domain
- [x] Add sitemap and robots.txt to Google Drive upload
- [x] Handle missing sitemap/robots.txt gracefully
- [x] Parse sitemap.xml to extract all URLs for comprehensive scraping

## Google Auth Unification
- [x] Create unified Google Auth instance with both scopes
- [x] Refactor googleDrive.ts to use unified auth
- [x] Refactor googleSheets.ts to use unified auth
- [x] Update server startup to initialize unified auth

## Testing
- [ ] Write vitest tests for scraper utilities
- [ ] Write vitest tests for tRPC procedures
- [ ] Test API endpoints
- [ ] Test Google Sheets integration
- [ ] Test multi-page scraping functionality

## Deployment
- [ ] Save checkpoint with completed features
- [ ] Prepare for publishing
