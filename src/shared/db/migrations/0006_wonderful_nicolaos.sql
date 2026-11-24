CREATE TABLE `notifications` (
	`item_id` text NOT NULL,
	`role_id` text NOT NULL,
	`origin` text NOT NULL,
	`pushed_at` text NOT NULL,
	PRIMARY KEY(`item_id`, `role_id`)
);
--> statement-breakpoint
CREATE TABLE `push_subscriptions` (
	`id` text PRIMARY KEY NOT NULL,
	`endpoint` text NOT NULL,
	`p256dh` text NOT NULL,
	`auth` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `push_subscriptions_endpoint_uk` ON `push_subscriptions` (`endpoint`);