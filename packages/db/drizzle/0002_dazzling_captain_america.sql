CREATE TABLE "drafts" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"conversation_id" varchar(64) NOT NULL,
	"kind" varchar(64) NOT NULL,
	"summary" text NOT NULL,
	"payload" text NOT NULL,
	"status" varchar(24) DEFAULT 'pending' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"decided_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "sendblue_dedup" (
	"handle" varchar(255) PRIMARY KEY NOT NULL,
	"claimed_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "settings" (
	"key" varchar(128) PRIMARY KEY NOT NULL,
	"value" text NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "usage_records" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"source" varchar(64) NOT NULL,
	"conversation_id" varchar(64),
	"turn_id" varchar(64),
	"agent_id" varchar(64),
	"model" varchar(128) NOT NULL,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"cache_read_tokens" integer DEFAULT 0 NOT NULL,
	"cache_creation_tokens" integer DEFAULT 0 NOT NULL,
	"cost_usd" numeric(12, 6) DEFAULT '0' NOT NULL,
	"duration_ms" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "agent_logs" ADD COLUMN "accounts" text;--> statement-breakpoint
ALTER TABLE "execution_agents" ADD COLUMN "mcp_servers" text DEFAULT '[]' NOT NULL;--> statement-breakpoint
ALTER TABLE "execution_agents" ADD COLUMN "cache_read_tokens" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "execution_agents" ADD COLUMN "cache_creation_tokens" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "execution_agents" ADD COLUMN "cost_usd" numeric(12, 6) DEFAULT '0' NOT NULL;--> statement-breakpoint
ALTER TABLE "execution_agents" ADD COLUMN "completed_at" timestamp with time zone;--> statement-breakpoint
CREATE INDEX "drafts_by_conversation_status_idx" ON "drafts" USING btree ("conversation_id","status");--> statement-breakpoint
CREATE INDEX "sendblue_dedup_by_handle_idx" ON "sendblue_dedup" USING btree ("handle");--> statement-breakpoint
CREATE INDEX "settings_by_key_idx" ON "settings" USING btree ("key");--> statement-breakpoint
CREATE INDEX "usage_records_by_conversation_idx" ON "usage_records" USING btree ("conversation_id");--> statement-breakpoint
CREATE INDEX "usage_records_by_agent_idx" ON "usage_records" USING btree ("agent_id");