CREATE TABLE `evaluations` (
	`item_id` text NOT NULL,
	`role_id` text NOT NULL,
	`state` text NOT NULL,
	`score` integer,
	`action_note` text,
	`origin` text NOT NULL,
	`prompt_version` text NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	PRIMARY KEY(`item_id`, `role_id`)
);
--> statement-breakpoint
CREATE TABLE `llm_receipts` (
	`id` text PRIMARY KEY NOT NULL,
	`logic_key` text NOT NULL,
	`caller` text NOT NULL,
	`role_id` text,
	`prompt_version` text,
	`status` text NOT NULL,
	`model` text NOT NULL,
	`response_text` text,
	`input_tokens` integer DEFAULT 0 NOT NULL,
	`output_tokens` integer DEFAULT 0 NOT NULL,
	`created_at` text NOT NULL,
	`completed_at` text
);
--> statement-breakpoint
CREATE UNIQUE INDEX `llm_receipts_logic_key_uk` ON `llm_receipts` (`logic_key`);