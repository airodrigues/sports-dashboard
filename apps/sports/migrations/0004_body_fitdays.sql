ALTER TABLE `body_composition` ADD `subcutaneous_fat_pct` real;--> statement-breakpoint
ALTER TABLE `body_composition` ADD `fat_mass_kg` real;--> statement-breakpoint
ALTER TABLE `body_composition` ADD `fat_free_mass_kg` real;--> statement-breakpoint
ALTER TABLE `body_composition` ADD `skeletal_muscle_kg` real;--> statement-breakpoint
ALTER TABLE `body_composition` ADD `muscle_rate_pct` real;--> statement-breakpoint
ALTER TABLE `body_composition` ADD `protein_mass_kg` real;--> statement-breakpoint
ALTER TABLE `body_composition` ADD `water_kg` real;--> statement-breakpoint
ALTER TABLE `body_composition` ADD `asmi` real;--> statement-breakpoint
ALTER TABLE `body_composition` ADD `body_score` real;--> statement-breakpoint
ALTER TABLE `body_composition` ADD `obesity_pct` real;--> statement-breakpoint
ALTER TABLE `body_composition` ADD `target_weight_kg` real;--> statement-breakpoint
ALTER TABLE `body_composition` ADD `weight_control_kg` real;--> statement-breakpoint
ALTER TABLE `body_composition` ADD `fat_control_kg` real;--> statement-breakpoint
ALTER TABLE `body_composition` ADD `muscle_control_kg` real;--> statement-breakpoint
ALTER TABLE `body_composition` ADD `source` text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE `body_composition` ADD `extras` text;--> statement-breakpoint
-- Hand-edited: minute precision and no duplicates before the unique index (dedupe key of the Fitdays import).
UPDATE `body_composition` SET `measured_at` = substr(`measured_at`, 1, 16);--> statement-breakpoint
DELETE FROM `body_composition` WHERE `id` NOT IN (SELECT MIN(`id`) FROM `body_composition` GROUP BY `measured_at`);--> statement-breakpoint
CREATE UNIQUE INDEX `body_measured_at_uq` ON `body_composition` (`measured_at`);