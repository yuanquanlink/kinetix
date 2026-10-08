CREATE TABLE `assessments` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`goal` text NOT NULL,
	`height_cm` integer NOT NULL,
	`score` integer NOT NULL,
	`shoulder_hip_ratio` real NOT NULL,
	`upper_lower_ratio` real NOT NULL,
	`shoulder_tilt` real NOT NULL,
	`hip_tilt` real NOT NULL,
	`head_offset` real NOT NULL,
	`summary` text NOT NULL,
	`metrics_json` text NOT NULL,
	`recommendations_json` text NOT NULL
);
