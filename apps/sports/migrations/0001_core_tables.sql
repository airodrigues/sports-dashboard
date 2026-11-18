CREATE TABLE `activities` (
	`id` integer PRIMARY KEY NOT NULL,
	`type_key` text NOT NULL,
	`name` text,
	`start_local` text NOT NULL,
	`start_utc` text NOT NULL,
	`duration_s` real NOT NULL,
	`moving_duration_s` real,
	`distance_m` real DEFAULT 0 NOT NULL,
	`avg_speed_mps` real,
	`avg_hr` real,
	`max_hr` real,
	`elevation_gain_m` real,
	`hr_zone1_s` real,
	`hr_zone2_s` real,
	`hr_zone3_s` real,
	`hr_zone4_s` real,
	`hr_zone5_s` real,
	`training_load` real,
	`aerobic_te` real,
	`anaerobic_te` real,
	`vo2max` real,
	`start_lat` real,
	`start_lon` real,
	`fastest_1k_s` real,
	`fastest_5k_s` real,
	`fastest_10k_s` real,
	`fastest_21k_s` real,
	`split_summaries` text,
	`raw` text
);
--> statement-breakpoint
CREATE INDEX `activities_start_local` ON `activities` (`start_local`);--> statement-breakpoint
CREATE TABLE `activity_details` (
	`activity_id` integer PRIMARY KEY NOT NULL,
	`detail` text NOT NULL,
	`fetched_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `activity_weather` (
	`activity_id` integer PRIMARY KEY NOT NULL,
	`temp_c` real,
	`apparent_c` real,
	`humidity` real,
	`dew_point_c` real,
	`wind_kmh` real,
	`code` integer,
	`fetched_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `body_composition` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`measured_at` text NOT NULL,
	`weight_kg` real NOT NULL,
	`fat_pct` real,
	`visceral_fat` real,
	`bmi` real,
	`muscle_kg` real,
	`bone_kg` real,
	`bmr_kcal` real,
	`body_age` real,
	`water_pct` real,
	`skeletal_muscle_pct` real,
	`protein_pct` real,
	`note` text
);
--> statement-breakpoint
CREATE TABLE `daily_metrics` (
	`date` text PRIMARY KEY NOT NULL,
	`resting_hr` real,
	`stress_avg` real,
	`steps` integer,
	`bb_min` integer,
	`bb_max` integer,
	`bb_charged` integer,
	`bb_drained` integer,
	`bb_latest` integer,
	`bb_latest_at` text,
	`sleep_total_s` integer,
	`sleep_deep_s` integer,
	`sleep_light_s` integer,
	`sleep_rem_s` integer,
	`sleep_awake_s` integer,
	`sleep_score` integer,
	`hrv_last_night` integer,
	`hrv_weekly_avg` integer,
	`hrv_status` text,
	`vo2max` real
);
--> statement-breakpoint
CREATE TABLE `races` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`name` text NOT NULL,
	`date` text NOT NULL,
	`distance_m` real DEFAULT 21097.5 NOT NULL,
	`target_s` real NOT NULL,
	`location` text,
	`status` text DEFAULT 'active' NOT NULL,
	`result_s` real,
	`result_activity_id` integer
);
--> statement-breakpoint
CREATE TABLE `settings` (
	`id` integer PRIMARY KEY NOT NULL,
	`city_name` text DEFAULT 'São Paulo' NOT NULL,
	`lat` real DEFAULT -23.5505 NOT NULL,
	`lon` real DEFAULT -46.6333 NOT NULL,
	`garmin_key_expires_on` text,
	`garmin_auth_error` integer DEFAULT false NOT NULL,
	`backfill_daily_years` integer DEFAULT 2 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sync_state` (
	`stream` text PRIMARY KEY NOT NULL,
	`backfill_cursor` text,
	`backfill_done` integer DEFAULT false NOT NULL,
	`last_recent_at` text,
	`next_due_at` text,
	`blocked_until` text,
	`error_count` integer DEFAULT 0 NOT NULL,
	`last_error` text
);
--> statement-breakpoint
CREATE TABLE `weather_cache` (
	`key` text PRIMARY KEY NOT NULL,
	`payload` text NOT NULL,
	`expires_at` text NOT NULL
);
