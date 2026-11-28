-- ============================================================
-- Sapiência — Schema Supabase para autenticação e persistência
-- Executar no Supabase Dashboard → SQL Editor
-- ============================================================

-- Tabela de registros de treino
CREATE TABLE IF NOT EXISTS training_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  original_id TEXT,
  theme_title TEXT NOT NULL,
  text TEXT NOT NULL,
  date TIMESTAMPTZ NOT NULL,
  time_seconds INT NOT NULL DEFAULT 0,
  word_count INT NOT NULL DEFAULT 0,
  estimated_lines INT NOT NULL DEFAULT 0,
  scores JSONB NOT NULL,
  total_score INT NOT NULL,
  critical_situations TEXT[] DEFAULT '{}',
  checklist_c5 JSONB NOT NULL,
  correction_mode TEXT CHECK (correction_mode IN ('realtime', 'final')),
  ai_evaluation JSONB,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_training_records_user_id ON training_records(user_id);
CREATE INDEX IF NOT EXISTS idx_training_records_date ON training_records(user_id, date DESC);

-- Tabela de favoritos
CREATE TABLE IF NOT EXISTS favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  repertory_id TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, repertory_id)
);

CREATE INDEX IF NOT EXISTS idx_favorites_user_id ON favorites(user_id);

-- Habilitar Row Level Security
ALTER TABLE training_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE favorites ENABLE ROW LEVEL SECURITY;

-- Políticas RLS para training_records
CREATE POLICY "Users can view own records"
  ON training_records FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own records"
  ON training_records FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own records"
  ON training_records FOR UPDATE
  USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own records"
  ON training_records FOR DELETE
  USING (auth.uid() = user_id);

-- Políticas RLS para favorites
CREATE POLICY "Users can view own favorites"
  ON favorites FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own favorites"
  ON favorites FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own favorites"
  ON favorites FOR DELETE
  USING (auth.uid() = user_id);