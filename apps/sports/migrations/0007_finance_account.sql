CREATE TABLE `finance_account_entries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`ref` text NOT NULL,
	`date` text NOT NULL,
	`kind` text NOT NULL,
	`description` text NOT NULL,
	`merchant` text,
	`category` text,
	`nature` text NOT NULL,
	`amount` real NOT NULL
);
--> statement-breakpoint
CREATE INDEX `finance_account_entries_ref_idx` ON `finance_account_entries` (`ref`);--> statement-breakpoint
ALTER TABLE `settings` ADD `finance_limit_total` real;