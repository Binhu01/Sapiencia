import type { VercelRequest, VercelResponse } from '@vercel/node'
import { createClient } from '@supabase/supabase-js'

/**
 * Serverless function para migrar dados do localStorage (guest) para o banco Supabase.
 * Recebe array de TrainingRecord[] e insere com user_id do JWT.
 */
export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Método não permitido. Use POST.' })
  }

  // Validar token JWT do Supabase
  const authHeader = req.headers.authorization
  if (!authHeader?.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Token de autenticação ausente.' })
  }

  const token = authHeader.slice(7)
  const supabaseUrl = process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL
  const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY

  if (!supabaseUrl || !supabaseServiceKey) {
    return res.status(500).json({ error: 'Supabase não configurado no servidor.' })
  }

  // Usar service role key para validar token e inserir dados
  const supabase = createClient(supabaseUrl, supabaseServiceKey)

  const { data: { user }, error: authError } = await supabase.auth.getUser(token)
  if (authError || !user) {
    return res.status(401).json({ error: 'Token inválido ou expirado.' })
  }

  // Validar payload
  const records = req.body?.records
  if (!Array.isArray(records) || records.length === 0) {
    return res.status(400).json({ error: 'Nenhum registro fornecido.' })
  }

  // Buscar IDs originais já existentes para deduplicação
  const originalIds = records
    .map((r: { original_id?: string; id?: string }) => r.original_id || r.id)
    .filter(Boolean)

  let existingIds = new Set<string>()
  if (originalIds.length > 0) {
    const { data: existing } = await supabase
      .from('training_records')
      .select('original_id')
      .eq('user_id', user.id)
      .in('original_id', originalIds)

    existingIds = new Set((existing || []).map((r: { original_id: string }) => r.original_id))
  }

  // Inserir registros novos (deduplicados)
  const newRecords = records
    .filter((r: { original_id?: string; id?: string }) => {
      const oid = r.original_id || r.id
      return oid && !existingIds.has(oid)
    })
    .map((r: Record<string, unknown>) => ({
      user_id: user.id,
      original_id: (r.original_id as string) || (r.id as string),
      theme_title: r.themeTitle as string,
      text: r.text as string,
      date: r.date as string,
      time_seconds: (r.timeSeconds as number) || 0,
      word_count: (r.wordCount as number) || 0,
      estimated_lines: (r.estimatedLines as number) || 0,
      scores: r.scores,
      total_score: r.totalScore as number,
      critical_situations: (r.criticalSituations as string[]) || [],
      checklist_c5: r.checklistC5,
      correction_mode: r.correctionMode as string | null,
      ai_evaluation: r.aiEvaluation || null,
    }))

  let merged = 0
  if (newRecords.length > 0) {
    const { error: insertError } = await supabase
      .from('training_records')
      .insert(newRecords)

    if (insertError) {
      console.error('Erro ao inserir registros:', insertError)
      return res.status(500).json({ error: 'Erro ao salvar dados na nuvem.' })
    }
    merged = newRecords.length
  }

  return res.status(200).json({
    merged,
    skipped: records.length - merged,
  })
}