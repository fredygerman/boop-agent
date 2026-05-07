create table if not exists action_proposals (
  id varchar(64) primary key,
  conversation_id varchar(64) not null,
  user_id varchar(64) references users(id),
  category varchar(32) not null,
  action_type varchar(64) not null,
  resource_type varchar(64),
  resource_id varchar(64),
  title text not null,
  summary text not null,
  payload text not null,
  before text,
  after text,
  risk_level varchar(16) not null default 'low',
  status varchar(24) not null default 'pending',
  expires_at timestamptz,
  resolved_at timestamptz,
  resolved_by text,
  execution_result text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists action_proposals_by_user_status_idx on action_proposals(user_id, status);
create index if not exists action_proposals_by_conversation_status_idx on action_proposals(conversation_id, status);
create index if not exists action_proposals_by_status_created_idx on action_proposals(status, created_at);
create index if not exists action_proposals_by_resource_idx on action_proposals(resource_type, resource_id);
