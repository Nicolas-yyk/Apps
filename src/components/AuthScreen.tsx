import React, { useState } from 'react';
import {
  createUserWithEmailAndPassword,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import { Eye, EyeOff, Lock, Mail, RefreshCw, User as UserIcon } from 'lucide-react';
import { auth, googleProvider } from '../firebase';
import { PWAInstallBanner, PWAInstallButton } from './PWAInstallButton';

interface AuthScreenProps {
  unverifiedUser: User | null;
  onVerifiedRefresh: () => Promise<void>;
}

function mapAuthError(code: string): string {
  switch (code) {
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'E-mail ou senha incorretos.';
    case 'auth/email-already-in-use':
      return 'Este e-mail já está cadastrado. Tente entrar ou recuperar a senha.';
    case 'auth/weak-password':
      return 'A senha precisa ter pelo menos 6 caracteres.';
    case 'auth/invalid-email':
      return 'Informe um endereço de e-mail válido.';
    case 'auth/popup-closed-by-user':
      return 'A janela de login do Google foi fechada antes de concluir.';
    case 'auth/popup-blocked':
      return 'O navegador bloqueou a janela do Google. Permita pop-ups para continuar.';
    case 'auth/operation-not-allowed':
      return 'O provedor E-mail/Senha ainda não foi ativado no Console do Firebase (Authentication > Sign-in method > E-mail/senha). Você já pode entrar com o botão do Google abaixo.';
    case 'auth/too-many-requests':
      return 'Muitas tentativas seguidas. Aguarde alguns instantes antes de tentar novamente.';
    default:
      return 'Não foi possível concluir o acesso. Tente novamente.';
  }
}

export const AuthScreen: React.FC<AuthScreenProps> = ({
  unverifiedUser,
  onVerifiedRefresh,
}) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (unverifiedUser) {
    const handleResend = async () => {
      setLoading(true);
      setError(null);
      setInfo(null);
      try {
        await sendEmailVerification(unverifiedUser);
        setInfo('E-mail de confirmação reenviado. Verifique sua caixa de entrada e spam.');
      } catch (err) {
        const code = (err as { code?: string })?.code || '';
        setError(mapAuthError(code));
      } finally {
        setLoading(false);
      }
    };

    const handleCheckVerified = async () => {
      setLoading(true);
      setError(null);
      try {
        await onVerifiedRefresh();
      } catch {
        setError('Não foi possível verificar o status da conta agora.');
      } finally {
        setLoading(false);
      }
    };

    return (
      <div className="min-h-dvh bg-[#F4F7FB] dark:bg-[#0B1220] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#172438] border border-[#DCE4F0] dark:border-[#24354F] p-6 sm:p-8 space-y-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2.5 mb-2">
              <img
                src="/assets/aistudio/nk_icone_fundo_preto_redondo_ac7afd34.png"
                alt="Logo NK"
                className="w-9 h-9 rounded-full object-cover ring-1 ring-amber-400/40 shrink-0"
              />
              <span className="text-base font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
                Agenda Técnica
              </span>
            </div>
            <h1 className="text-xl font-bold text-[#0F172A] dark:text-[#F1F5F9]">
              Confirme seu e-mail
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Enviamos um link de confirmação para{' '}
              <strong className="text-[#0F172A] dark:text-[#F1F5F9]">
                {unverifiedUser.email}
              </strong>
              . Após confirmar, toque no botão abaixo para iniciar seus 7 dias grátis.
            </p>
          </div>

          {error && (
            <p className="text-xs font-medium text-[#DC2626] dark:text-rose-400">{error}</p>
          )}
          {info && (
            <p className="text-xs font-medium text-[#16A34A] dark:text-emerald-400">{info}</p>
          )}

          <div className="space-y-2.5">
            <button
              type="button"
              onClick={handleCheckVerified}
              disabled={loading}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 hover:bg-[#1D4ED8] transition-colors disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              <span>Já confirmei meu e-mail</span>
            </button>

            <button
              type="button"
              onClick={handleResend}
              disabled={loading}
              className="w-full min-h-[44px] px-4 py-2.5 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] text-slate-700 dark:text-slate-200 text-sm font-medium hover:bg-[#EEF3FA] dark:hover:bg-[#1E2F49] transition-colors disabled:opacity-50 cursor-pointer"
            >
              Reenviar e-mail de confirmação
            </button>

            <button
              type="button"
              onClick={() => signOut(auth)}
              className="w-full min-h-[40px] text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-[#F1F5F9] cursor-pointer"
            >
              Sair e entrar com outra conta
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleGoogleLogin = async () => {
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      setError(mapAuthError(code));
    } finally {
      setLoading(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || !password) {
      setError('Preencha e-mail e senha para continuar.');
      return;
    }

    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      if (mode === 'login') {
        await signInWithEmailAndPassword(auth, cleanEmail, password);
      } else {
        const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
        if (displayName.trim()) {
          await updateProfile(cred.user, { displayName: displayName.trim() });
        }
        await sendEmailVerification(cred.user);
      }
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      setError(mapAuthError(code));
    } finally {
      setLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    const cleanEmail = email.trim();
    if (!cleanEmail) {
      setError('Digite seu e-mail acima para receber o link de redefinição de senha.');
      return;
    }
    setLoading(true);
    setError(null);
    setInfo(null);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setInfo('Enviamos um e-mail para redefinir sua senha.');
    } catch (err) {
      const code = (err as { code?: string })?.code || '';
      setError(mapAuthError(code));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#F4F7FB] dark:bg-[#0B1220] flex flex-col items-center justify-center p-4 gap-3.5">
      <div className="w-full max-w-md">
        <PWAInstallBanner variant="card" />
      </div>

      <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#172438] border border-[#DCE4F0] dark:border-[#24354F] p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <img
                src="/assets/aistudio/nk_icone_fundo_preto_redondo_ac7afd34.png"
                alt="Logo NK"
                className="w-10 h-10 rounded-full object-cover ring-1 ring-amber-400/40 shrink-0"
              />
              <span className="text-lg font-bold tracking-tight text-[#0F172A] dark:text-[#F1F5F9] truncate">
                Agenda Técnica
              </span>
            </div>
            <PWAInstallButton compact />
          </div>
          <h1 className="text-xl font-bold text-[#0F172A] dark:text-[#F1F5F9]">
            {mode === 'login' ? 'Acesse sua conta' : 'Crie sua conta grátis'}
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            7 dias de teste gratuito em todas as funções. Depois, apenas R$ 9,80/mês por cartão ou Pix.
          </p>
        </div>

        <button
          type="button"
          onClick={handleGoogleLogin}
          disabled={loading}
          className="w-full min-h-[46px] px-4 py-2.5 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] bg-[#F4F7FB] dark:bg-[#0B1220] text-[#0F172A] dark:text-[#F1F5F9] text-sm font-semibold inline-flex items-center justify-center gap-3 hover:bg-[#EEF3FA] dark:hover:bg-[#1E2F49] transition-colors disabled:opacity-50 cursor-pointer"
        >
          <svg className="w-5 h-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
            <path
              fill="#4285F4"
              d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
            />
            <path
              fill="#34A853"
              d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
            />
            <path
              fill="#FBBC05"
              d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
            />
            <path
              fill="#EA4335"
              d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
            />
          </svg>
          <span>Continuar com o Google</span>
        </button>

        <div className="flex items-center gap-3">
          <div className="h-px flex-1 bg-[#DCE4F0] dark:bg-[#24354F]" />
          <span className="text-xs text-slate-500 dark:text-slate-400">ou com conta e senha</span>
          <div className="h-px flex-1 bg-[#DCE4F0] dark:bg-[#24354F]" />
        </div>

        <form onSubmit={handleEmailSubmit} className="space-y-3.5">
          {mode === 'register' && (
            <div>
              <label
                htmlFor="auth-name"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
              >
                Seu nome ou empresa
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="auth-name"
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="Ex: Silva Segurança Eletrônica"
                  className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] bg-[#F4F7FB] dark:bg-[#0B1220] text-[#0F172A] dark:text-[#F1F5F9] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
                />
              </div>
            </div>
          )}

          <div>
            <label
              htmlFor="auth-email"
              className="block text-xs font-medium text-slate-600 dark:text-slate-300 mb-1.5"
            >
              Conta (E-mail)
            </label>
            <div className="relative">
              <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="seuemail@gmail.com"
                className="w-full min-h-[44px] pl-10 pr-3.5 py-2 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] bg-[#F4F7FB] dark:bg-[#0B1220] text-[#0F172A] dark:text-[#F1F5F9] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label
                htmlFor="auth-password"
                className="block text-xs font-medium text-slate-600 dark:text-slate-300"
              >
                Senha
              </label>
              {mode === 'login' && (
                <button
                  type="button"
                  onClick={handleForgotPassword}
                  className="text-xs font-medium text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
                >
                  Esqueci a senha
                </button>
              )}
            </div>
            <div className="relative">
              <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                id="auth-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="w-full min-h-[44px] pl-10 pr-11 py-2 rounded-xl border border-[#DCE4F0] dark:border-[#24354F] bg-[#F4F7FB] dark:bg-[#0B1220] text-[#0F172A] dark:text-[#F1F5F9] text-sm focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
              />
              <button
                type="button"
                onClick={() => setShowPassword((prev) => !prev)}
                aria-label={showPassword ? 'Ocultar senha' : 'Mostrar senha'}
                className="absolute right-1 top-1/2 -translate-y-1/2 min-h-[40px] min-w-[40px] flex items-center justify-center text-slate-500 hover:text-[#0F172A] dark:hover:text-[#F1F5F9] cursor-pointer"
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          {error && (
            <p className="text-xs font-medium text-[#DC2626] dark:text-rose-400 leading-relaxed">
              {error}
            </p>
          )}
          {info && (
            <p className="text-xs font-medium text-[#16A34A] dark:text-emerald-400 leading-relaxed">
              {info}
            </p>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full min-h-[46px] px-4 py-2.5 rounded-xl bg-[#2563EB] text-white text-sm font-semibold hover:bg-[#1D4ED8] transition-colors disabled:opacity-50 cursor-pointer"
          >
            {loading
              ? 'Autenticando...'
              : mode === 'login'
              ? 'Entrar na conta'
              : 'Criar conta e iniciar 7 dias grátis'}
          </button>
        </form>

        <p className="text-center text-xs text-slate-600 dark:text-slate-400">
          {mode === 'login' ? 'Ainda não tem conta?' : 'Já possui uma conta?'}{' '}
          <button
            type="button"
            onClick={() => {
              setMode((m) => (m === 'login' ? 'register' : 'login'));
              setError(null);
              setInfo(null);
            }}
            className="font-semibold text-[#2563EB] dark:text-[#60A5FA] hover:underline cursor-pointer"
          >
            {mode === 'login' ? 'Criar conta grátis (7 dias)' : 'Entrar agora'}
          </button>
        </p>
      </div>
    </div>
  );
};
