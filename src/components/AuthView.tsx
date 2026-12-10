import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Mail,
  RefreshCw,
  Shield,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { BrandLogo } from './BrandLogo';

export function AuthView({
  initialAdminPortal = false,
  onSwitchPortal,
}: {
  initialAdminPortal?: boolean;
  onSwitchPortal?: (isAdminPortal: boolean) => void;
}) {
  const {
    firebaseUser,
    signInWithGoogle,
    signInWithEmail,
    registerWithEmail,
    resendVerificationEmail,
    reloadVerificationState,
    logout,
  } = useAuth();

  const [adminPortal, setAdminPortal] = useState(initialAdminPortal);
  useEffect(() => {
    setAdminPortal(initialAdminPortal);
  }, [initialAdminPortal]);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [username, setUsername] = useState('');
  const [country, setCountry] = useState('United States');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  const needsVerification = Boolean(firebaseUser && !firebaseUser.emailVerified);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');
    setNotice('');
    setLoading(true);
    try {
      if (mode === 'login') {
        await signInWithEmail(email, password);
      } else {
        if (!displayName.trim()) throw new Error('Display name is required.');
        const cleanHandle = username.trim().toLowerCase().replace(/[^a-z0-9_]/g, '');
        if (cleanHandle.length < 2) {
          throw new Error('Username must contain at least 2 lowercase letters, numbers, or underscores.');
        }
        await registerWithEmail({
          email,
          password,
          displayName,
          username: cleanHandle,
          country,
        });
        setNotice('Verification link sent to your email. Confirm it, then click Refresh Verification.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Authentication failed.';
      if (msg.includes('auth/operation-not-allowed')) {
        setError(
          'Email/Password sign-in is not enabled yet in Firebase Console. Enable Email/Password under Authentication → Sign-in method, or use Google Sign-In below.'
        );
      } else if (msg.includes('auth/invalid-credential')) {
        setError('Incorrect email or password.');
      } else if (msg.includes('auth/email-already-in-use')) {
        setError('An account with this email already exists.');
      } else {
        setError(msg);
      }
    } finally {
      setLoading(false);
    }
  }

  async function handleGoogle() {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    } finally {
      setLoading(false);
    }
  }

  async function handleResendVerification() {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      await resendVerificationEmail();
      setNotice('Verification email sent. Check your inbox and spam folder.');
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not resend verification email.');
    } finally {
      setLoading(false);
    }
  }

  async function handleCheckVerified() {
    setError('');
    setNotice('');
    setLoading(true);
    try {
      const verified = await reloadVerificationState();
      if (!verified) {
        setError('Email is still unverified. Click the link in your inbox first.');
      }
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not refresh status.');
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#030407] text-white grid lg:grid-cols-12 items-stretch">
      {/* Editorial Hero Split */}
      <div className="relative lg:col-span-7 overflow-hidden min-h-[300px] lg:min-h-screen border-b lg:border-b-0 lg:border-r border-white/[0.08]">
        <img
          src="/src/assets/images/worldly_hero_globe_1796911477249.jpg"
          alt="WORLDLY global horizon"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover scale-[1.02]"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#030407] via-[#030407]/65 to-[#030407]/30" />
        <div className="relative z-10 h-full flex flex-col justify-between p-8 lg:p-14">
          <BrandLogo size="md" showTagline />

          <div className="max-w-xl space-y-5 my-12 lg:my-0">
            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.06] text-balance bg-gradient-to-br from-white via-white to-blue-200 bg-clip-text text-transparent">
              One World. One Platform.
            </h1>
            <p className="text-base sm:text-lg text-slate-300 leading-relaxed max-w-lg">
              Publish stories that live for 24 hours, stream vertical Reels with transparent creator monetization, and connect privately across borders.
            </p>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-slate-300/80 pt-2">
              <span>Home Feed</span>
              <span aria-hidden="true">·</span>
              <span>Short Videos</span>
              <span aria-hidden="true">·</span>
              <span>24h Stories</span>
              <span aria-hidden="true">·</span>
              <span>Creator Studio</span>
              <span aria-hidden="true">·</span>
              <span>Private Messaging</span>
            </div>
          </div>

          <div className="text-xs text-slate-400 flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />
            <span>Verified accounts, anti-bot view auditing, and role-isolated security rules</span>
          </div>
        </div>
      </div>

      {/* Auth Form Panel */}
      <div className="lg:col-span-5 flex items-center justify-center p-6 sm:p-10 lg:p-14 bg-[#04060b]">
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
          className="w-full max-w-md space-y-6"
        >
          {needsVerification ? (
            <div className="surface-card rounded-2xl p-6 space-y-5">
              <div className="w-11 h-11 rounded-xl bg-blue-500/15 border border-blue-500/30 flex items-center justify-center text-blue-400">
                <CheckCircle2 className="w-5 h-5" />
              </div>
              <div className="space-y-2">
                <h2 className="text-xl font-bold tracking-tight">Verify your email address</h2>
                <p className="text-sm text-slate-400 leading-relaxed">
                  We sent a verification link to <span className="text-white font-medium">{firebaseUser?.email}</span>. Security rules require verified email ownership before accessing WORLDLY feeds and messages.
                </p>
              </div>

              {error && (
                <div className="p-3 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                  {error}
                </div>
              )}
              {notice && (
                <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/30 text-xs text-blue-300">
                  {notice}
                </div>
              )}

              <div className="space-y-3">
                <button
                  onClick={handleCheckVerified}
                  disabled={loading}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-sm font-semibold text-white flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                >
                  <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                  I Verified — Continue to WORLDLY
                </button>
                <button
                  onClick={handleResendVerification}
                  disabled={loading}
                  className="w-full min-h-[44px] px-4 py-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-medium text-slate-200 transition-colors cursor-pointer"
                >
                  Resend Verification Email
                </button>
                <button
                  onClick={logout}
                  className="w-full min-h-[44px] px-4 py-2 text-xs text-slate-400 hover:text-white transition-colors cursor-pointer"
                >
                  Sign out and use another account
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                {adminPortal && (
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-blue-600/15 border border-blue-500/30 text-xs font-medium text-blue-300 mb-1">
                    <Shield className="w-3.5 h-3.5" />
                    Restricted Administrator Portal
                  </div>
                )}
                <h2 className="font-display text-2xl font-bold tracking-tight">
                  {adminPortal
                    ? 'WORLDLY Admin Console'
                    : mode === 'login'
                      ? 'Sign in to WORLDLY'
                      : 'Create your WORLDLY account'}
                </h2>
                <p className="text-sm text-slate-400">
                  {adminPortal
                    ? 'Sign in with an authorized administrator account to manage platform moderation, monetization, and payouts.'
                    : mode === 'login'
                      ? 'Enter your credentials or continue with Google.'
                      : 'Join creators worldwide with verified identity.'}
                </p>
              </div>

              {!adminPortal && (
                <div className="grid grid-cols-2 p-1 bg-[#0c0e16] border border-white/[0.08] rounded-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setMode('login');
                      setError('');
                    }}
                    className={`min-h-[40px] rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      mode === 'login'
                        ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('register');
                      setError('');
                    }}
                    className={`min-h-[40px] rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      mode === 'register'
                        ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white'
                        : 'text-slate-400 hover:text-white'
                    }`}
                  >
                    Create Account
                  </button>
                </div>
              )}

              {error && (
                <div className="p-3.5 rounded-xl bg-red-500/10 border border-red-500/30 text-xs text-red-300 leading-relaxed">
                  {error}
                </div>
              )}
              {notice && (
                <div className="p-3.5 rounded-xl bg-blue-500/10 border border-blue-500/30 text-xs text-blue-300 leading-relaxed">
                  {notice}
                </div>
              )}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'register' && (
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-300">Display Name</label>
                      <div className="relative">
                        <UserIcon className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                          type="text"
                          required
                          maxLength={80}
                          value={displayName}
                          onChange={(e) => setDisplayName(e.target.value)}
                          placeholder="Maya Lin"
                          className="w-full min-h-[44px] pl-10 pr-3.5 bg-[#0c0e16] border border-white/10 rounded-xl text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-slate-300">Username</label>
                      <input
                        type="text"
                        required
                        maxLength={32}
                        value={username}
                        onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ''))}
                        placeholder="mayalin"
                        className="w-full min-h-[44px] px-3.5 bg-[#0c0e16] border border-white/10 rounded-xl text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                      />
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Email Address</label>
                  <div className="relative">
                    <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full min-h-[44px] pl-10 pr-3.5 bg-[#0c0e16] border border-white/10 rounded-xl text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-slate-300">Password</label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full min-h-[44px] pl-10 pr-11 bg-[#0c0e16] border border-white/10 rounded-xl text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center text-slate-400 hover:text-white cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {mode === 'register' && (
                  <div className="space-y-1.5">
                    <label className="text-xs font-medium text-slate-300">Country / Region</label>
                    <input
                      type="text"
                      maxLength={64}
                      value={country}
                      onChange={(e) => setCountry(e.target.value)}
                      placeholder="United States"
                      className="w-full min-h-[44px] px-3.5 bg-[#0c0e16] border border-white/10 rounded-xl text-sm text-white placeholder:text-slate-600 focus:outline-none focus:border-blue-500"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-500 hover:to-purple-500 text-sm font-semibold text-white flex items-center justify-center gap-2 transition-all cursor-pointer disabled:opacity-50"
                >
                  <span>{loading ? 'Please wait...' : mode === 'login' ? 'Sign In' : 'Create Account'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <div className="relative py-2">
                <div className="absolute inset-0 flex items-center">
                  <div className="w-full border-t border-white/10" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-[#05060a] px-3 text-slate-500">or continue instantly</span>
                </div>
              </div>

              <button
                type="button"
                onClick={handleGoogle}
                disabled={loading}
                className="w-full min-h-[46px] px-5 py-2.5 rounded-xl bg-white text-black hover:bg-slate-100 text-sm font-semibold flex items-center justify-center gap-2.5 transition-colors cursor-pointer disabled:opacity-50"
              >
                <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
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
                Continue with Google
              </button>

              <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between text-xs">
                {adminPortal ? (
                  <button
                    type="button"
                    onClick={() => {
                      setAdminPortal(false);
                      setError('');
                      onSwitchPortal?.(false);
                    }}
                    className="text-slate-400 hover:text-white cursor-pointer"
                  >
                    Return to standard WORLDLY login
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      setAdminPortal(true);
                      setMode('login');
                      setError('');
                      onSwitchPortal?.(true);
                    }}
                    className="text-slate-400 hover:text-blue-300 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Shield className="w-3.5 h-3.5" />
                    Administrator Console (/admin)
                  </button>
                )}
              </div>
            </>
          )}
        </motion.div>
      </div>
    </div>
  );
}
