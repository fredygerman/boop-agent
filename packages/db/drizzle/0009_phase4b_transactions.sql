create table if not exists transactions (
  id varchar(64) primary key,
  user_id varchar(64) references users(id),
  client_id varchar(64) references clients(id),
  invoice_id varchar(64) references invoices(id),
  type varchar(24) not null,
  amount numeric(12, 2) not null,
  currency varchar(8) not null default 'USD',
  category text,
  counterparty text,
  description text,
  payment_method text,
  source varchar(24) not null default 'manual',
  status varchar(24) not null default 'posted',
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists transactions_by_occurred_at_idx on transactions(occurred_at);
create index if not exists transactions_by_type_occurred_idx on transactions(type, occurred_at);
create index if not exists transactions_by_client_idx on transactions(client_id);
create index if not exists transactions_by_invoice_idx on transactions(invoice_id);
create index if not exists transactions_by_user_occurred_idx on transactions(user_id, occurred_at);
