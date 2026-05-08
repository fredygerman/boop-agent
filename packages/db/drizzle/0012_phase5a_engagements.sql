create table if not exists engagements (
  id varchar(64) primary key,
  user_id varchar(64) references users(id),
  client_id varchar(64) references clients(id),
  deal_id varchar(64) references deals(id),
  title text not null,
  type varchar(32) not null default 'other',
  status varchar(24) not null default 'active',
  currency varchar(8) not null,
  description text,
  notes text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

create index if not exists engagements_by_user_status_updated_idx
  on engagements(user_id, status, updated_at);
create index if not exists engagements_by_status_updated_idx
  on engagements(status, updated_at);
create index if not exists engagements_by_title_idx
  on engagements(title);
create index if not exists engagements_by_client_idx
  on engagements(client_id);
create index if not exists engagements_by_deal_idx
  on engagements(deal_id);

create table if not exists engagement_participants (
  id varchar(64) primary key,
  engagement_id varchar(64) not null references engagements(id) on delete cascade,
  name text not null,
  role varchar(32) not null default 'other',
  contact text,
  notes text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

create index if not exists engagement_participants_by_engagement_idx
  on engagement_participants(engagement_id);
create index if not exists engagement_participants_by_role_idx
  on engagement_participants(role);

create table if not exists engagement_ledger_entries (
  id varchar(64) primary key,
  engagement_id varchar(64) not null references engagements(id) on delete cascade,
  participant_id varchar(64) references engagement_participants(id) on delete set null,
  entry_type varchar(32) not null,
  label text not null,
  amount numeric(14, 2) not null,
  currency varchar(8) not null,
  occurred_at timestamp with time zone not null default now(),
  notes text,
  created_at timestamp with time zone not null default now(),
  updated_at timestamp with time zone not null default now()
);

create index if not exists engagement_ledger_by_engagement_occurred_idx
  on engagement_ledger_entries(engagement_id, occurred_at);
create index if not exists engagement_ledger_by_engagement_type_idx
  on engagement_ledger_entries(engagement_id, entry_type);
create index if not exists engagement_ledger_by_participant_idx
  on engagement_ledger_entries(participant_id);

create table if not exists engagement_audit_events (
  id varchar(64) primary key,
  engagement_id varchar(64) not null references engagements(id) on delete cascade,
  actor text not null,
  action varchar(64) not null,
  payload text not null default '{}',
  created_at timestamp with time zone not null default now()
);

create index if not exists engagement_audit_by_engagement_created_idx
  on engagement_audit_events(engagement_id, created_at);
create index if not exists engagement_audit_by_action_idx
  on engagement_audit_events(action);
