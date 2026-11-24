CREATE TABLE `roles` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`goal` text NOT NULL,
	`inclusion_rules` text DEFAULT '' NOT NULL,
	`noise_rules` text DEFAULT '' NOT NULL,
	`noise_keywords` text DEFAULT '' NOT NULL,
	`report_format` text DEFAULT '' NOT NULL,
	`quick_actions` text,
	`compiled_system_prompt` text NOT NULL,
	`prompt_overridden` integer DEFAULT false NOT NULL,
	`prompt_version` text NOT NULL,
	`hotkey` integer,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `roles_hotkey_active_uk` ON `roles` (`hotkey`) WHERE is_active = 1 AND hotkey IS NOT NULL;