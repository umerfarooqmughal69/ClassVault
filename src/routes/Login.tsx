import React, { useState, useEffect, useRef } from 'react';
import { useAuth } from '../hooks/useAuth';
import { dbAPI } from '../lib/db';
import { AlertCircle, UserPlus, LogIn, CheckCircle, Shield, Lock, Eye, EyeOff } from 'lucide-react';

// Animated particle background
const ParticleCanvas: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const particles: Array<{
      x: number; y: number; vx: number; vy: number;
      size: number; opacity: number; char: string; color: string;
    }> = [];

    const chars = ['⚡', '🔐', '∑', 'λ', '⊕', '∞', '◈', '⬡', '▲', '●', '■', '◆', 
                   '0', '1', 'A', 'B', 'C', 'D', 'E', 'F'];
    const colors = ['rgba(139,92,246,', 'rgba(99,102,241,', 'rgba(168,85,247,', 'rgba(79,70,229,'];

    for (let i = 0; i < 60; i++) {
      particles.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        vx: (Math.random() - 0.5) * 0.4,
        vy: (Math.random() - 0.5) * 0.4,
        size: Math.random() * 14 + 8,
        opacity: Math.random() * 0.15 + 0.03,
        char: chars[Math.floor(Math.random() * chars.length)],
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }

    let animId: number;
    const animate = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      particles.forEach(p => {
        p.x += p.vx;
        p.y += p.vy;
        if (p.x < -20) p.x = canvas.width + 20;
        if (p.x > canvas.width + 20) p.x = -20;
        if (p.y < -20) p.y = canvas.height + 20;
        if (p.y > canvas.height + 20) p.y = -20;
        ctx.font = `${p.size}px monospace`;
        ctx.fillStyle = `${p.color}${p.opacity})`;
        ctx.fillText(p.char, p.x, p.y);
      });
      animId = requestAnimationFrame(animate);
    };

    animate();

    const handleResize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="fixed inset-0 pointer-events-none z-0"
    />
  );
};

export function Login() {
  const { login, loading: authLoading } = useAuth();
  const [mode, setMode] = useState<'login' | 'claim'>('login');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [existingUsernames, setExistingUsernames] = useState<string[]>([]);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setTimeout(() => setMounted(true), 100);
    const loadUsernames = async () => {
      try {
        const profiles = await dbAPI.getProfiles();
        setExistingUsernames(profiles.map((p: any) => p.username));
      } catch {}
    };
    loadUsernames();
  }, []);

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setSuccess(''); setIsLoading(true);
    try {
      await login(username, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed');
    } finally {
      setIsLoading(false);
    }
  };

  const handleClaim = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(''); setSuccess(''); setIsLoading(true);
    if (password !== confirmPassword) { setError('Passwords do not match'); setIsLoading(false); return; }
    if (password.length < 6) { setError('Password must be at least 6 characters'); setIsLoading(false); return; }
    try {
      await dbAPI.claimAccount(username, password);
      setSuccess('Account claimed! Logging you in...');
      setTimeout(async () => {
        try { await login(username, password); }
        catch { setError('Claimed but login failed. Try logging in manually.'); }
      }, 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to claim account');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="min-h-screen relative overflow-hidden flex items-center justify-center p-4"
      style={{ background: 'radial-gradient(ellipse at 20% 50%, rgba(139,92,246,0.15) 0%, transparent 50%), radial-gradient(ellipse at 80% 20%, rgba(99,102,241,0.1) 0%, transparent 50%), radial-gradient(ellipse at 50% 80%, rgba(168,85,247,0.08) 0%, transparent 50%), hsl(var(--background))' }}>

      {/* Animated particle background */}
      <ParticleCanvas />

      {/* Glowing orbs */}
      <div className="fixed top-1/4 left-1/4 w-96 h-96 rounded-full pointer-events-none z-0 animate-pulse"
        style={{ background: 'radial-gradient(circle, rgba(139,92,246,0.08) 0%, transparent 70%)', filter: 'blur(40px)' }} />
      <div className="fixed bottom-1/4 right-1/4 w-80 h-80 rounded-full pointer-events-none z-0"
        style={{ background: 'radial-gradient(circle, rgba(99,102,241,0.06) 0%, transparent 70%)', filter: 'blur(40px)', animation: 'pulse 3s ease-in-out infinite 1s' }} />

      {/* Login Card */}
      <div
        className="relative z-10 w-full max-w-md"
        style={{
          opacity: mounted ? 1 : 0,
          transform: mounted ? 'translateY(0) scale(1)' : 'translateY(30px) scale(0.95)',
          transition: 'all 0.6s cubic-bezier(0.16, 1, 0.3, 1)'
        }}
      >
        <div className="relative rounded-2xl border border-purple-500/20 p-8 space-y-6 shadow-2xl overflow-hidden"
          style={{ background: 'rgba(15, 10, 30, 0.85)', backdropFilter: 'blur(20px)', boxShadow: '0 0 0 1px rgba(139,92,246,0.1), 0 25px 50px rgba(0,0,0,0.5), 0 0 80px rgba(139,92,246,0.05)' }}>

          {/* Animated border glow */}
          <div className="absolute inset-0 rounded-2xl pointer-events-none"
            style={{ background: 'linear-gradient(135deg, rgba(139,92,246,0.05) 0%, transparent 50%, rgba(99,102,241,0.05) 100%)' }} />

          {/* Logo */}
          <div className="text-center space-y-3" style={{ opacity: mounted ? 1 : 0, transform: mounted ? 'translateY(0)' : 'translateY(10px)', transition: 'all 0.6s 0.2s' }}>
            <div className="relative inline-flex">
              <div className="absolute inset-0 rounded-2xl animate-pulse"
                style={{ background: 'radial-gradient(circle, rgba(139,92,246,0.4) 0%, transparent 70%)', filter: 'blur(15px)' }} />
              <div className="relative h-16 w-16 rounded-2xl flex items-center justify-center"
                style={{ background: 'linear-gradient(135deg, rgba(139,92,246,0.3) 0%, rgba(99,102,241,0.2) 100%)', border: '1px solid rgba(139,92,246,0.4)', boxShadow: '0 0 30px rgba(139,92,246,0.3), inset 0 1px 0 rgba(255,255,255,0.1)' }}>
                <Lock className="h-8 w-8" style={{ color: 'rgb(196,181,253)' }} />
              </div>
            </div>
            <div>
              <h1 className="text-3xl font-bold tracking-tight"
                style={{ background: 'linear-gradient(135deg, rgb(196,181,253) 0%, rgb(167,139,250) 50%, rgb(139,92,246) 100%)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                ClassVault
              </h1>
              <p className="text-xs mt-1" style={{ color: 'rgba(167,139,250,0.7)' }}>
                🔐 Private & Anonymous Classroom Environment
              </p>
            </div>
          </div>

          {/* Mode Toggle */}
          <div className="flex rounded-xl p-1" style={{ background: 'rgba(0,0,0,0.3)', border: '1px solid rgba(139,92,246,0.15)' }}>
            {(['login', 'claim'] as const).map((m) => (
              <button
                key={m}
                onClick={() => { setMode(m); setError(''); setSuccess(''); }}
                className="flex-1 py-2 px-4 rounded-lg text-sm font-medium transition-all flex items-center justify-center gap-2"
                style={mode === m ? {
                  background: 'linear-gradient(135deg, rgba(139,92,246,0.3) 0%, rgba(99,102,241,0.2) 100%)',
                  color: 'rgb(196,181,253)',
                  border: '1px solid rgba(139,92,246,0.3)',
                  boxShadow: '0 0 15px rgba(139,92,246,0.2)'
                } : { color: 'rgba(167,139,250,0.5)' }}
              >
                {m === 'login' ? <LogIn className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                {m === 'login' ? 'Login' : 'Claim Account'}
              </button>
            ))}
          </div>

          {/* Error */}
          {error && (
            <div className="p-3 rounded-lg flex items-start gap-2 animate-in slide-in-from-top-2"
              style={{ background: 'rgba(239,68,68,0.1)', border: '1px solid rgba(239,68,68,0.3)' }}>
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <p className="text-xs text-red-400">{error}</p>
            </div>
          )}

          {/* Success */}
          {success && (
            <div className="p-3 rounded-lg flex items-start gap-2"
              style={{ background: 'rgba(34,197,94,0.1)', border: '1px solid rgba(34,197,94,0.3)' }}>
              <CheckCircle className="w-4 h-4 text-green-400 shrink-0 mt-0.5" />
              <p className="text-xs text-green-400">{success}</p>
            </div>
          )}

          {/* Forms */}
          {mode === 'login' ? (
            <form onSubmit={handleLogin} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: 'rgba(167,139,250,0.7)' }}>Username</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl text-sm text-white placeholder:text-purple-300/30 focus:outline-none transition-all"
                  style={{ background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(139,92,246,0.2)', boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.3)' }}
                  onFocus={e => e.target.style.border = '1px solid rgba(139,92,246,0.5)'}
                  onBlur={e => e.target.style.border = '1px solid rgba(139,92,246,0.2)'}
                  placeholder="Enter your username"
                  required disabled={isLoading}
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: 'rgba(167,139,250,0.7)' }}>Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-4 py-2.5 pr-10 rounded-xl text-sm text-white placeholder:text-purple-300/30 focus:outline-none transition-all"
                    style={{ background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(139,92,246,0.2)', boxShadow: 'inset 0 1px 3px rgba(0,0,0,0.3)' }}
                    onFocus={e => e.target.style.border = '1px solid rgba(139,92,246,0.5)'}
                    onBlur={e => e.target.style.border = '1px solid rgba(139,92,246,0.2)'}
                    placeholder="Enter your password"
                    required disabled={isLoading}
                  />
                  <button type="button" onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3" style={{ color: 'rgba(167,139,250,0.5)' }}>
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading || authLoading}
                className="w-full py-3 px-4 rounded-xl font-semibold text-sm transition-all relative overflow-hidden"
                style={{
                  background: isLoading ? 'rgba(139,92,246,0.3)' : 'linear-gradient(135deg, rgb(139,92,246) 0%, rgb(99,102,241) 100%)',
                  color: 'white',
                  boxShadow: isLoading ? 'none' : '0 0 30px rgba(139,92,246,0.4), 0 4px 15px rgba(0,0,0,0.3)',
                  transform: isLoading ? 'scale(0.98)' : 'scale(1)',
                }}
              >
                <span className="flex items-center justify-center gap-2">
                  {isLoading ? (
                    <>
                      <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                      Unlocking...
                    </>
                  ) : (
                    <><Shield className="w-4 h-4" /> Enter the Vault</>
                  )}
                </span>
              </button>
            </form>
          ) : (
            <form onSubmit={handleClaim} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: 'rgba(167,139,250,0.7)' }}>Your Username</label>
                <input
                  type="text"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  className="w-full px-4 py-2.5 rounded-xl text-sm text-white placeholder:text-purple-300/30 focus:outline-none transition-all"
                  style={{ background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(139,92,246,0.2)' }}
                  onFocus={e => e.target.style.border = '1px solid rgba(139,92,246,0.5)'}
                  onBlur={e => e.target.style.border = '1px solid rgba(139,92,246,0.2)'}
                  placeholder="Username given by your teacher"
                  required disabled={isLoading}
                  list="usernames"
                />
                <datalist id="usernames">
                  {existingUsernames.map((n) => <option key={n} value={n} />)}
                </datalist>
                <p className="text-[10px]" style={{ color: 'rgba(167,139,250,0.4)' }}>Ask your teacher for your assigned username</p>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: 'rgba(167,139,250,0.7)' }}>Set Password</label>
                <div className="relative">
                  <input
                    type={showPassword ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-4 py-2.5 pr-10 rounded-xl text-sm text-white placeholder:text-purple-300/30 focus:outline-none transition-all"
                    style={{ background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(139,92,246,0.2)' }}
                    onFocus={e => e.target.style.border = '1px solid rgba(139,92,246,0.5)'}
                    onBlur={e => e.target.style.border = '1px solid rgba(139,92,246,0.2)'}
                    placeholder="Create a secure password"
                    required disabled={isLoading} minLength={6}
                  />
                  <button type="button" onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3" style={{ color: 'rgba(167,139,250,0.5)' }}>
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-[10px] font-semibold uppercase tracking-widest" style={{ color: 'rgba(167,139,250,0.7)' }}>Confirm Password</label>
                <div className="relative">
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full px-4 py-2.5 pr-10 rounded-xl text-sm text-white placeholder:text-purple-300/30 focus:outline-none transition-all"
                    style={{ background: 'rgba(0,0,0,0.4)', border: '1px solid rgba(139,92,246,0.2)' }}
                    onFocus={e => e.target.style.border = '1px solid rgba(139,92,246,0.5)'}
                    onBlur={e => e.target.style.border = '1px solid rgba(139,92,246,0.2)'}
                    placeholder="Confirm your password"
                    required disabled={isLoading} minLength={6}
                  />
                  <button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-3" style={{ color: 'rgba(167,139,250,0.5)' }}>
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isLoading || authLoading}
                className="w-full py-3 px-4 rounded-xl font-semibold text-sm transition-all"
                style={{
                  background: isLoading ? 'rgba(34,197,94,0.2)' : 'linear-gradient(135deg, rgb(34,197,94) 0%, rgb(16,185,129) 100%)',
                  color: 'white',
                  boxShadow: isLoading ? 'none' : '0 0 30px rgba(34,197,94,0.3), 0 4px 15px rgba(0,0,0,0.3)',
                }}
              >
                <span className="flex items-center justify-center gap-2">
                  {isLoading ? (
                    <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Setting up...</>
                  ) : (
                    <><UserPlus className="w-4 h-4" /> Claim My Account</>
                  )}
                </span>
              </button>
            </form>
          )}

          <div className="text-center text-xs" style={{ color: 'rgba(167,139,250,0.4)' }}>
            {mode === 'login' ? (
              <p>New student? <button onClick={() => setMode('claim')} className="font-semibold hover:underline" style={{ color: 'rgb(167,139,250)' }}>Claim your account</button></p>
            ) : (
              <p>Already registered? <button onClick={() => setMode('login')} className="font-semibold hover:underline" style={{ color: 'rgb(167,139,250)' }}>Login here</button></p>
            )}
          </div>

          <div className="flex items-center justify-center gap-1.5 pt-2 border-t" style={{ borderColor: 'rgba(139,92,246,0.1)' }}>
            <Shield className="w-3 h-3" style={{ color: 'rgba(139,92,246,0.4)' }} />
            <p className="text-[10px]" style={{ color: 'rgba(139,92,246,0.4)' }}>
              End-to-end secured • Anonymous by default • © {new Date().getFullYear()} ClassVault
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}