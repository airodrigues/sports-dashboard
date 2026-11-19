CREATE TABLE `finance_balances` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`kind` text NOT NULL,
	`account` text NOT NULL,
	`date` text NOT NULL,
	`start_date` text,
	`amount` real NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `finance_balances_kind_account_date_uq` ON `finance_balances` (`kind`,`account`,`date`);--> statement-breakpoint
CREATE TABLE `finance_entries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`statement_id` integer NOT NULL,
	`kind` text NOT NULL,
	`date` text NOT NULL,
	`description` text NOT NULL,
	`merchant` text,
	`segment` text,
	`category` text,
	`installment_n` integer,
	`installment_total` integer,
	`amount` real NOT NULL,
	`amount_usd` real,
	FOREIGN KEY (`statement_id`) REFERENCES `finance_statements`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `finance_entries_statement_idx` ON `finance_entries` (`statement_id`);--> statement-breakpoint
CREATE TABLE `finance_statements` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`card` text NOT NULL,
	`ref` text NOT NULL,
	`due_date` text NOT NULL,
	`closing_date` text,
	`total` real NOT NULL,
	`prev_total` real,
	`financed` real,
	`limit_total` real,
	`limit_available` real,
	`next_installments` real,
	`other_installments` real,
	`imported_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `finance_statements_card_ref_uq` ON `finance_statements` (`card`,`ref`);