CREATE TABLE `quick_action_results` (
	`id` text PRIMARY KEY NOT NULL,
	`item_id` text NOT NULL,
	`role_id` text NOT NULL,
	`action` text NOT NULL,
	`result` text NOT NULL,
	`created_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `qa_item_role_action_uk` ON `quick_action_results` (`item_id`,`role_id`,`action`);