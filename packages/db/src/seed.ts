import { eq } from "drizzle-orm";
import { hashPassword } from "better-auth/crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { accounts, clients, deals, generalReminders, invoices, transactions, users } from "./schema.js";

const DEFAULT_USER = {
  id: "user_default_owner",
  email: "owner@boop.local",
  name: "Boop Owner",
  role: "owner" as const,
};
const DEFAULT_PASSWORD = process.env.BOOP_SEED_DEFAULT_PASSWORD?.trim() || "boop12345";

function daysFromNow(days: number): Date {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d;
}

async function ensureDefaultUser() {
  const { db } = await import("./client.js");
  const existing = await db.select().from(users).where(eq(users.email, DEFAULT_USER.email)).limit(1);
  if (existing.length > 0) {
    const row = existing[0];
    await db
      .update(users)
      .set({
        name: DEFAULT_USER.name,
        role: DEFAULT_USER.role,
        updatedAt: new Date(),
      })
      .where(eq(users.id, row.id));
    return row.id;
  }

  await db.insert(users).values({
    id: DEFAULT_USER.id,
    email: DEFAULT_USER.email,
    name: DEFAULT_USER.name,
    role: DEFAULT_USER.role,
    emailVerified: 1,
  });

  return DEFAULT_USER.id;
}

async function ensureDefaultCredentialAccount(userId: string) {
  const { db } = await import("./client.js");
  const hashedPassword = await hashPassword(DEFAULT_PASSWORD);
  const existing = await db
    .select()
    .from(accounts)
    .where(eq(accounts.id, `acct_credential_${userId}`))
    .limit(1);

  if (existing.length > 0) {
    await db
      .update(accounts)
      .set({
        userId,
        accountId: userId,
        providerId: "credential",
        password: hashedPassword,
        updatedAt: new Date(),
      })
      .where(eq(accounts.id, existing[0].id));
    return;
  }

  await db.insert(accounts).values({
    id: `acct_credential_${userId}`,
    userId,
    accountId: userId,
    providerId: "credential",
    password: hashedPassword,
  });
}

async function seedStarterData(userId: string) {
  const { db } = await import("./client.js");
  await db
    .insert(clients)
    .values([
      {
        id: "client_acme",
        name: "Acme Corp",
        email: "ap@acme.test",
        phone: "+1-555-0101",
        status: "active",
        notes: "Priority customer",
      },
      {
        id: "client_northwind",
        name: "Northwind Studio",
        email: "finance@northwind.test",
        phone: "+1-555-0102",
        status: "active",
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(deals)
    .values([
      {
        id: "deal_acme_retainer",
        clientId: "client_acme",
        title: "Q2 Retainer",
        stage: "won",
        owner: "Boop Owner",
        amount: "12000.00",
        currency: "USD",
      },
      {
        id: "deal_northwind_rollout",
        clientId: "client_northwind",
        title: "Automation Rollout",
        stage: "proposal",
        owner: "Boop Owner",
        amount: "8000.00",
        currency: "USD",
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(invoices)
    .values([
      {
        id: "inv_acme_1001",
        clientId: "client_acme",
        dealId: "deal_acme_retainer",
        number: "INV-1001",
        amountDue: "3500.00",
        currency: "USD",
        dueDate: daysFromNow(7),
        status: "sent",
        issuedAt: daysFromNow(-3),
      },
      {
        id: "inv_northwind_1002",
        clientId: "client_northwind",
        dealId: "deal_northwind_rollout",
        number: "INV-1002",
        amountDue: "2200.00",
        currency: "USD",
        dueDate: daysFromNow(14),
        status: "draft",
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(generalReminders)
    .values([
      {
        id: "reminder_followup_acme",
        userId,
        title: "Follow up on INV-1001",
        detail: "Check if Acme needs a revised payment schedule.",
        status: "pending",
        dueAt: daysFromNow(1),
        notifyEmail: 0,
        notifyPush: 0,
      },
      {
        id: "reminder_pipeline_review",
        userId,
        title: "Review open pipeline",
        detail: "Review Northwind proposal milestones.",
        status: "pending",
        dueAt: daysFromNow(2),
        notifyEmail: 0,
        notifyPush: 0,
      },
    ])
    .onConflictDoNothing();

  await db
    .insert(transactions)
    .values([
      {
        id: "txn_seed_001",
        userId,
        clientId: "client_acme",
        invoiceId: "inv_acme_1001",
        type: "income",
        amount: "1500.00",
        currency: "USD",
        category: "retainer",
        counterparty: "Acme Corp",
        description: "Partial payment for INV-1001",
        paymentMethod: "bank_transfer",
        source: "manual",
        status: "posted",
        occurredAt: daysFromNow(-1),
      },
      {
        id: "txn_seed_002",
        userId,
        type: "expense",
        amount: "320.00",
        currency: "USD",
        category: "operations",
        counterparty: "Cloud Hosting Vendor",
        description: "Monthly infrastructure invoice",
        paymentMethod: "card",
        source: "manual",
        status: "posted",
        occurredAt: daysFromNow(-2),
      },
    ])
    .onConflictDoNothing();
}

async function main() {
  loadEnvFromProjectRoot();
  await assertSchemaReady();
  const userId = await ensureDefaultUser();
  await ensureDefaultCredentialAccount(userId);
  await seedStarterData(userId);
  console.log(`seed complete (default user: ${DEFAULT_USER.email}, password: ${DEFAULT_PASSWORD})`);
}

async function assertSchemaReady() {
  const { db } = await import("./client.js");
  try {
    await db.execute("select 1 from users limit 1");
  } catch (error) {
    const err = error as { message?: string; cause?: { message?: string; code?: string } };
    const combined = `${err?.message ?? ""}\n${err?.cause?.message ?? ""}`;
    if (err?.cause?.code === "42P01" || combined.includes('relation "users" does not exist')) {
      throw new Error("Database schema is not migrated yet. Run `pnpm db:migrate` before `pnpm db:seed`.");
    }
    throw error;
  }
}

function loadEnvFromProjectRoot() {
  const here = dirname(fileURLToPath(import.meta.url));
  const root = resolve(here, "../../..");
  for (const file of [".env.local", ".env"]) {
    const fullPath = resolve(root, file);
    if (!existsSync(fullPath)) continue;
    const lines = readFileSync(fullPath, "utf8").split("\n");
    for (const line of lines) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const match = trimmed.match(/^([A-Z0-9_]+)=(.*)$/);
      if (!match) continue;
      const key = match[1];
      const value = match[2];
      if (process.env[key] === undefined) process.env[key] = value;
    }
  }
}

main()
  .catch((err) => {
    console.error(err);
    process.exitCode = 1;
  })
  .finally(async () => {
    const { pool } = await import("./client.js");
    await pool.end();
  });
