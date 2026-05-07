create table if not exists users (
  id varchar(64) primary key,
  email text not null unique,
  name text not null,
  email_verified integer not null default 0,
  image text,
  role varchar(32) not null default 'owner',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists users_by_email_idx on users(email);

create table if not exists sessions (
  id varchar(128) primary key,
  user_id varchar(64) not null references users(id),
  token text not null unique,
  expires_at timestamptz not null,
  ip_address text,
  user_agent text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists sessions_by_user_idx on sessions(user_id);
create index if not exists sessions_by_expires_idx on sessions(expires_at);

create table if not exists accounts (
  id varchar(128) primary key,
  user_id varchar(64) not null references users(id),
  account_id text not null,
  provider_id text not null,
  password text,
  access_token text,
  refresh_token text,
  id_token text,
  access_token_expires_at timestamptz,
  refresh_token_expires_at timestamptz,
  scope text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists accounts_by_user_idx on accounts(user_id);
create index if not exists accounts_by_provider_account_idx on accounts(provider_id, account_id);

create table if not exists verifications (
  id varchar(128) primary key,
  identifier text not null,
  value text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists verifications_by_identifier_idx on verifications(identifier);
create index if not exists verifications_by_expires_idx on verifications(expires_at);

create table if not exists general_reminders (
  id varchar(64) primary key,
  user_id varchar(64) not null references users(id),
  title text not null,
  detail text,
  status varchar(24) not null default 'pending',
  due_at timestamptz not null,
  snoozed_until timestamptz,
  notify_email integer not null default 1,
  notify_push integer not null default 1,
  sent_at timestamptz,
  last_error text,
  retries integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists general_reminders_by_user_created_idx on general_reminders(user_id, created_at);
create index if not exists general_reminders_by_status_due_idx on general_reminders(status, due_at);
create index if not exists general_reminders_by_snoozed_until_idx on general_reminders(snoozed_until);

create table if not exists notifications (
  id varchar(64) primary key,
  user_id varchar(64) not null references users(id),
  source_type varchar(32) not null,
  source_id varchar(64) not null,
  title text not null,
  body text not null,
  read_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists notifications_by_user_created_idx on notifications(user_id, created_at);
create index if not exists notifications_by_user_read_idx on notifications(user_id, read_at);

create table if not exists push_subscriptions (
  id varchar(64) primary key,
  user_id varchar(64) not null references users(id),
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists push_subscriptions_by_user_idx on push_subscriptions(user_id);
