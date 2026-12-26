import { useState } from 'react';
import { Check, Eye, EyeOff, Loader2, X } from 'lucide-react';
import type { AuthUser } from '../types/comic';
import { loginUser, registerUser } from '../lib/api';

interface AuthViewProps {
  onAuthenticated: (user: AuthUser) => void;
}

type AuthMode = 'login' | 'register';

const PASSWORD_RULES = [
  { id: 'len', label: 'At least 8 characters', test: (p: string) => p.length >= 8 },
  { id: 'upper', label: 'One uppercase letter', test: (p: string) => /[A-Z]/.test(p) },
  { id: 'lower', label: 'One lowercase letter', test: (p: string) => /[a-z]/.test(p) },
  { id: 'num', label: 'One number', test: (p: string) => /[0-9]/.test(p) },
  { id: 'special', label: 'One special character', test: (p: string) => /[^A-Za-z0-9]/.test(p) },
];

export function AuthView({ onAuthenticated }: AuthViewProps) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const allRulesPass = PASSWORD_RULES.every((rule) => rule.test(password));

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }

    if (mode === 'register') {
      if (name.trim().length < 2) {
        setError('Please enter your full name.');
        return;
      }
      if (!allRulesPass) {
        setError('Please meet all password requirements below.');
        return;
      }
      if (password !== confirmPassword) {
        setError('Passwords do not match.');
        return;
      }
    } else if (!password) {
      setError('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const result =
        mode === 'register'
          ? await registerUser({ name: name.trim(), email: cleanEmail, password })
          : await loginUser({ email: cleanEmail, password });
      onAuthenticated(result.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7F6F2] text-[#18181B]">
      <div className="mx-auto grid min-h-screen max-w-[1280px] items-center gap-10 px-6 py-10 lg:grid-cols-12 lg:gap-16">
        {/* Left Editorial Brand & Artwork Showcase */}
        <section className="flex flex-col justify-between lg:col-span-6">
          <div>
            <div className="font-display text-2xl font-extrabold tracking-tight text-zinc-900">
              Inkframe
            </div>
            <h1
              className="mt-8 font-display text-4xl font-extrabold leading-[1.04] tracking-tight text-zinc-900 sm:text-5xl"
              style={{ textWrap: 'balance' }}
            >
              Write or speak a story. Leave with a finished comic book.
            </h1>
            <p className="mt-4 max-w-lg text-base leading-relaxed text-zinc-600">
              Sign in to access your comic creation studio, consistent character sheets, voice story assistant, customizable page layouts, and PDF exports.
            </p>
          </div>

          <div className="mt-8 hidden max-w-[340px] border-2 border-zinc-900 bg-zinc-900 paper-shadow sm:block">
            <div className="relative aspect-[4/3] w-full overflow-hidden">
              <img
                src="/src/assets/images/sample_comic_cover_1798084929265.jpg"
                alt="Featured graphic novel cover artwork"
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover object-top"
              />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/85 via-black/35 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 p-4 text-white">
                <p className="font-mono text-[10px] font-medium text-amber-200">
                  Featured Issue · Graphic Novel
                </p>
                <p className="font-display text-lg font-extrabold leading-tight">
                  The Last Lantern
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Right Authentication Form */}
        <section className="w-full max-w-[460px] justify-self-center border border-[#E4E2DC] bg-white p-7 sm:p-9 paper-shadow lg:col-span-6 lg:justify-self-end">
          <div className="mb-6 grid grid-cols-2 border border-[#D6D3CB] bg-[#F7F6F2] p-0.5">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                mode === 'login' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`py-2 text-sm font-semibold transition-colors whitespace-nowrap ${
                mode === 'register' ? 'bg-white text-zinc-900 shadow-xs' : 'text-zinc-600 hover:text-zinc-900'
              }`}
            >
              Create Account
            </button>
          </div>

          <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-900">
            {mode === 'login' ? 'Welcome back' : 'Create your studio account'}
          </h2>
          <p className="mt-1 text-sm text-zinc-600">
            {mode === 'login'
              ? 'Sign in with your email and password to open your dashboard.'
              : 'Set up your credentials to save comics and unlock the AI studio.'}
          </p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            {mode === 'register' && (
              <div>
                <label htmlFor="auth-name" className="block text-sm font-semibold text-zinc-900">
                  Full name
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Alex Rivera"
                  required
                  className="mt-1.5 h-11 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#D93829] focus:bg-white focus:outline-none"
                />
              </div>
            )}

            <div>
              <label htmlFor="auth-email" className="block text-sm font-semibold text-zinc-900">
                Email address
              </label>
              <input
                id="auth-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                required
                className="mt-1.5 h-11 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#D93829] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="auth-password" className="block text-sm font-semibold text-zinc-900">
                Password
              </label>
              <div className="relative mt-1.5">
                <input
                  id="auth-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={mode === 'register' ? 'new-password' : 'current-password'}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'Create a strong password' : 'Enter your password'}
                  required
                  className="h-11 w-full border border-[#D6D3CB] bg-[#FAFAF8] pl-3.5 pr-11 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#D93829] focus:bg-white focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute inset-y-0 right-0 flex w-11 items-center justify-center text-zinc-500 hover:text-zinc-900"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            {mode === 'register' && (
              <>
                <div>
                  <label htmlFor="auth-confirm" className="block text-sm font-semibold text-zinc-900">
                    Confirm password
                  </label>
                  <input
                    id="auth-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter your password"
                    required
                    className="mt-1.5 h-11 w-full border border-[#D6D3CB] bg-[#FAFAF8] px-3.5 text-sm text-zinc-900 placeholder:text-zinc-400 focus:border-[#D93829] focus:bg-white focus:outline-none"
                  />
                </div>

                <div className="border border-[#E4E2DC] bg-[#FAFAF8] p-3">
                  <p className="mb-2 text-xs font-semibold text-zinc-700">Password requirements</p>
                  <ul className="space-y-1">
                    {PASSWORD_RULES.map((rule) => {
                      const ok = rule.test(password);
                      return (
                        <li
                          key={rule.id}
                          className={`flex items-center gap-2 text-xs ${
                            ok ? 'text-emerald-700 font-medium' : 'text-zinc-500'
                          }`}
                        >
                          {ok ? <Check className="h-3.5 w-3.5 shrink-0" /> : <X className="h-3.5 w-3.5 shrink-0 text-zinc-400" />}
                          <span>{rule.label}</span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              </>
            )}

            {error && (
              <div role="alert" className="border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex h-11 w-full items-center justify-center gap-2 bg-[#D93829] px-5 text-sm font-semibold text-white transition-colors hover:bg-[#B92B1E] disabled:opacity-60"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {submitting
                ? mode === 'login'
                  ? 'Signing in...'
                  : 'Creating account...'
                : mode === 'login'
                  ? 'Sign In'
                  : 'Create Account'}
            </button>
          </form>

          <p className="mt-5 text-center text-xs text-zinc-500">
            {mode === 'login' ? (
              <>
                New to Inkframe?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="font-semibold text-zinc-900 underline decoration-zinc-300 underline-offset-4 hover:text-[#D93829]"
                >
                  Create an account
                </button>
              </>
            ) : (
              <>
                Already have an account?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-semibold text-zinc-900 underline decoration-zinc-300 underline-offset-4 hover:text-[#D93829]"
                >
                  Sign in instead
                </button>
              </>
            )}
          </p>
        </section>
      </div>
    </div>
  );
}
