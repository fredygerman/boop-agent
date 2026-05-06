CREATE EXTENSION IF NOT EXISTS vector;

CREATE TABLE IF NOT EXISTS conversations (
  id varchar(64) PRIMARY KEY,
  title text,
  summary text,
  message_count integer NOT NULL DEFAULT 0,
  last_activity_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS messages (
  id varchar(64) PRIMARY KEY,
  conversation_id varchar(64) NOT NULL REFERENCES conversations(id),
  role varchar(16) NOT NULL,
  content text NOT NULL,
  agent_id varchar(64),
  turn_id varchar(64),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS messages_by_conversation_idx ON messages(conversation_id);

CREATE TABLE IF NOT EXISTS execution_agents (
  id varchar(64) PRIMARY KEY,
  conversation_id varchar(64),
  name text NOT NULL,
  task text NOT NULL,
  status varchar(24) NOT NULL,
  result text,
  error text,
  input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS agent_logs (
  id varchar(64) PRIMARY KEY,
  agent_id varchar(64) NOT NULL REFERENCES execution_agents(id),
  log_type varchar(32) NOT NULL,
  tool_name text,
  content text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS agent_logs_by_agent_idx ON agent_logs(agent_id);

CREATE TABLE IF NOT EXISTS memories (
  id varchar(64) PRIMARY KEY,
  content text NOT NULL,
  tier varchar(16) NOT NULL,
  segment varchar(32) NOT NULL,
  lifecycle varchar(16) NOT NULL DEFAULT 'active',
  importance integer NOT NULL DEFAULT 5,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS memories_by_lifecycle_idx ON memories(lifecycle);

CREATE TABLE IF NOT EXISTS memory_embeddings (
  id varchar(64) PRIMARY KEY,
  memory_id varchar(64) NOT NULL REFERENCES memories(id),
  embedding vector(1024) NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS memory_embeddings_by_memory_idx ON memory_embeddings(memory_id);
CREATE INDEX IF NOT EXISTS memory_embeddings_ivfflat_idx
ON memory_embeddings USING ivfflat (embedding vector_cosine_ops) WITH (lists = 100);
