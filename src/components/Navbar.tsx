import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  ChevronDown,
  Globe,
  History,
  LogOut,
  NotebookPen,
  Moon,
  Sun,
  User,
  Wallet,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useTrading } from '../context/TradingContext';
import { formatUsdt } from '../utils/format';

export type ActivePage = 'trade' | 'history' | 'assets' | 'journal';

interface NavbarProps {
  activePage: ActivePage;
  onNavigate: (page: ActivePage) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ activePage, onNavigate }) => {
  const { balance, equity, totalUnrealizedPnl, isLiveOkx, marketList } =
    useTrading();
  const { user, openAuthModal, logout } = useAuth();
  const { lang, toggleLang, t } = useLanguage();
  const { theme, toggleTheme } = useTheme();
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const isVi = lang === 'vi';

  return (
    <>
      <header className="h-12 sm:h-13 bg-[#121316] border-b border-[#262930] px-3 sm:px-4 flex items-center justify-between select-none sticky top-0 z-40">
        {/* Left: NVC Brand + Desktop Nav */}
        <div className="flex items-center gap-4 lg:gap-6">
          <button
            onClick={() => onNavigate('trade')}
            className="flex items-center gap-2 cursor-pointer group"
          >
            <div className="w-6 h-6 rounded-md bg-gradient-to-br from-[#00c087] to-[#0a84ff] flex items-center justify-center text-[10px] font-black text-black">
              N
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[16px] sm:text-[17px] font-bold tracking-tight text-white">
                NVC
              </span>
              <span className="text-[10px] sm:text-[11px] font-medium px-1.5 py-0.5 rounded bg-[#20232a] text-[#00c087] border border-[#2b303a]">
                Futures
              </span>
              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-400 border border-amber-400/30">
                {isVi ? 'Giả lập' : 'Simulator'}
              </span>
            </div>
          </button>

          {/* Desktop Navigation */}
          <nav className="hidden lg:flex items-center gap-1">
            <button
              onClick={() => onNavigate('trade')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors cursor-pointer ${
                activePage === 'trade'
                  ? 'bg-[#20232a] text-white'
                  : 'text-[#848e9c] hover:text-white hover:bg-[#181a1f]'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>{t('navTrade')}</span>
            </button>

            <button
              onClick={() => onNavigate('history')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors cursor-pointer ${
                activePage === 'history'
                  ? 'bg-[#20232a] text-white'
                  : 'text-[#848e9c] hover:text-white hover:bg-[#181a1f]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>{t('navHistory')}</span>
            </button>

            <button
              onClick={() => onNavigate('assets')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors cursor-pointer ${
                activePage === 'assets'
                  ? 'bg-[#20232a] text-white'
                  : 'text-[#848e9c] hover:text-white hover:bg-[#181a1f]'
              }`}
            >
              <Wallet className="w-3.5 h-3.5" />
              <span>{t('navAssets')}</span>
            </button>
          </nav>
        </div>

        {/* Right: Auth / User Account + Theme + Language */}
        <div className="flex items-center gap-1.5 sm:gap-2.5">
          {user ? (
            <>
              {/* Mobile compact equity pill */}
              <button
                onClick={() => onNavigate('assets')}
                className="flex md:hidden items-center gap-1 bg-[#181a1f] border border-[#262930] rounded-md px-2 py-1 text-[11px] cursor-pointer"
              >
                <span className="font-mono-num font-semibold text-white">
                  {formatUsdt(equity)}
                </span>
                <span className="text-[#848e9c]">USDT</span>
              </button>

              {/* Desktop equity bar */}
              <div className="hidden md:flex items-center gap-4 bg-[#181a1f] border border-[#262930] rounded-lg px-3 py-1.5 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="text-[#848e9c]">{t('netEquity')}:</span>
                  <span className="font-mono-num font-semibold text-white">
                    {formatUsdt(equity)} USDT
                  </span>
                </div>
                <div className="w-px h-3.5 bg-[#262930]" />
                <div className="flex items-center gap-1.5">
                  <span className="text-[#848e9c]">{t('available')}:</span>
                  <span className="font-mono-num font-medium text-[#f5f5f5]">
                    {formatUsdt(balance)} USDT
                  </span>
                </div>
                {totalUnrealizedPnl !== 0 && (
                  <>
                    <div className="w-px h-3.5 bg-[#262930]" />
                    <div className="flex items-center gap-1.5">
                      <span className="text-[#848e9c]">PnL:</span>
                      <span
                        className={`font-mono-num font-semibold ${
                          totalUnrealizedPnl >= 0
                            ? 'text-[#00c087]'
                            : 'text-[#f6465d]'
                        }`}
                      >
                        {formatUsdt(totalUnrealizedPnl, true)} USDT
                      </span>
                    </div>
                  </>
                )}
              </div>

              {/* User Profile Dropdown */}
              <div className="relative" ref={menuRef}>
                <button
                  onClick={() => setUserMenuOpen((o) => !o)}
                  className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-md bg-[#181a1f] hover:bg-[#20232a] border border-[#262930] text-xs font-medium text-white cursor-pointer"
                >
                  <div className="w-5 h-5 rounded-full bg-[#00c087]/20 text-[#00c087] flex items-center justify-center">
                    <User className="w-3 h-3" />
                  </div>
                  <span className="hidden sm:inline max-w-[90px] truncate">
                    {user.name}
                  </span>
                  <ChevronDown className="w-3 h-3 text-[#848e9c]" />
                </button>

                {userMenuOpen && (
                  <div className="absolute right-0 top-full mt-1.5 w-52 bg-[#181a1f] border border-[#2b303a] rounded-lg shadow-2xl z-50 overflow-hidden text-xs">
                    <div className="px-3 py-2.5 border-b border-[#262930]">
                      <div className="font-semibold text-white truncate">
                        {user.name}
                      </div>
                      <div className="text-[11px] text-[#848e9c] truncate">
                        {user.email}
                      </div>
                      <div className="text-[10px] text-[#5e6673] font-mono-num mt-0.5">
                        {user.id}
                      </div>
                    </div>
                    <div className="py-1">
                      <button
                        onClick={() => {
                          onNavigate('assets');
                          setUserMenuOpen(false);
                        }}
                        className="w-full px-3 py-2 flex items-center gap-2 hover:bg-[#20232a] text-[#d1d4dc] cursor-pointer text-left"
                      >
                        <Wallet className="w-3.5 h-3.5 text-[#00c087]" />
                        <span>{t('navAssets')}</span>
                      </button>
                      <button
                        onClick={() => {
                          onNavigate('history');
                          setUserMenuOpen(false);
                        }}
                        className="w-full px-3 py-2 flex items-center gap-2 hover:bg-[#20232a] text-[#d1d4dc] cursor-pointer text-left"
                      >
                        <History className="w-3.5 h-3.5 text-[#848e9c]" />
                        <span>{t('navHistory')}</span>
                      </button>
                      <button
                        onClick={() => {
                          onNavigate('journal');
                          setUserMenuOpen(false);
                        }}
                        className="w-full px-3 py-2 flex items-center gap-2 hover:bg-[#20232a] text-[#d1d4dc] cursor-pointer text-left"
                      >
                        <NotebookPen className="w-3.5 h-3.5 text-amber-400" />
                        <span>{isVi ? 'Quản lý nhật ký' : 'Journal manager'}</span>
                      </button>
                      <button
                        onClick={() => {
                          logout();
                          setUserMenuOpen(false);
                        }}
                        className="w-full px-3 py-2 flex items-center gap-2 hover:bg-[#f6465d]/15 text-[#f6465d] cursor-pointer text-left border-t border-[#262930] mt-1"
                      >
                        <LogOut className="w-3.5 h-3.5" />
                        <span>{isVi ? 'Đăng xuất' : 'Log out'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <button
                onClick={() => openAuthModal('login')}
                className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-md text-[11px] sm:text-xs font-medium text-white hover:bg-[#181a1f] border border-[#262930] transition-colors cursor-pointer"
              >
                {isVi ? 'Đăng nhập' : 'Log in'}
              </button>
              <button
                onClick={() => openAuthModal('register')}
                className="px-2.5 sm:px-3.5 py-1 sm:py-1.5 rounded-full bg-white hover:bg-neutral-200 text-black text-[11px] sm:text-xs font-semibold transition-colors cursor-pointer"
              >
                {isVi ? 'Đăng ký' : 'Sign up'}
              </button>
            </div>
          )}

          {/* Theme Switcher (Light / Dark) */}
          <button
            onClick={toggleTheme}
            className="flex items-center justify-center p-1.5 rounded-md bg-[#181a1f] hover:bg-[#20232a] border border-[#262930] text-white transition-colors cursor-pointer"
            title={
              theme === 'dark'
                ? isVi
                  ? 'Chuyển sang giao diện Sáng'
                  : 'Switch to Light Mode'
                : isVi
                ? 'Chuyển sang giao diện Tối'
                : 'Switch to Dark Mode'
            }
          >
            {theme === 'dark' ? (
              <Sun className="w-3.5 h-3.5 text-amber-400" />
            ) : (
              <Moon className="w-3.5 h-3.5 text-sky-600" />
            )}
          </button>

          {/* Language Switcher (VI / EN) */}
          <button
            onClick={toggleLang}
            className="flex items-center gap-1 px-2 py-1 sm:py-1.5 rounded-md bg-[#181a1f] hover:bg-[#20232a] border border-[#262930] text-[11px] sm:text-xs font-semibold text-white transition-colors cursor-pointer"
            title={isVi ? 'Switch to English' : 'Chuyển sang Tiếng Việt'}
          >
            <Globe className="w-3.5 h-3.5 text-[#00c087]" />
            <span>{lang.toUpperCase()}</span>
          </button>

          <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#181a1f] border border-[#262930] text-[11px] text-[#848e9c]">
            <span
              className={`w-2 h-2 rounded-full animate-pulse ${
                isLiveOkx ? 'bg-[#00c087]' : 'bg-amber-400'
              }`}
            />
            <span>
              {isLiveOkx ? `${isVi ? 'Dữ liệu' : 'Data'}: OKX (${marketList.length})` : 'Demo Sim'}
            </span>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#121316]/95 backdrop-blur border-t border-[#262930] grid grid-cols-3 h-14 select-none">
        <button
          onClick={() => onNavigate('trade')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
            activePage === 'trade' ? 'text-white' : 'text-[#848e9c]'
          }`}
        >
          <Activity
            className={`w-4 h-4 ${
              activePage === 'trade' ? 'text-[#00c087]' : ''
            }`}
          />
          <span>{t('navTrade')}</span>
        </button>

        <button
          onClick={() => onNavigate('history')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
            activePage === 'history' ? 'text-white' : 'text-[#848e9c]'
          }`}
        >
          <History
            className={`w-4 h-4 ${
              activePage === 'history' ? 'text-[#00c087]' : ''
            }`}
          />
          <span>{t('navHistoryShort')}</span>
        </button>

        <button
          onClick={() => onNavigate('assets')}
          className={`flex flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition-colors cursor-pointer ${
            activePage === 'assets' ? 'text-white' : 'text-[#848e9c]'
          }`}
        >
          <Wallet
            className={`w-4 h-4 ${
              activePage === 'assets' ? 'text-[#00c087]' : ''
            }`}
          />
          <span>{t('navAssets')}</span>
        </button>
      </nav>
    </>
  );
};
