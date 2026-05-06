CREATE TABLE "agent_logs" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"agent_id" varchar(64) NOT NULL,
	"log_type" varchar(32) NOT NULL,
	"tool_name" text,
	"content" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "conversations" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"title" text,
	"summary" text,
	"message_count" integer DEFAULT 0 NOT NULL,
	"last_activity_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "execution_agents" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"conversation_id" varchar(64),
	"name" text NOT NULL,
	"task" text NOT NULL,
	"status" varchar(24) NOT NULL,
	"result" text,
	"error" text,
	"input_tokens" integer DEFAULT 0 NOT NULL,
	"output_tokens" integer DEFAULT 0 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "memories" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"content" text NOT NULL,
	"tier" varchar(16) NOT NULL,
	"segment" varchar(32) NOT NULL,
	"lifecycle" varchar(16) DEFAULT 'active' NOT NULL,
	"importance" integer DEFAULT 5 NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "memory_embeddings" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"memory_id" varchar(64) NOT NULL,
	"embedding" text NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "messages" (
	"id" varchar(64) PRIMARY KEY NOT NULL,
	"conversation_id" varchar(64) NOT NULL,
	"role" varchar(16) NOT NULL,
	"content" text NOT NULL,
	"agent_id" varchar(64),
	"turn_id" varchar(64),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "agent_logs" ADD CONSTRAINT "agent_logs_agent_id_execution_agents_id_fk" FOREIGN KEY ("agent_id") REFERENCES "public"."execution_agents"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "memory_embeddings" ADD CONSTRAINT "memory_embeddings_memory_id_memories_id_fk" FOREIGN KEY ("memory_id") REFERENCES "public"."memories"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "messages" ADD CONSTRAINT "messages_conversation_id_conversations_id_fk" FOREIGN KEY ("conversation_id") REFERENCES "public"."conversations"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "agent_logs_by_agent_idx" ON "agent_logs" USING btree ("agent_id");--> statement-breakpoint
CREATE INDEX "memories_by_lifecycle_idx" ON "memories" USING btree ("lifecycle");--> statement-breakpoint
CREATE INDEX "memory_embeddings_by_memory_idx" ON "memory_embeddings" USING btree ("memory_id");--> statement-breakpoint
CREATE INDEX "memory_embeddings_ivfflat_idx" ON "memory_embeddings" USING ivfflat ((embedding::vector(1024)) vector_cosine_ops) WITH (lists=100);--> statement-breakpoint
CREATE INDEX "messages_by_conversation_idx" ON "messages" USING btree ("conversation_id");