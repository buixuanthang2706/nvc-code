import React, { useEffect, useState } from 'react';
import { Lock, Mail, User, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';

export const AuthModal: React.FC = () => {
  const { authModalOpen, authModalMode, closeAuthModal, login, register } =
    useAuth();
  const { lang } = useLanguage();

  const [mode, setMode] = useState<'login' | 'register'>(authModalMode);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    setMode(authModalMode);
    setError('');
  }, [authModalMode, authModalOpen]);

  if (!authModalOpen) return null;

  const isVi = lang === 'vi';

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const res =
      mode === 'login'
        ? login(email, password)
        : register(name, email, password);
    if (!res.ok && res.error) {
      setError(res.error);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
      <div className="bg-[#181a1f] border border-[#2b303a] rounded-xl w-full max-w-md p-6 shadow-2xl relative">
        <button
          onClick={closeAuthModal}
          className="absolute right-4 top-4 text-[#848e9c] hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>

        {/* NVC Brand Header */}
        <div className="flex items-center gap-2 mb-5">
          <div className="w-6 h-6 rounded-md bg-gradient-to-br from-[#00c087] to-[#0a84ff] flex items-center justify-center text-[10px] font-black text-black">
            N
          </div>
          <span className="text-lg font-bold text-white">
            {mode === 'login'
              ? isVi
                ? 'Đăng nhập NVC (giả lập)'
                : 'Log in to NVC (simulator)'
              : isVi
              ? 'Đăng ký tài khoản NVC (giả lập)'
              : 'Create NVC Account (simulator)'}
          </span>
        </div>

        {/* Mode Tabs */}
        <div className="flex gap-4 border-b border-[#262930] mb-5">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError('');
            }}
            className={`pb-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              mode === 'login'
                ? 'border-[#00c087] text-white'
                : 'border-transparent text-[#848e9c] hover:text-white'
            }`}
          >
            {isVi ? 'Đăng nhập' : 'Log in'}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError('');
            }}
            className={`pb-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
              mode === 'register'
                ? 'border-[#00c087] text-white'
                : 'border-transparent text-[#848e9c] hover:text-white'
            }`}
          >
            {isVi ? 'Đăng ký' : 'Sign up'}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          {mode === 'register' && (
            <div>
              <label className="block text-[11px] text-[#848e9c] mb-1">
                {isVi ? 'Tên hiển thị' : 'Display Name'}
              </label>
              <div className="flex items-center gap-2 bg-[#121316] border border-[#262930] rounded-lg px-3 py-2.5 focus-within:border-[#848e9c]">
                <User className="w-4 h-4 text-[#848e9c]" />
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={isVi ? 'VD: Trader Pro' : 'e.g. Trader Pro'}
                  className="bg-transparent text-xs text-white outline-none flex-1"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-[11px] text-[#848e9c] mb-1">Email</label>
            <div className="flex items-center gap-2 bg-[#121316] border border-[#262930] rounded-lg px-3 py-2.5 focus-within:border-[#848e9c]">
              <Mail className="w-4 h-4 text-[#848e9c]" />
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="name@example.com"
                className="bg-transparent text-xs text-white outline-none flex-1"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] text-[#848e9c] mb-1">
              {isVi ? 'Mật khẩu' : 'Password'}
            </label>
            <div className="flex items-center gap-2 bg-[#121316] border border-[#262930] rounded-lg px-3 py-2.5 focus-within:border-[#848e9c]">
              <Lock className="w-4 h-4 text-[#848e9c]" />
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="bg-transparent text-xs text-white outline-none flex-1"
              />
            </div>
          </div>

          {error && (
            <div className="text-[11px] text-[#f6465d] bg-[#f6465d]/10 border border-[#f6465d]/30 rounded-md px-3 py-2">
              {error}
            </div>
          )}

          <button
            type="submit"
            className="w-full py-2.5 rounded-lg bg-[#00c087] hover:bg-[#00d696] text-black font-semibold text-xs transition-colors cursor-pointer mt-1"
          >
            {mode === 'login'
              ? isVi
                ? 'Đăng nhập ngay'
                : 'Log in'
              : isVi
              ? 'Tạo tài khoản'
              : 'Create Account'}
          </button>
        </form>
      </div>
    </div>
  );
};
