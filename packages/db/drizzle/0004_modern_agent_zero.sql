CREATE TABLE "approvals" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"action_type" varchar(64) NOT NULL,
	"resource_id" varchar(64) NOT NULL,
	"status" varchar(24) DEFAULT 'pending' NOT NULL,
	"payload" text NOT NULL,
	"approved_by" text,
	"rejected_reason" text,
	"resolved_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "audit_logs" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"actor" text NOT NULL,
	"action" varchar(64) NOT NULL,
	"entity_type" varchar(64) NOT NULL,
	"entity_id" varchar(64) NOT NULL,
	"metadata" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "clients" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text,
	"phone" text,
	"status" varchar(24) DEFAULT 'active' NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "deals" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"client_id" varchar(64) NOT NULL,
	"title" text NOT NULL,
	"stage" varchar(24) DEFAULT 'lead' NOT NULL,
	"owner" text,
	"amount" numeric(12, 2) DEFAULT '0' NOT NULL,
	"currency" varchar(8) DEFAULT 'USD' NOT NULL,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invoices" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"client_id" varchar(64) NOT NULL,
	"deal_id" varchar(64),
	"number" varchar(64) NOT NULL,
	"amount_due" numeric(12, 2) NOT NULL,
	"currency" varchar(8) DEFAULT 'USD' NOT NULL,
	"due_date" timestamp with time zone NOT NULL,
	"status" varchar(24) DEFAULT 'draft' NOT NULL,
	"issued_at" timestamp with time zone,
	"paid_at" timestamp with time zone,
	"notes" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment_reminders" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"schedule_id" varchar(64) NOT NULL,
	"invoice_id" varchar(64) NOT NULL,
	"client_id" varchar(64) NOT NULL,
	"status" varchar(24) DEFAULT 'queued' NOT NULL,
	"channel" varchar(24) DEFAULT 'email' NOT NULL,
	"reminder_type" varchar(24) DEFAULT 'upcoming' NOT NULL,
	"approval_id" varchar(64),
	"provider_message_id" text,
	"provider_status" text,
	"retries" integer DEFAULT 0 NOT NULL,
	"last_error" text,
	"sent_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "payment_schedules" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"invoice_id" varchar(64) NOT NULL,
	"cadence" varchar(128) NOT NULL,
	"timezone" varchar(64) DEFAULT 'UTC' NOT NULL,
	"enabled" integer DEFAULT 1 NOT NULL,
	"require_approval" integer DEFAULT 1 NOT NULL,
	"next_run_at" timestamp with time zone,
	"lease_owner" varchar(128),
	"lease_expires_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "deals" ADD CONSTRAINT "deals_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invoices" ADD CONSTRAINT "invoices_deal_id_deals_id_fk" FOREIGN KEY ("deal_id") REFERENCES "public"."deals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_reminders" ADD CONSTRAINT "payment_reminders_schedule_id_payment_schedules_id_fk" FOREIGN KEY ("schedule_id") REFERENCES "public"."payment_schedules"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_reminders" ADD CONSTRAINT "payment_reminders_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_reminders" ADD CONSTRAINT "payment_reminders_client_id_clients_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."clients"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_reminders" ADD CONSTRAINT "payment_reminders_approval_id_approvals_id_fk" FOREIGN KEY ("approval_id") REFERENCES "public"."approvals"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "payment_schedules" ADD CONSTRAINT "payment_schedules_invoice_id_invoices_id_fk" FOREIGN KEY ("invoice_id") REFERENCES "public"."invoices"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "approvals_by_status_idx" ON "approvals" USING btree ("status");--> statement-breakpoint
CREATE INDEX "audit_logs_by_entity_idx" ON "audit_logs" USING btree ("entity_type","entity_id");--> statement-breakpoint
CREATE INDEX "audit_logs_by_action_idx" ON "audit_logs" USING btree ("action");--> statement-breakpoint
CREATE INDEX "clients_by_status_idx" ON "clients" USING btree ("status");--> statement-breakpoint
CREATE INDEX "deals_by_stage_updated_idx" ON "deals" USING btree ("stage","updated_at");--> statement-breakpoint
CREATE INDEX "deals_by_client_idx" ON "deals" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "invoices_by_due_status_idx" ON "invoices" USING btree ("due_date","status");--> statement-breakpoint
CREATE INDEX "invoices_by_client_idx" ON "invoices" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "invoices_by_deal_idx" ON "invoices" USING btree ("deal_id");--> statement-breakpoint
CREATE INDEX "payment_reminders_by_status_created_idx" ON "payment_reminders" USING btree ("status","created_at");--> statement-breakpoint
CREATE INDEX "payment_reminders_by_invoice_idx" ON "payment_reminders" USING btree ("invoice_id");--> statement-breakpoint
CREATE INDEX "payment_reminders_by_schedule_idx" ON "payment_reminders" USING btree ("schedule_id");--> statement-breakpoint
CREATE INDEX "payment_schedules_by_next_run_enabled_idx" ON "payment_schedules" USING btree ("next_run_at","enabled");--> statement-breakpoint
CREATE INDEX "payment_schedules_by_invoice_idx" ON "payment_schedules" USING btree ("invoice_id");