create table if not exists home_assistant_settings (
  id varchar(64) primary key,
  user_id varchar(64) not null references users(id),
  base_url text not null,
  access_token text not null,
  enabled integer not null default 1,
  last_check_at timestamptz,
  last_check_ok integer,
  last_check_message text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists home_assistant_settings_by_user_uidx on home_assistant_settings(user_id);
create index if not exists home_assistant_settings_by_enabled_idx on home_assistant_settings(enabled);
