import React, { useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { CandlestickChart } from './components/CandlestickChart';
import { AccountPanel } from './components/AccountPanel';
import { NoticeBar } from './components/NoticeBar';
import { StatusFooter } from './components/StatusFooter';
import { MobileChartView } from './components/MobileChartView';
import { MarketTickerBar, type MobileTradeView } from './components/MarketTickerBar';
import { type ActivePage, Navbar } from './components/Navbar';
import { OrderBookPanel } from './components/OrderBookPanel';
import { OrderEntryPanel } from './components/OrderEntryPanel';
import { PositionsPanel } from './components/PositionsPanel';
import { ToastContainer } from './components/ToastContainer';
import { AuthProvider } from './context/AuthContext';
import { LanguageProvider, useLanguage } from './context/LanguageContext';
import { ThemeProvider } from './context/ThemeContext';
import { TradingProvider, useTrading } from './context/TradingContext';
import { AssetsPage } from './pages/AssetsPage';
import { HomePage } from './pages/HomePage';
import { MarketsPage } from './pages/MarketsPage';
import { TradeHistoryPage } from './pages/TradeHistoryPage';


const PAGES: ActivePage[] = ['home', 'markets', 'trade', 'history', 'assets', 'journal'];

const MainShell: React.FC = () => {
  // Each page has a URL hash (#home, #markets, #trade, #history, #assets, #journal)
  const [activePage, setActivePageState] = useState<ActivePage>(() => {
    const h = window.location.hash.slice(1) as ActivePage;
    return PAGES.includes(h) ? h : 'trade';
  });
  const setActivePage = (p: ActivePage) => {
    setActivePageState(p);
    if (window.location.hash !== `#${p}`) window.history.replaceState(null, '', `#${p}`);
  };
  const [mobileView, setMobileView] = useState<MobileTradeView>('trade');
  const { setSelectedSymbol } = useTrading();
  const openTrade = (symbol: string) => {
    setSelectedSymbol(symbol);
    setMobileView('trade');
    setActivePage('trade');
    window.scrollTo(0, 0);
  };
  const { lang } = useLanguage();
  const isVi = lang === 'vi';

  return (
    <div className="min-h-screen bg-[#0b0e11] text-white flex flex-col pb-14 lg:pb-0 overflow-x-clip">
      <Navbar activePage={activePage} onNavigate={setActivePage} />

      {activePage === 'trade' && (
        <main className="flex-1 flex flex-col">
          {/* ---------- Mobile ---------- */}
          <div className={`lg:hidden flex flex-col flex-1 ${mobileView === 'chart' ? 'h-[calc(100dvh-44px-56px)]' : ''}`}>
            {mobileView === 'chart' && <NoticeBar />}
            <MarketTickerBar only="mobile" mobileView={mobileView} onMobileViewChange={setMobileView} />
            {mobileView === 'trade' ? (
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,43%)] gap-3 px-3 pt-1 pb-3 bg-[#181a20]">
                <OrderEntryPanel compact />
                <OrderBookPanel compact />
              </div>
            ) : (
              <MobileChartView />
            )}
            {mobileView === 'trade' && (
              <PositionsPanel onOpenHistoryPage={() => setActivePage('history')} />
            )}
            {mobileView === 'chart' && (
              <div className="shrink-0 px-3 py-2.5 grid grid-cols-2 gap-2.5 bg-[#181a20] border-t border-[#2b3139]">
                {(['long', 'short'] as const).map((side) => (
                  <button
                    key={side}
                    onClick={() => {
                      setMobileView('trade');
                      window.scrollTo(0, 0);
                    }}
                    className={`h-10 rounded-lg text-white font-semibold text-[14px] cursor-pointer active:opacity-80 ${
                      side === 'long' ? 'bg-[#0ecb81]' : 'bg-[#f6465d]'
                    }`}
                  >
                    {side === 'long' ? (isVi ? 'Mua/Long' : 'Buy/Long') : isVi ? 'Bán/Short' : 'Sell/Short'}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* ---------- Desktop: panel grid ---------- */}
          <div className="hidden lg:flex flex-1 min-h-0 gap-1 p-1 bg-[#0b0e11]">
            <div className="flex-1 min-w-0 flex flex-col gap-1">
              <div className="rounded-lg bg-[#181a20]">
                <MarketTickerBar only="desktop" />
              </div>
              <div className="rounded-lg overflow-hidden">
                <NoticeBar />
              </div>
              <div className="grid grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_320px] gap-1 h-[580px]">
                <div className="min-w-0 min-h-0 rounded-lg overflow-hidden">
                  <CandlestickChart />
                </div>
                <div className="min-w-0 min-h-0 rounded-lg overflow-hidden">
                  <OrderBookPanel />
                </div>
              </div>
              <div className="flex-1 min-h-[280px] rounded-lg overflow-hidden bg-[#181a20] flex flex-col [&>div]:flex-1">
                <PositionsPanel onOpenHistoryPage={() => setActivePage('history')} />
              </div>
            </div>

            <aside className="w-[300px] xl:w-[320px] shrink-0 flex flex-col gap-1">
              <div className="rounded-lg bg-[#181a20] flex-1">
                <OrderEntryPanel />
              </div>
              <div className="rounded-lg bg-[#181a20]">
                <AccountPanel onOpenAssets={() => setActivePage('assets')} />
              </div>
            </aside>
          </div>
        </main>
      )}

      {activePage === 'home' && (
        <main className="flex-1">
          <HomePage onNavigate={setActivePage} onOpenTrade={openTrade} />
        </main>
      )}

      {activePage === 'markets' && (
        <main className="flex-1">
          <MarketsPage onOpenTrade={openTrade} />
        </main>
      )}

      {activePage === 'history' && (
        <main className="flex-1">
          <TradeHistoryPage onBackToTrade={() => setActivePage('trade')} />
        </main>
      )}

      {activePage === 'journal' && (
        <main className="flex-1">
          <TradeHistoryPage editable onBackToTrade={() => setActivePage('history')} />
        </main>
      )}

      {activePage === 'assets' && (
        <main className="flex-1">
          <AssetsPage />
        </main>
      )}

      <StatusFooter onOpenHistory={() => setActivePage('history')} onOpenMarkets={() => setActivePage('markets')} />
      <AuthModal />
      <ToastContainer />
    </div>
  );
};

export function App() {
  return (
    <ThemeProvider>
      <LanguageProvider>
        <AuthProvider>
          <TradingProvider>
            <MainShell />
          </TradingProvider>
        </AuthProvider>
      </LanguageProvider>
    </ThemeProvider>
  );
}

export default App;
