create table if not exists tasks (
  id varchar(64) primary key,
  user_id varchar(64) not null references users(id),
  title text not null,
  notes text,
  status varchar(16) not null default 'open',
  priority varchar(16) not null default 'medium',
  due_date timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists tasks_by_user_status_idx on tasks(user_id, status);
create index if not exists tasks_by_user_due_date_idx on tasks(user_id, due_date);
create index if not exists tasks_by_priority_idx on tasks(priority);
create index if not exists tasks_by_created_idx on tasks(created_at);

create table if not exists trusted_actions (
  id varchar(64) primary key,
  user_id varchar(64) not null references users(id),
  action_type varchar(128) not null,
  resource_type varchar(128),
  category varchar(64),
  signature varchar(255) not null,
  scope text not null,
  is_active varchar(8) not null default 'true',
  last_used_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists trusted_actions_by_user_active_idx on trusted_actions(user_id, is_active);
create index if not exists trusted_actions_by_user_signature_idx on trusted_actions(user_id, signature);
create index if not exists trusted_actions_by_action_type_idx on trusted_actions(action_type);
