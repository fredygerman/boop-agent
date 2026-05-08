import { index, numeric, pgTable, text, timestamp, varchar } from "drizzle-orm/pg-core";
import { clients } from "./clients";
import { deals } from "./deals";
import { users } from "./users";

export const engagements = pgTable(
  "engagements",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    userId: varchar("user_id", { length: 64 }).references(() => users.id),
    clientId: varchar("client_id", { length: 64 }).references(() => clients.id),
    dealId: varchar("deal_id", { length: 64 }).references(() => deals.id),
    title: text("title").notNull(),
    type: varchar("type", { length: 32 }).notNull().default("other"),
    status: varchar("status", { length: 24 }).notNull().default("active"),
    currency: varchar("currency", { length: 8 }).notNull(),
    description: text("description"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byUserStatusUpdated: index("engagements_by_user_status_updated_idx").on(table.userId, table.status, table.updatedAt),
    byStatusUpdated: index("engagements_by_status_updated_idx").on(table.status, table.updatedAt),
    byTitle: index("engagements_by_title_idx").on(table.title),
    byClient: index("engagements_by_client_idx").on(table.clientId),
    byDeal: index("engagements_by_deal_idx").on(table.dealId),
  }),
);

export const engagementParticipants = pgTable(
  "engagement_participants",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    engagementId: varchar("engagement_id", { length: 64 }).notNull().references(() => engagements.id, { onDelete: "cascade" }),
    name: text("name").notNull(),
    role: varchar("role", { length: 32 }).notNull().default("other"),
    contact: text("contact"),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byEngagement: index("engagement_participants_by_engagement_idx").on(table.engagementId),
    byRole: index("engagement_participants_by_role_idx").on(table.role),
  }),
);

export const engagementLedgerEntries = pgTable(
  "engagement_ledger_entries",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    engagementId: varchar("engagement_id", { length: 64 }).notNull().references(() => engagements.id, { onDelete: "cascade" }),
    participantId: varchar("participant_id", { length: 64 }).references(() => engagementParticipants.id, { onDelete: "set null" }),
    entryType: varchar("entry_type", { length: 32 }).notNull(),
    label: text("label").notNull(),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    currency: varchar("currency", { length: 8 }).notNull(),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
    notes: text("notes"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byEngagementOccurred: index("engagement_ledger_by_engagement_occurred_idx").on(table.engagementId, table.occurredAt),
    byEngagementType: index("engagement_ledger_by_engagement_type_idx").on(table.engagementId, table.entryType),
    byParticipant: index("engagement_ledger_by_participant_idx").on(table.participantId),
  }),
);

export const engagementAuditEvents = pgTable(
  "engagement_audit_events",
  {
    id: varchar("id", { length: 64 }).primaryKey(),
    engagementId: varchar("engagement_id", { length: 64 }).notNull().references(() => engagements.id, { onDelete: "cascade" }),
    actor: text("actor").notNull(),
    action: varchar("action", { length: 64 }).notNull(),
    payload: text("payload").notNull().default("{}"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    byEngagementCreated: index("engagement_audit_by_engagement_created_idx").on(table.engagementId, table.createdAt),
    byAction: index("engagement_audit_by_action_idx").on(table.action),
  }),
);
