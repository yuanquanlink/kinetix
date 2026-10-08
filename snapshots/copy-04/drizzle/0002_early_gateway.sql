CREATE TABLE `feedback` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`created_at` text DEFAULT CURRENT_TIMESTAMP NOT NULL,
	`kind` text NOT NULL,
	`category` text NOT NULL,
	`message` text NOT NULL,
	`contact` text,
	`payload_json` text
);
--> statement-breakpoint
CREATE INDEX `feedback_kind_created_idx` ON `feedback` (`kind`,`created_at`);