import { useAuth } from '../../hooks/useAuth'
import { isSupabaseConfigured } from '../../services/supabase'

interface LoginModalProps {
  onClose: () => void
}

export function LoginModal({ onClose }: LoginModalProps) {
  const { signInWithGoogle, signInWithGithub } = useAuth()
  const configured = isSupabaseConfigured()

  if (!configured) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
        <div className="bg-[#2A2333] border border-[#7F5D99]/30 rounded-2xl max-w-sm w-full p-6 shadow-2xl" onClick={(e) => e.stopPropagation()}>
          <h3 className="text-lg font-bold text-[#F5F0E6] mb-3">⚙️ Configuração Necessária</h3>
          <p className="text-sm text-[#F5F0E6]/70 leading-relaxed mb-4">
            O login na nuvem ainda não está configurado. Adicione as variáveis{' '}
            <code className="text-[#d47a9e]">VITE_SUPABASE_URL</code> e{' '}
            <code className="text-[#d47a9e]">VITE_SUPABASE_ANON_KEY</code> no arquivo <code className="text-[#d47a9e]">.env.local</code>.
          </p>
          <button
            onClick={onClose}
            className="w-full py-2.5 rounded-lg bg-[#7F5D99] text-white text-sm font-semibold hover:bg-[#6B4D85] transition-colors"
          >
            Entendi
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4" onClick={onClose}>
      <div className="bg-[#2A2333] border border-[#7F5D99]/30 rounded-2xl max-w-sm w-full p-6 shadow-2xl animate-fade-in" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-[#F5F0E6]">Entrar no Sapiência</h3>
          <button onClick={onClose} className="text-[#F5F0E6]/40 hover:text-[#F5F0E6] transition-colors text-xl leading-none">×</button>
        </div>

        <p className="text-sm text-[#F5F0E6]/70 leading-relaxed mb-5">
          Salve suas redações e acompanhe seu progresso em qualquer dispositivo. Suas redações salvas localmente serão preservadas ao entrar.
        </p>

        <div className="space-y-3">
          <button
            onClick={() => signInWithGoogle()}
            className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-lg border border-white/10 bg-white/5 text-[#F5F0E6] text-sm font-medium hover:bg-white/10 transition-colors"
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24">
              <path fill="#4285F4" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" />
              <path fill="#34A853" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
              <path fill="#FBBC05" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" />
              <path fill="#EA4335" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
            </svg>
            Continuar com Google
          </button>

          <button
            onClick={() => signInWithGithub()}
            className="w-full flex items-center justify-center gap-3 py-2.5 px-4 rounded-lg border border-white/10 bg-white/5 text-[#F5F0E6] text-sm font-medium hover:bg-white/10 transition-colors"
          >
            <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 24 24">
              <path d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.29 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405 1.02 0 2.04.135 3 .405 2.28-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0024 12c0-6.63-5.37-12-12-12z" />
            </svg>
            Continuar com GitHub
          </button>
        </div>

        <p className="text-xs text-[#F5F0E6]/40 text-center mt-5 leading-relaxed">
          🔒 Seus dados são protegidos e armazenados com segurança na nuvem.
        </p>
      </div>
    </div>
  )
}