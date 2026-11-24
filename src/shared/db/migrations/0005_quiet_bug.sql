CREATE TABLE `favorites` (
	`item_id` text PRIMARY KEY NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `preferences` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `read_state` (
	`item_id` text NOT NULL,
	`role_id` text NOT NULL,
	`disposition` text NOT NULL,
	`created_at` text NOT NULL,
	PRIMARY KEY(`item_id`, `role_id`)
);
