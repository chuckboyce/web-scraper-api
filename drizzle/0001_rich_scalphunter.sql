CREATE TABLE `contact_info` (
	`id` int AUTO_INCREMENT NOT NULL,
	`jobId` int NOT NULL,
	`email` varchar(320),
	`phone` varchar(50),
	`address` text,
	`contactName` varchar(255),
	`isManuallyEdited` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `contact_info_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `header_footers` (
	`id` int AUTO_INCREMENT NOT NULL,
	`jobId` int NOT NULL,
	`type` enum('header','footer') NOT NULL,
	`content` text NOT NULL,
	`isUnique` int NOT NULL DEFAULT 1,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `header_footers_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `scraped_content` (
	`id` int AUTO_INCREMENT NOT NULL,
	`jobId` int NOT NULL,
	`textContent` text NOT NULL,
	`metadata` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `scraped_content_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `scraped_images` (
	`id` int AUTO_INCREMENT NOT NULL,
	`jobId` int NOT NULL,
	`imageUrl` varchar(2048) NOT NULL,
	`localPath` varchar(2048) NOT NULL,
	`altText` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `scraped_images_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `scraping_jobs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`url` varchar(2048) NOT NULL,
	`status` enum('pending','scraping','completed','failed') NOT NULL DEFAULT 'pending',
	`errorMessage` text,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `scraping_jobs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `social_media_links` (
	`id` int AUTO_INCREMENT NOT NULL,
	`jobId` int NOT NULL,
	`platform` varchar(50) NOT NULL,
	`url` varchar(2048) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `social_media_links_id` PRIMARY KEY(`id`)
);
