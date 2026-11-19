DROP INDEX `finance_statements_card_ref_uq`;--> statement-breakpoint
-- One statement per month: if a month was imported under two card names, keep the most recent import.
DELETE FROM `finance_entries` WHERE `statement_id` IN (SELECT `id` FROM `finance_statements` WHERE `id` NOT IN (SELECT MAX(`id`) FROM `finance_statements` GROUP BY `ref`));--> statement-breakpoint
DELETE FROM `finance_statements` WHERE `id` NOT IN (SELECT MAX(`id`) FROM `finance_statements` GROUP BY `ref`);--> statement-breakpoint
CREATE UNIQUE INDEX `finance_statements_ref_uq` ON `finance_statements` (`ref`);
