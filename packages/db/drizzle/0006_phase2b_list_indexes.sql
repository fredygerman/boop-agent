create index if not exists "automations_by_created_at_idx" on "automations" ("created_at");
create index if not exists "automations_by_updated_at_idx" on "automations" ("updated_at");
create index if not exists "automations_by_name_idx" on "automations" ("name");

create index if not exists "automation_runs_by_status_started_idx" on "automation_runs" ("status","started_at");

create index if not exists "clients_by_created_at_idx" on "clients" ("created_at");
create index if not exists "clients_by_updated_at_idx" on "clients" ("updated_at");
create index if not exists "clients_by_name_idx" on "clients" ("name");

create index if not exists "deals_by_updated_at_idx" on "deals" ("updated_at");
create index if not exists "deals_by_created_at_idx" on "deals" ("created_at");
create index if not exists "deals_by_title_idx" on "deals" ("title");

create index if not exists "invoices_by_updated_at_idx" on "invoices" ("updated_at");
create index if not exists "invoices_by_number_idx" on "invoices" ("number");
create index if not exists "invoices_by_status_idx" on "invoices" ("status");
