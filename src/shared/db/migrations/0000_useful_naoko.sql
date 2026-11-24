CREATE TABLE `jobs` (
	`id` text PRIMARY KEY NOT NULL,
	`type` text NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`dedupe_key` text,
	`payload` text,
	`created_at` text NOT NULL,
	`claimed_at` text,
	`completed_at` text,
	`last_error` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `jobs_dedupe_key_uk` ON `jobs` (`dedupe_key`);--> statement-breakpoint
CREATE INDEX `jobs_status_idx` ON `jobs` (`status`);