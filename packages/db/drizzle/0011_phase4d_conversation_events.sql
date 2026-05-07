create table if not exists conversation_events (
  id varchar(64) primary key,
  conversation_id varchar(64) not null references conversations(id),
  turn_id varchar(64),
  type varchar(32) not null,
  resource_type varchar(64),
  resource_id varchar(64),
  payload text not null default '{}',
  created_at timestamp with time zone not null default now()
);

create index if not exists conversation_events_by_conversation_idx
  on conversation_events(conversation_id, created_at);

create index if not exists conversation_events_by_conversation_turn_idx
  on conversation_events(conversation_id, turn_id);

create index if not exists conversation_events_by_resource_idx
  on conversation_events(resource_type, resource_id);
