CREATE TABLE `item_sources` (
	`item_id` text NOT NULL,
	`raw_entry_id` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`item_id`, `raw_entry_id`),
	FOREIGN KEY (`item_id`) REFERENCES `items`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`raw_entry_id`) REFERENCES `raw_entries`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `items` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`body_clean` text,
	`published_at` text,
	`archived_on_arrival` integer DEFAULT false NOT NULL,
	`embedding` blob,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `raw_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`url_hash` text NOT NULL,
	`url` text NOT NULL,
	`source_id` text,
	`title` text,
	`body_text` text,
	`published_at` text,
	`discovered_at` text NOT NULL,
	`archived_on_arrival` integer DEFAULT false NOT NULL,
	`item_id` text,
	FOREIGN KEY (`source_id`) REFERENCES `sources`(`id`) ON UPDATE no action ON DELETE set null
);
--> statement-breakpoint
CREATE UNIQUE INDEX `raw_entries_url_hash_uk` ON `raw_entries` (`url_hash`);--> statement-breakpoint
CREATE INDEX `raw_entries_item_idx` ON `raw_entries` (`item_id`);--> statement-breakpoint
CREATE TABLE `source_health` (
	`source_id` text PRIMARY KEY NOT NULL,
	`last_fetch_at` text,
	`last_ok_at` text,
	`consecutive_failures` integer DEFAULT 0 NOT NULL,
	`is_healthy` integer DEFAULT true NOT NULL,
	`next_fetch_at` text NOT NULL,
	`last_error` text,
	FOREIGN KEY (`source_id`) REFERENCES `sources`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `sources` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`title` text NOT NULL,
	`url` text NOT NULL,
	`is_paused` integer DEFAULT false NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `usage_log` (
	`id` text PRIMARY KEY NOT NULL,
	`caller` text NOT NULL,
	`role_id` text,
	`model` text NOT NULL,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL
);
