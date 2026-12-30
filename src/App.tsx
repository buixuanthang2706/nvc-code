import React, { useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { CandlestickChart } from './components/CandlestickChart';
import { AccountPanel } from './components/AccountPanel';
import { NoticeBar } from './components/NoticeBar';
import { StatusFooter } from './components/StatusFooter';
import { MobileChartView } from './components/MobileChartView';
import { TickerTape } from './components/TickerTape';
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
    <div className="min-h-screen bg-[#0a0a0b] text-white flex flex-col pb-14 lg:pb-0 overflow-x-clip">
      <Navbar activePage={activePage} onNavigate={setActivePage} />

      {activePage === 'trade' && (
        <main className="flex-1 flex flex-col">
          {/* ---------- Mobile ---------- */}
          <div className={`lg:hidden flex flex-col flex-1 ${mobileView === 'chart' ? 'h-[calc(100dvh-44px-56px)]' : ''}`}>
            <MarketTickerBar only="mobile" mobileView={mobileView} onMobileViewChange={setMobileView} />
            {mobileView === 'trade' ? (
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,44%)] gap-2.5 px-3 pb-3 bg-[#101011]">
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
              <div className="shrink-0 px-3 py-3 bg-[#0a0a0b]">
                <button
                  onClick={() => {
                    setMobileView('trade');
                    window.scrollTo(0, 0);
                  }}
                  className="w-full py-3 rounded-lg bg-white text-black font-semibold text-sm cursor-pointer active:opacity-80"
                >
                  {isVi ? 'Giao dịch' : 'Trade'}
                </button>
              </div>
            )}
          </div>

          {/* ---------- Desktop: main column + full-height trade sidebar ---------- */}
          <div className="hidden lg:flex flex-1 min-h-0">
            <div className="flex-1 min-w-0 flex flex-col">
              <TickerTape />
              <MarketTickerBar only="desktop" />
              <NoticeBar />
              <div className="grid grid-cols-[minmax(0,1fr)_300px] xl:grid-cols-[minmax(0,1fr)_340px] gap-1 p-1 h-[600px]">
                <div className="min-w-0 min-h-0">
                  <CandlestickChart />
                </div>
                <div className="min-w-0 min-h-0">
                  <OrderBookPanel />
                </div>
              </div>
              <div className="flex-1 flex flex-col [&>div]:flex-1">
                <PositionsPanel onOpenHistoryPage={() => setActivePage('history')} />
              </div>
            </div>

            <aside className="w-[320px] xl:w-[340px] shrink-0 border-l border-[#262930] bg-[#101011] flex flex-col">
              <div className="h-11 px-3.5 flex items-end gap-4 border-b border-[#262930]">
                <span className="pb-2 text-sm font-semibold text-white border-b-2 border-white">
                  {isVi ? 'Giao dịch' : 'Trade'}
                </span>
              </div>
              <OrderEntryPanel />
              <AccountPanel />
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
