import React, { useEffect, useRef, useState } from 'react';
import {
  Activity,
  BarChart3,
  Home,
  ChevronDown,
  Globe,
  History,
  LogOut,
  MoreHorizontal,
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

export type ActivePage = 'home' | 'markets' | 'trade' | 'history' | 'assets' | 'journal';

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
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const mobileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setUserMenuOpen(false);
      }
      if (mobileMenuRef.current && !mobileMenuRef.current.contains(e.target as Node)) {
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const isVi = lang === 'vi';
  const mobileTitle: Record<ActivePage, string> = {
    home: 'NVC',
    markets: isVi ? 'Thị trường' : 'Markets',
    trade: 'Futures',
    history: isVi ? 'Lịch sử' : 'History',
    assets: isVi ? 'Tài sản' : 'Assets',
    journal: isVi ? 'Nhật ký' : 'Journal',
  };

  return (
    <>
      {/* ---------- Mobile header ---------- */}
      <header className="lg:hidden h-11 bg-[#181a20] px-3 flex items-center justify-between select-none sticky top-0 z-40">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            onClick={() => onNavigate('home')}
            className="w-6 h-6 shrink-0 rounded-md bg-gradient-to-br from-[#0ecb81] to-[#0a84ff] flex items-center justify-center text-[10px] font-black text-black cursor-pointer"
            title="NVC"
          >
            N
          </button>
          <span className="text-[17px] font-bold text-white truncate">{mobileTitle[activePage]}</span>
          <span className="shrink-0 text-[10px] font-semibold px-1.5 py-0.5 rounded bg-amber-400/15 text-amber-400 border border-amber-400/30">
            {isVi ? 'Giả lập' : 'Simulator'}
          </span>
        </div>

        <div className="relative" ref={mobileMenuRef}>
          <button
            onClick={() => setMobileMenuOpen((o) => !o)}
            className="p-1.5 -mr-1.5 text-[#eaecef] hover:text-white cursor-pointer"
            title={isVi ? 'Tùy chọn' : 'Options'}
          >
            <MoreHorizontal className="w-5 h-5" />
          </button>

          {mobileMenuOpen && (
            <div className="absolute right-0 top-full mt-1 w-60 bg-[#1e2329] border border-[#2b303a] rounded-lg shadow-2xl z-50 text-xs overflow-hidden">
              {user ? (
                <div className="px-3 py-2.5 border-b border-[#2b3139]">
                  <div className="font-semibold text-white truncate">{user.name}</div>
                  <div className="text-[11px] text-[#848e9c] truncate">{user.email}</div>
                  <div className="text-[11px] font-mono-num text-[#eaecef] mt-1">
                    {formatUsdt(equity)} <span className="text-[#848e9c]">USDT (demo)</span>
                  </div>
                </div>
              ) : (
                <div className="p-2.5 grid grid-cols-2 gap-2 border-b border-[#2b3139]">
                  <button
                    onClick={() => {
                      openAuthModal('login');
                      setMobileMenuOpen(false);
                    }}
                    className="py-1.5 rounded-md border border-[#2b303a] text-white font-medium cursor-pointer"
                  >
                    {isVi ? 'Đăng nhập' : 'Log in'}
                  </button>
                  <button
                    onClick={() => {
                      openAuthModal('register');
                      setMobileMenuOpen(false);
                    }}
                    className="py-1.5 rounded-md bg-white text-black font-semibold cursor-pointer"
                  >
                    {isVi ? 'Đăng ký' : 'Sign up'}
                  </button>
                </div>
              )}
              <div className="py-1">
                {user && (
                  <button
                    onClick={() => {
                      onNavigate('journal');
                      setMobileMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 flex items-center gap-2 hover:bg-[#2b3139] text-[#eaecef] cursor-pointer text-left"
                  >
                    <NotebookPen className="w-3.5 h-3.5 text-amber-400" />
                    <span>{isVi ? 'Quản lý nhật ký' : 'Journal manager'}</span>
                  </button>
                )}
                <button
                  onClick={toggleTheme}
                  className="w-full px-3 py-2 flex items-center gap-2 hover:bg-[#2b3139] text-[#eaecef] cursor-pointer text-left"
                >
                  {theme === 'dark' ? <Sun className="w-3.5 h-3.5 text-amber-400" /> : <Moon className="w-3.5 h-3.5 text-sky-600" />}
                  <span>
                    {theme === 'dark' ? (isVi ? 'Giao diện sáng' : 'Light mode') : isVi ? 'Giao diện tối' : 'Dark mode'}
                  </span>
                </button>
                <button
                  onClick={toggleLang}
                  className="w-full px-3 py-2 flex items-center gap-2 hover:bg-[#2b3139] text-[#eaecef] cursor-pointer text-left"
                >
                  <Globe className="w-3.5 h-3.5 text-[#0ecb81]" />
                  <span>{isVi ? 'Ngôn ngữ: Tiếng Việt' : 'Language: English'}</span>
                </button>
                <div className="px-3 py-2 flex items-center gap-2 text-[11px] text-[#848e9c]">
                  <span className={`w-2 h-2 rounded-full ${isLiveOkx ? 'bg-[#0ecb81]' : 'bg-amber-400'}`} />
                  {isLiveOkx ? `${isVi ? 'Dữ liệu' : 'Data'}: Binance (${marketList.length})` : 'Demo Sim'}
                </div>
                {user && (
                  <button
                    onClick={() => {
                      logout();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full px-3 py-2 flex items-center gap-2 hover:bg-[#f6465d]/15 text-[#f6465d] cursor-pointer text-left border-t border-[#2b3139]"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{isVi ? 'Đăng xuất' : 'Log out'}</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </header>

      {/* ---------- Desktop header ---------- */}
      <header className="hidden lg:flex h-13 bg-[#181a20] border-b border-[#2b3139] px-4 items-center justify-between select-none sticky top-0 z-40">
        {/* Left: NVC Brand + Desktop Nav */}
        <div className="flex items-center gap-4 lg:gap-6">
          <button
            onClick={() => onNavigate('home')}
            className="flex items-center gap-2 cursor-pointer group"
          >
            <div className="w-6 h-6 rounded-md bg-gradient-to-br from-[#0ecb81] to-[#0a84ff] flex items-center justify-center text-[10px] font-black text-black">
              N
            </div>
            <div className="flex items-baseline gap-1.5">
              <span className="text-[16px] sm:text-[17px] font-bold tracking-tight text-white">
                NVC
              </span>
              <span className="hidden sm:inline text-[10px] sm:text-[11px] font-medium px-1.5 py-0.5 rounded bg-[#2b3139] text-[#0ecb81] border border-[#2b303a]">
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
                  ? 'bg-[#2b3139] text-white'
                  : 'text-[#848e9c] hover:text-white hover:bg-[#1e2329]'
              }`}
            >
              <Activity className="w-3.5 h-3.5" />
              <span>{t('navTrade')}</span>
            </button>

            <button
              onClick={() => onNavigate('markets')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors cursor-pointer ${
                activePage === 'markets'
                  ? 'bg-[#2b3139] text-white'
                  : 'text-[#848e9c] hover:text-white hover:bg-[#1e2329]'
              }`}
            >
              <BarChart3 className="w-3.5 h-3.5" />
              <span>{isVi ? 'Thị trường' : 'Markets'}</span>
            </button>

            <button
              onClick={() => onNavigate('history')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors cursor-pointer ${
                activePage === 'history'
                  ? 'bg-[#2b3139] text-white'
                  : 'text-[#848e9c] hover:text-white hover:bg-[#1e2329]'
              }`}
            >
              <History className="w-3.5 h-3.5" />
              <span>{t('navHistory')}</span>
            </button>

            <button
              onClick={() => onNavigate('assets')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-md text-[13px] font-medium transition-colors cursor-pointer ${
                activePage === 'assets'
                  ? 'bg-[#2b3139] text-white'
                  : 'text-[#848e9c] hover:text-white hover:bg-[#1e2329]'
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
                className="flex md:hidden items-center gap-1 bg-[#1e2329] border border-[#2b3139] rounded-md px-2 py-1 text-[11px] cursor-pointer"
              >
                <span className="font-mono-num font-semibold text-white">
                  {formatUsdt(equity)}
                </span>
                <span className="text-[#848e9c]">USDT</span>
              </button>

              {/* Desktop equity bar */}
              <div className="hidden md:flex items-center gap-4 bg-[#1e2329] border border-[#2b3139] rounded-lg px-3 py-1.5 text-xs">
                <div className="flex items-center gap-1.5">
                  <span className="text-[#848e9c]">{t('netEquity')}:</span>
                  <span className="font-mono-num font-semibold text-white">
                    {formatUsdt(equity)} USDT
                  </span>
                </div>
                <div className="w-px h-3.5 bg-[#2b3139]" />
                <div className="flex items-center gap-1.5">
                  <span className="text-[#848e9c]">{t('available')}:</span>
                  <span className="font-mono-num font-medium text-[#f5f5f5]">
                    {formatUsdt(balance)} USDT
                  </span>
                </div>
                {totalUnrealizedPnl !== 0 && (
                  <>
                    <div className="w-px h-3.5 bg-[#2b3139]" />
                    <div className="flex items-center gap-1.5">
                      <span className="text-[#848e9c]">PnL:</span>
                      <span
                        className={`font-mono-num font-semibold ${
                          totalUnrealizedPnl >= 0
                            ? 'text-[#0ecb81]'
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
                  className="flex items-center gap-1.5 px-2 sm:px-2.5 py-1 sm:py-1.5 rounded-md bg-[#1e2329] hover:bg-[#2b3139] border border-[#2b3139] text-xs font-medium text-white cursor-pointer"
                >
                  <div className="w-5 h-5 rounded-full bg-[#0ecb81]/20 text-[#0ecb81] flex items-center justify-center">
                    <User className="w-3 h-3" />
                  </div>
                  <span className="hidden sm:inline max-w-[90px] truncate">
                    {user.name}
                  </span>
                  <ChevronDown className="w-3 h-3 text-[#848e9c]" />
                </button>

                {userMenuOpen && (
                  <div className="absolute right-0 top-full mt-1.5 w-52 bg-[#1e2329] border border-[#2b303a] rounded-lg shadow-2xl z-50 overflow-hidden text-xs">
                    <div className="px-3 py-2.5 border-b border-[#2b3139]">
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
                        className="w-full px-3 py-2 flex items-center gap-2 hover:bg-[#2b3139] text-[#eaecef] cursor-pointer text-left"
                      >
                        <Wallet className="w-3.5 h-3.5 text-[#0ecb81]" />
                        <span>{t('navAssets')}</span>
                      </button>
                      <button
                        onClick={() => {
                          onNavigate('history');
                          setUserMenuOpen(false);
                        }}
                        className="w-full px-3 py-2 flex items-center gap-2 hover:bg-[#2b3139] text-[#eaecef] cursor-pointer text-left"
                      >
                        <History className="w-3.5 h-3.5 text-[#848e9c]" />
                        <span>{t('navHistory')}</span>
                      </button>
                      <button
                        onClick={() => {
                          onNavigate('journal');
                          setUserMenuOpen(false);
                        }}
                        className="w-full px-3 py-2 flex items-center gap-2 hover:bg-[#2b3139] text-[#eaecef] cursor-pointer text-left"
                      >
                        <NotebookPen className="w-3.5 h-3.5 text-amber-400" />
                        <span>{isVi ? 'Quản lý nhật ký' : 'Journal manager'}</span>
                      </button>
                      <button
                        onClick={() => {
                          logout();
                          setUserMenuOpen(false);
                        }}
                        className="w-full px-3 py-2 flex items-center gap-2 hover:bg-[#f6465d]/15 text-[#f6465d] cursor-pointer text-left border-t border-[#2b3139] mt-1"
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
                className="px-2.5 sm:px-3 py-1 sm:py-1.5 rounded-md text-[11px] sm:text-xs font-medium text-white hover:bg-[#1e2329] border border-[#2b3139] transition-colors cursor-pointer"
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
            className="flex items-center justify-center p-1.5 rounded-md bg-[#1e2329] hover:bg-[#2b3139] border border-[#2b3139] text-white transition-colors cursor-pointer"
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
            className="flex items-center gap-1 px-2 py-1 sm:py-1.5 rounded-md bg-[#1e2329] hover:bg-[#2b3139] border border-[#2b3139] text-[11px] sm:text-xs font-semibold text-white transition-colors cursor-pointer"
            title={isVi ? 'Switch to English' : 'Chuyển sang Tiếng Việt'}
          >
            <Globe className="w-3.5 h-3.5 text-[#0ecb81]" />
            <span>{lang.toUpperCase()}</span>
          </button>

          <div className="hidden xl:flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#1e2329] border border-[#2b3139] text-[11px] text-[#848e9c]">
            <span
              className={`w-2 h-2 rounded-full animate-pulse ${
                isLiveOkx ? 'bg-[#0ecb81]' : 'bg-amber-400'
              }`}
            />
            <span>
              {isLiveOkx ? `${isVi ? 'Dữ liệu' : 'Data'}: Binance (${marketList.length})` : 'Demo Sim'}
            </span>
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation Bar */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#181a20] border-t border-[#26282d] grid grid-cols-5 h-14 select-none">
        {(
          [
            ['home', Home, isVi ? 'Trang chủ' : 'Home'],
            ['markets', BarChart3, isVi ? 'Thị trường' : 'Markets'],
            ['trade', Activity, isVi ? 'Giao dịch' : 'Trade'],
            ['history', History, isVi ? 'Lịch sử' : 'History'],
            ['assets', Wallet, isVi ? 'Tài sản' : 'Assets'],
          ] as [ActivePage, typeof Home, string][]
        ).map(([page, Icon, label]) => (
          <button
            key={page}
            onClick={() => onNavigate(page)}
            className={`flex flex-col items-center justify-center gap-1 text-[10px] transition-colors cursor-pointer ${
              activePage === page ? 'text-white font-semibold' : 'text-[#848e9c] font-medium'
            }`}
          >
            <Icon className="w-[18px] h-[18px]" strokeWidth={activePage === page ? 2.6 : 2} />
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </>
  );
};
