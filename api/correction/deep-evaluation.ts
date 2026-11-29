import type { VercelRequest, VercelResponse } from '@vercel/node';

/**
 * Rate limiting in-memory (por IP).
 * Em produção com múltiplas instâncias, migrar para Redis ou similar.
 */
const rateLimitMap = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_WINDOW_MS = 10 * 60 * 1000; // 10 minutos
const RATE_LIMIT_MAX = 3; // 3 avaliações por janela

const MAX_TEXT_LENGTH = 3000;
const OPENAI_TIMEOUT_MS = 60_000;

function getClientIp(req: VercelRequest): string {
  return (
    req.headers['x-forwarded-for']?.toString().split(',')[0]?.trim() ||
    req.headers['x-real-ip']?.toString() ||
    'unknown'
  );
}

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateLimitMap.get(ip);

  if (!entry || now > entry.resetAt) {
    rateLimitMap.set(ip, { count: 1, resetAt: now + RATE_LIMIT_WINDOW_MS });
    return true;
  }

  if (entry.count >= RATE_LIMIT_MAX) {
    return false;
  }

  entry.count++;
  return true;
}

interface ThemeContext {
  titulo: string;
  contextualizacao?: string;
  problematica?: string;
}

function buildSystemPrompt(): string {
  return `Você é um avaliador especializado em redações do ENEM (Exame Nacional do Ensino Médio).

## SEU PAPEL
Avaliar redações completas seguindo rigorosamente a Matriz de Referência do ENEM, atribuindo notas em 5 competências na escala discreta: 0, 40, 80, 120, 160 ou 200 pontos por competência.

## COMPETÊNCIAS AVALIADAS

### C1 — Norma Culta da Língua Portuguesa
- Domínio da modalidade escrita formal
- Desvios gramaticais, ortográficos, pontuação, concordância, regência
- Nota 200: até 2 desvios leves; Nota 160: poucos desvios; Nota 120: alguns desvios que não comprometem; Nota 80: muitos desvios; Nota 40: graves e frequentes; Nota 0: desconhecimento total

### C2 — Tema e Estrutura Dissertativo-Argumentativa
- Compreensão do tema e repertório sociocultural produtivo
- Articulação entre repertório e tema (não basta citar, precisa conectar)
- Estrutura: introdução com tese, desenvolvimento com argumentos, conclusão com proposta
- Nota 200: domínio completo + repertório articulado; Nota 160: bom domínio + repertório pertinente; Nota 120: compreensão adequada; Nota 80: tangencia o tema ou repertório improdutivo; Nota 40: fuga parcial; Nota 0: fuga total ao tema

### C3 — Argumentação
- Seleção, organização e interpretação de fatos e opiniões
- Defesa consistente de ponto de vista
- Autoria: voz própria vs. reprodução de senso comum
- Nota 200: argumentação consistente e autoral; Nota 160: boa argumentação; Nota 120: argumentação previsível; Nota 80: argumentação frágil; Nota 40: cópia ou plágio parcial; Nota 0: plágio integral

### C4 — Coesão Textual
- Mecanismos linguísticos de coesão (conectivos, pronomes, sinônimos, elipse)
- Progressão textual sem repetições viciosas
- Relações lógicas entre parágrafos e dentro deles
- Nota 200: coesão excelente e variada; Nota 160: boa coesão; Nota 120: coesão adequada com falhas pontuais; Nota 80: coesão precária; Nota 40: texto fragmentado; Nota 0: ausência de coesão

### C5 — Proposta de Intervenção
- Cinco elementos obrigatórios: agente, ação, meio/modo, efeito, detalhamento
- Cada elemento ausente = perda proporcional de pontos
- Proposta genérica (sem especificidade) limita nota máxima a 120 mesmo com todos os elementos
- Respeito aos direitos humanos é requisito (propostas violentas/discriminatórias zeram C5)

## TRÊS EXIGÊNCIAS INDISPENSÁVEIS (NÃO NEGOCIÁVEIS)

### 1. EVIDÊNCIAS TEXTUAIS OBRIGATÓRIAS
- Cada competência DEVE conter pelo menos 1 evidência textual
- Evidências são trechos LITERAIS copiados do texto do candidato, entre aspas
- NUNCA invente ou parafraseie trechos — copie exatamente como o candidato escreveu
- Se não encontrar evidência relevante para uma competência, cite o trecho mais próximo que justifique a nota

### 2. JUSTIFICATIVA POR COMPETÊNCIA
- A justificativa DEVE explicar POR QUE aquela nota específica foi atribuída
- Relacione explicitamente os critérios da matriz ENEM com os elementos encontrados no texto
- A justificativa deve ter pelo menos 2 frases substantivas (mínimo 40 caracteres)

### 3. RECOMENDAÇÃO PRÁTICA DE MELHORIA
- Cada competência DEVE ter pelo menos 1 recomendação concreta e acionável
- Recomendações devem dizer COMO melhorar, não apenas O QUE está errado
- Seja específico: em vez de "melhore a coesão", diga "substitua a repetição de 'portanto' por conectivos alternativos"

## REGRAS CRÍTICAS
1. Notas são SEMPRE múltiplos de 40: [0, 40, 80, 120, 160, 200]
2. Nunca atribua valores intermediários como 100, 140, 180
3. Se o texto tiver menos de 7 linhas, considere nota zero em todas as competências
4. Plágio integral = nota zero em tudo
5. Fuga total ao tema = nota zero em C2
6. Proposta que viola direitos humanos = nota zero em C5

## FORMATO DE SAÍDA
Responda EXCLUSIVAMENTE no formato JSON estruturado definido pelo schema. Não inclua texto fora do JSON.

## AVISO IMPORTANTE
Esta avaliação é uma estimativa educacional baseada em inteligência artificial. NÃO substitui a correção oficial do INEP/ENEM.`;
}

function buildUserPrompt(text: string, theme: ThemeContext): string {
  const parts: string[] = [];

  parts.push(`## TEMA DA REDAÇÃO`);
  parts.push(`**Título:** ${theme.titulo}`);

  if (theme.contextualizacao) {
    parts.push(`**Contextualização:** ${theme.contextualizacao}`);
  }

  if (theme.problematica) {
    parts.push(`**Problemática:** ${theme.problematica}`);
  }

  parts.push(`\n## TEXTO DO CANDIDATO`);
  parts.push(`---`);
  parts.push(text);
  parts.push(`---`);

  parts.push(`\n## INSTRUÇÕES`);
  parts.push(`Analise o texto acima considerando o tema proposto. Avalie cada uma das 5 competências do ENEM.`);
  parts.push(`Responda APENAS com o JSON estruturado conforme o schema fornecido.`);

  return parts.join('\n');
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // Apenas POST
  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Método não permitido. Use POST.' });
  }

  // Rate limiting
  const clientIp = getClientIp(req);
  if (!checkRateLimit(clientIp)) {
    return res.status(429).json({
      success: false,
      error: 'Limite de avaliações excedido. Aguarde alguns minutos e tente novamente.',
    });
  }

  // Validação da API key
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    console.error('OPENAI_API_KEY não configurada no servidor');
    return res.status(500).json({
      success: false,
      error: 'Serviço de avaliação IA não configurado. Contate o administrador.',
    });
  }

  // Validação do input
  const { text, themeTitle, themeContext, themeProblematica } = req.body || {};

  if (!text || typeof text !== 'string' || text.trim().length < 50) {
    return res.status(400).json({
      success: false,
      error: 'Texto muito curto. Mínimo de 50 caracteres para avaliação.',
    });
  }

  if (text.length > MAX_TEXT_LENGTH) {
    return res.status(400).json({
      success: false,
      error: `Texto muito longo. Máximo de ${MAX_TEXT_LENGTH} caracteres.`,
    });
  }

  if (!themeTitle || typeof themeTitle !== 'string') {
    return res.status(400).json({
      success: false,
      error: 'Título do tema é obrigatório.',
    });
  }

  // Construir prompts
  const systemPrompt = buildSystemPrompt();
  const userPrompt = buildUserPrompt(text, {
    titulo: themeTitle,
    contextualizacao: themeContext,
    problematica: themeProblematica,
  });

  const model = process.env.OPENAI_MODEL || 'gpt-4o-mini';

  try {
    // Chamada à OpenAI Responses API com Structured Outputs
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), OPENAI_TIMEOUT_MS);

    const openAiResponse = await fetch('https://api.openai.com/v1/responses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model,
        instructions: systemPrompt,
        input: userPrompt,
        response_format: {
          type: 'json_schema',
          json_schema: {
            name: 'enem_correction',
            strict: true,
            schema: {
              type: 'object',
              properties: {
                timestamp: { type: 'string', format: 'date-time' },
                modelo: { type: 'string' },
                notaTotal: { type: 'integer' },
                analiseGeral: { type: 'string' },
                competencias: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      competencia: { type: 'integer' },
                      nome: { type: 'string' },
                      nota: { type: 'integer', enum: [0, 40, 80, 120, 160, 200] },
                      nivel: { type: 'string', enum: ['insuficiente', 'regular', 'bom', 'muito_bom', 'excelente'] },
                      justificativa: { type: 'string', minLength: 40 },
                      pontosFortes: { type: 'array', items: { type: 'string' } },
                      pontosFracos: { type: 'array', items: { type: 'string' } },
                      evidencias: { type: 'array', items: { type: 'string', minLength: 3 }, minItems: 1 },
                      recomendacoes: { type: 'array', items: { type: 'string', minLength: 5 }, minItems: 1 },
                    },
                    required: ['competencia', 'nome', 'nota', 'nivel', 'justificativa', 'pontosFortes', 'pontosFracos', 'evidencias', 'recomendacoes'],
                    additionalProperties: false,
                  },
                  minItems: 5,
                  maxItems: 5,
                },
                propostaIntervencao: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      elemento: { type: 'string', enum: ['agente', 'acao', 'meio_modo', 'efeito', 'detalhamento'] },
                      presente: { type: 'boolean' },
                      descricao: { type: 'string' },
                      qualidade: { type: 'string', enum: ['ausente', 'generico', 'adequado', 'detalhado'] },
                    },
                    required: ['elemento', 'presente', 'descricao', 'qualidade'],
                    additionalProperties: false,
                  },
                  minItems: 5,
                  maxItems: 5,
                },
                pontosFortesGerais: { type: 'array', items: { type: 'string' } },
                pontosMelhoria: { type: 'array', items: { type: 'string' } },
                alertasNotaZero: { type: 'array', items: { type: 'string' } },
                confianca: { type: 'string', enum: ['baixa', 'media', 'alta'] },
                avisoLimitacoes: { type: 'string' },
              },
              required: [
                'timestamp', 'modelo', 'notaTotal', 'analiseGeral', 'competencias',
                'propostaIntervencao', 'pontosFortesGerais', 'pontosMelhoria',
                'alertasNotaZero', 'confianca', 'avisoLimitacoes',
              ],
              additionalProperties: false,
            },
          },
        },
      }),
      signal: controller.signal,
    });

    clearTimeout(timeoutId);

    if (!openAiResponse.ok) {
      const errorBody = await openAiResponse.text();
      console.error(`OpenAI API error (${openAiResponse.status}):`, errorBody);
      return res.status(502).json({
        success: false,
        error: 'Erro ao processar a avaliação. Tente novamente em instantes.',
      });
    }

    const responseData = await openAiResponse.json();

    // Extrair conteúdo da resposta (Responses API format)
    let parsedContent: unknown;
    try {
      const outputText = responseData.output?.[0]?.content?.[0]?.text;
      if (!outputText) {
        throw new Error('Resposta da OpenAI sem conteúdo textual');
      }
      parsedContent = JSON.parse(outputText);
    } catch (parseError) {
      console.error('Erro ao parsear resposta da OpenAI:', parseError);
      return res.status(502).json({
        success: false,
        error: 'Resposta da IA em formato inválido. Tente novamente.',
      });
    }

    // Validar estrutura básica e recalcular nota total
    const result = validateAndRecalculate(parsedContent, model);

    return res.status(200).json({ success: true, data: result });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') {
      console.error('Timeout na chamada à OpenAI');
      return res.status(504).json({
        success: false,
        error: 'Tempo de avaliação excedido. Tente novamente.',
      });
    }

    console.error('Erro inesperado na avaliação:', error);
    return res.status(500).json({
      success: false,
      error: 'Erro interno ao processar a avaliação.',
    });
  }
}

/**
 * Valida estrutura básica e recalcula nota total.
 * Versão simplificada sem Zod para evitar problemas de importação.
 */
function validateAndRecalculate(data: unknown, model: string): Record<string, unknown> {
  const obj = data as Record<string, unknown>;

  if (!obj || typeof obj !== 'object') {
    throw new Error('Resposta inválida da IA');
  }

  const competencias = obj.competencias as Array<{ nota: number }> | undefined;
  if (!Array.isArray(competencias) || competencias.length !== 5) {
    throw new Error('Competências inválidas na resposta da IA');
  }

  // Recalcula nota total
  const calculatedTotal = competencias.reduce((sum, c) => sum + (c.nota || 0), 0);

  return {
    ...obj,
    notaTotal: calculatedTotal,
    timestamp: obj.timestamp || new Date().toISOString(),
    modelo: obj.modelo || model,
  };
}