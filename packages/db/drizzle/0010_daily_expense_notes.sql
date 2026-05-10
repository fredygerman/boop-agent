create table if not exists daily_expense_notes (
  id varchar(64) primary key,
  user_id varchar(64) not null references users(id),
  note_date varchar(10) not null,
  body text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists daily_expense_notes_by_user_date_uidx
  on daily_expense_notes(user_id, note_date);

create index if not exists daily_expense_notes_by_date_idx
  on daily_expense_notes(note_date);
