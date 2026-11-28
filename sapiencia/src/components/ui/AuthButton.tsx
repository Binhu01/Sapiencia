import { useState } from 'react'
import { useAuth } from '../../hooks/useAuth'
import { LoginModal } from './LoginModal'

export function AuthButton() {
  const { user, status, signOut } = useAuth()
  const [showLogin, setShowLogin] = useState(false)
  const [showMenu, setShowMenu] = useState(false)

  if (status === 'loading') {
    return (
      <div className="w-8 h-8 rounded-full bg-[#7F5D99]/30 animate-pulse" />
    )
  }

  if (!user) {
    return (
      <>
        <button
          onClick={() => setShowLogin(true)}
          className="px-4 py-2 rounded-lg bg-[#7F5D99] text-white text-sm font-semibold hover:bg-[#6B4D85] transition-colors"
        >
          Entrar
        </button>
        {showLogin && <LoginModal onClose={() => setShowLogin(false)} />}
      </>
    )
  }

  const avatarUrl = user.user_metadata?.avatar_url
  const displayName = user.user_metadata?.full_name || user.email?.split('@')[0] || 'Usuário'

  return (
    <div className="relative">
      <button
        onClick={() => setShowMenu(!showMenu)}
        className="flex items-center gap-2 px-3 py-1.5 rounded-lg hover:bg-white/10 transition-colors"
      >
        {avatarUrl ? (
          <img src={avatarUrl} alt="" className="w-8 h-8 rounded-full border border-[#7F5D99]/50" />
        ) : (
          <div className="w-8 h-8 rounded-full bg-[#7F5D99] flex items-center justify-center text-white text-xs font-bold">
            {displayName.charAt(0).toUpperCase()}
          </div>
        )}
        <span className="text-sm text-[#F5F0E6] hidden sm:block">
          {displayName}
        </span>
      </button>

      {showMenu && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setShowMenu(false)} />
          <div className="absolute right-0 top-full mt-2 w-48 bg-[#2A2333] border border-[#7F5D99]/30 rounded-xl shadow-xl z-50 overflow-hidden">
            <div className="px-4 py-3 border-b border-white/10">
              <p className="text-xs text-[#F5F0E6]/60">Conectado como</p>
              <p className="text-sm text-[#F5F0E6] font-medium truncate">{user.email}</p>
            </div>
            <div className="px-4 py-2.5 border-b border-white/10 flex items-center gap-2">
              <span className="relative flex h-2 w-2">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-green-400 opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-green-500"></span>
              </span>
              <p className="text-xs text-[#F5F0E6]/70">Redações salvas na nuvem</p>
            </div>
            <a
              href="#historico"
              onClick={() => setShowMenu(false)}
              className="block w-full px-4 py-2.5 text-left text-sm text-[#F5F0E6]/80 hover:bg-white/5 hover:text-[#F5F0E6] transition-colors border-b border-white/10"
            >
              📝 Ver histórico de redações
            </a>
            <button
              onClick={() => {
                setShowMenu(false)
                signOut()
              }}
              className="w-full px-4 py-3 text-left text-sm text-red-400 hover:bg-red-500/10 transition-colors"
            >
              Sair
            </button>
          </div>
        </>
      )}
    </div>
  )
}