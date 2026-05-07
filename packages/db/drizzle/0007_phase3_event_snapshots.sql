create table if not exists "event_snapshots" (
  "id" varchar(64) primary key not null,
  "source" varchar(64) not null,
  "title" varchar(128) not null,
  "detail" text not null,
  "at" timestamp with time zone not null,
  "origin_metadata" text,
  "created_at" timestamp with time zone default now() not null
);

create index if not exists "event_snapshots_by_at_idx" on "event_snapshots" ("at");
create index if not exists "event_snapshots_by_source_at_idx" on "event_snapshots" ("source","at");
