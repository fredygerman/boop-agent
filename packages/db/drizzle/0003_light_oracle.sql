CREATE TABLE "automation_runs" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"automation_id" varchar(64) NOT NULL,
	"status" varchar(24) NOT NULL,
	"result" text,
	"error" text,
	"agent_id" varchar(64),
	"started_at" timestamp with time zone DEFAULT now() NOT NULL,
	"completed_at" timestamp with time zone
);
--> statement-breakpoint
CREATE TABLE "automations" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"task" text NOT NULL,
	"integrations" text DEFAULT '[]' NOT NULL,
	"schedule" varchar(128) NOT NULL,
	"timezone" varchar(64) NOT NULL,
	"enabled" integer DEFAULT 1 NOT NULL,
	"next_run_at" timestamp with time zone,
	"last_run_at" timestamp with time zone,
	"notify_conversation_id" varchar(64),
	"lease_owner" varchar(128),
	"lease_expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "automation_runs" ADD CONSTRAINT "automation_runs_automation_id_automations_id_fk" FOREIGN KEY ("automation_id") REFERENCES "public"."automations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "automation_runs_by_automation_idx" ON "automation_runs" USING btree ("automation_id");--> statement-breakpoint
CREATE INDEX "automation_runs_by_started_idx" ON "automation_runs" USING btree ("started_at");--> statement-breakpoint
CREATE INDEX "automations_by_enabled_next_run_idx" ON "automations" USING btree ("enabled","next_run_at");