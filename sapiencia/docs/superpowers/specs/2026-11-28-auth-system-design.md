# Sistema de Autenticação — Sapiência

**Data:** 2026-11-28
**Status:** Draft para aprovação
**Autor:** Claude (com input do usuário)

## Intent e Motivação

Atualmente, todo o histórico de redações (`TrainingRecord`) e favoritos vivem exclusivamente no `localStorage` do navegador. Isso significa que:

- O usuário perde tudo se trocar de dispositivo ou limpar o cache
- Não há como acompanhar progresso ao longo do tempo entre sessões
- A avaliação IA usa rate-limiting por IP (injusto para usuários compartilhando rede)
- Não há identidade do usuário — qualquer pessoa no mesmo navegador é "o mesmo usuário"

O objetivo é adicionar **identidade persistente por usuário** sem quebrar a experiência atual de visitantes casuais.

## Goals, Non-Goals e Anti-Goals

### Goals
- Cada usuário autenticado tem seu histórico salvo na nuvem (Supabase PostgreSQL)
- Login social com Google e GitHub via Supabase Auth OAuth
- Modo guest funcional: visitante usa normalmente com localStorage
- Migração transparente: quando guest faz login, dados locais são mesclados com dados da nuvem
- Rate-limiting da avaliação IA passa a ser por usuário autenticado (não mais por IP)
- Avatar e nome do provedor social exibidos no header
- Zero fricção no cadastro (sem formulário de registro, sem senha)

### Non-Goals
- Login com e-mail/senha tradicional (apenas social nesta fase)
- Perfis públicos ou sociais (cada usuário vê apenas seus próprios dados)
- Admin dashboard ou gestão de usuários
- Multi-dispositivo sync em tempo real (sync acontece no login/refresh)
- Recuperação de conta (OAuth já resolve isso via provedor)

### Anti-Goals
- **Bloquear acesso sem login** — o Sapiência deve continuar acessível a visitantes
- **Perder dados do guest ao fazer login** — merge é obrigatório
- **Expor dados de outros usuários** — RLS no banco é inegociável
- **Adicionar latência perceptível** — auth check deve ser <200ms no carregamento

## Abordagens Consideradas

### Opção A: Supabase Auth nativo + RLS ✅ ESCOLHIDA
- OAuth pronto para Google/GitHub via `signInWithOAuth()`
- PostgreSQL com Row Level Security garante isolamento no banco
- SDK JavaScript funciona direto no navegador
- Plano gratuito: 50k MAU, 500MB banco, 1GB storage
- Já estava planejado desde o início do projeto

### Opção B: Clerk via Vercel Marketplace
- Auth social pronto, mas custa $25/mês após 10k MAU
- Exige integração adicional com banco separado
- Overkill para um app educacional brasileiro

### Opção C: Servidor próprio de auth no Vercel
- Reinventar JWT, OAuth flow, session management
- Alto risco de segurança, alto custo de manutenção
- Nenhum benefício sobre Supabase Auth

**Decisão:** Opção A. Supabase já está criado pelo usuário, oferece tudo num lugar só, e o plano gratuito cobre o uso esperado.

## Arquitetura

### Fluxo de Autenticação

```
Visitante abre sapiencia-xi.vercel.app
        │
        ▼
┌─────────────────────┐
│  useAuth() hook     │ ← Checa sessão Supabase (localStorage token)
│  status: loading    │
└─────────┬───────────┘
          │
    ┌─────▼──────┐
    │ Logado?    │
    └─────┬──────┘
     YES  │  NO
    ┌─────▼──┐  ┌──────────▼──────────┐
    │ User   │  │ Guest Mode           │
    │ Mode   │  │ • localStorage       │
    │ • DB   │  │ • Funcionalidade     │
    │ • Sync │  │   completa           │
    └────────┘  │ • Botão "Entrar"    │
                │   visível no header  │
                └──────────────────────┘
```

### Fluxo de Merge (Guest → Logged In)

Quando um guest clica "Entrar com Google/GitHub":

1. Supabase OAuth redirect → provedor → callback
2. `onAuthStateChange` detecta `SIGNED_IN`
3. Hook lê dados do localStorage (histórico guest)
4. Chama função serverless `POST /api/auth/merge-guest-data`
5. Serverless valida JWT, insere registros guest no banco (com `user_id`)
6. Deduplicação por `id` original do TrainingRecord
7. Limpa localStorage após merge bem-sucedido
8. UI atualiza para modo logado

### Tabelas Supabase

#### `training_records`
```sql
CREATE TABLE training_records (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  original_id TEXT,  -- ID original do localStorage (para dedup no merge)
  theme_title TEXT NOT NULL,
  text TEXT NOT NULL,
  date TIMESTAMPTZ NOT NULL,
  time_seconds INT NOT NULL DEFAULT 0,
  word_count INT NOT NULL DEFAULT 0,
  estimated_lines INT NOT NULL DEFAULT 0,
  scores JSONB NOT NULL,  -- {c1, c2, c3, c4, c5}
  total_score INT NOT NULL,
  critical_situations TEXT[] DEFAULT '{}',
  checklist_c5 JSONB NOT NULL,  -- {agent, action, means, purpose, detail}
  correction_mode TEXT CHECK (correction_mode IN ('realtime', 'final')),
  ai_evaluation JSONB,  -- DeepCorrectionResult completo
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- Índices
CREATE INDEX idx_training_records_user_id ON training_records(user_id);
CREATE INDEX idx_training_records_date ON training_records(user_id, date DESC);
```

#### `favorites`
```sql
CREATE TABLE favorites (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  repertory_id TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(user_id, repertory_id)
);

CREATE INDEX idx_favorites_user_id ON favorites(user_id);
```

### Políticas RLS

```sql
-- Habilitar RLS
ALTER TABLE training_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE favorites ENABLE ROW LEVEL SECURITY;

-- training_records: usuário só vê/edita os próprios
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

-- favorites: mesma lógica
CREATE POLICY "Users can view own favorites"
  ON favorites FOR SELECT
  USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own favorites"
  ON favorites FOR INSERT
  WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own favorites"
  ON favorites FOR DELETE
  USING (auth.uid() = user_id);
```

### Serverless Functions

#### `api/auth/merge-guest-data.ts`
- Recebe array de `TrainingRecord[]` do localStorage
- Valida JWT do Supabase (header `Authorization: Bearer <token>`)
- Insere registros com `user_id` do token
- Deduplica por `original_id` (não duplica se já existe)
- Retorna `{ merged: number, skipped: number }`

#### `api/correction/deep-evaluation.ts` (modificação)
- Se JWT presente: rate-limit por `user_id` (10 req/10min)
- Se sem JWT: mantém rate-limit por IP (3 req/10min)
- JWT validado via `supabase.auth.getUser(token)`

### Componentes UI

#### `src/components/ui/AuthButton.tsx`
- Deslogado: botão "Entrar" com dropdown (Google / GitHub)
- Logado: avatar circular + nome + dropdown (Minha conta / Sair)
- Design system: roxo #7F5D99, beige #F5F0E6, cantos arredondados
- Posição: canto superior direito do header, ao lado do logo

#### `src/components/ui/LoginModal.tsx`
- Modal elegante com opções de login social
- Aviso de privacidade: "Seus dados são salvos na nuvem"
- Explicação do merge: "Suas redações salvas serão preservadas"
- Botões com ícones oficiais do Google e GitHub

### Hooks

#### `src/hooks/useAuth.ts`
```typescript
interface AuthState {
  user: User | null
  session: Session | null
  status: 'loading' | 'authenticated' | 'unauthenticated'
  signInWithGoogle: () => Promise<void>
  signInWithGithub: () => Promise<void>
  signOut: () => Promise<void>
}
```
- Escuta `onAuthStateChange` do Supabase
- Gerencia estado de loading durante verificação de sessão
- Dispara merge automático quando guest faz login

### Modificações em Arquivos Existentes

#### `src/services/storage.ts`
- Adiciona camada de abstração: se logado → Supabase, se guest → localStorage
- Interface permanece a mesma (`getHistory()`, `saveTraining()`, etc.)
- Transição transparente para componentes consumidores

#### `src/App.tsx`
- Wraps app com `AuthProvider`
- Adiciona `AuthButton` no header

#### `src/pages/Treino.tsx`
- Sem mudanças diretas (storage.ts abstrai a diferença)

#### `.env.example`
```
# Supabase
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...

# OpenAI (server-only)
OPENAI_API_KEY=sk-your-key-here
OPENAI_MODEL=gpt-4o-mini
```

## Ordem de Implementação

1. Instalar `@supabase/supabase-js`
2. Criar `src/services/supabase.ts` (client config)
3. Criar SQL das tabelas + RLS (executar no Supabase Dashboard)
4. Criar `src/hooks/useAuth.ts`
5. Criar `src/components/ui/AuthButton.tsx` + `LoginModal.tsx`
6. Integrar `AuthProvider` no `App.tsx`
7. Refatorar `storage.ts` com camada dual (guest/db)
8. Criar `api/auth/merge-guest-data.ts`
9. Atualizar `deep-evaluation.ts` com auth-aware rate limiting
10. Atualizar `.env.example`
11. Build verification + testes manuais

## O Que Fica para o Builder

- Estilo exato do avatar/dropdown (seguir design system existente)
- Copy text do modal de login (tom educacional/amigável)
- Tratamento de edge cases no merge (conflitos de data, registros corrompidos)
- Loading states durante merge
- Mensagem de sucesso pós-merge ("X redações salvas na nuvem!")

## Pendências do Usuário

Nenhuma — todas as decisões foram tomadas na conversa:
- ✅ Login social (Google + GitHub)
- ✅ Supabase como plataforma
- ✅ Modo guest + login opcional
- ✅ Projeto Supabase já criado