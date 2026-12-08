import React, { useState } from 'react';
import { AuthModal } from './components/AuthModal';
import { CandlestickChart } from './components/CandlestickChart';
import { MarketTickerBar } from './components/MarketTickerBar';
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
import { TradeHistoryPage } from './pages/TradeHistoryPage';

type MobileTradeTab = 'order' | 'chart' | 'book';

const MainShell: React.FC = () => {
  // "#journal" in the URL opens the journal manager directly
  const [activePage, setActivePage] = useState<ActivePage>(() =>
    window.location.hash === '#journal' ? 'journal' : 'trade'
  );
  const [mobileTab, setMobileTab] = useState<MobileTradeTab>('order');
  const { positions, openOrders } = useTrading();
  const { t } = useLanguage();

  return (
    <div className="min-h-screen bg-[#0b0c0e] text-white flex flex-col pb-14 lg:pb-0">
      <Navbar activePage={activePage} onNavigate={setActivePage} />

      {activePage === 'trade' && (
        <main className="flex-1 flex flex-col">
          <MarketTickerBar />

          {/* Mobile Sub-Tabs (mobile) */}
          <div className="lg:hidden bg-[#121316] border-b border-[#262930] px-3 flex items-center gap-5 sticky top-12 z-30">
            <button
              onClick={() => setMobileTab('order')}
              className={`py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                mobileTab === 'order'
                  ? 'border-[#00c087] text-white'
                  : 'border-transparent text-[#848e9c]'
              }`}
            >
              {t('mobileTabOrder', { count: positions.length + openOrders.length })}
            </button>
            <button
              onClick={() => setMobileTab('chart')}
              className={`py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                mobileTab === 'chart'
                  ? 'border-[#00c087] text-white'
                  : 'border-transparent text-[#848e9c]'
              }`}
            >
              {t('mobileTabChart')}
            </button>
            <button
              onClick={() => setMobileTab('book')}
              className={`py-2.5 text-xs font-semibold border-b-2 transition-colors cursor-pointer ${
                mobileTab === 'book'
                  ? 'border-[#00c087] text-white'
                  : 'border-transparent text-[#848e9c]'
              }`}
            >
              {t('mobileTabBook')}
            </button>
          </div>

          {/* Mobile Trade Content */}
          <div className="lg:hidden p-2 flex flex-col gap-2 flex-1">
            {mobileTab === 'order' && (
              <>
                <OrderEntryPanel />
                <PositionsPanel onOpenHistoryPage={() => setActivePage('history')} />
              </>
            )}

            {mobileTab === 'chart' && (
              <>
                <div className="h-[430px]">
                  <CandlestickChart />
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1">
                  <button
                    onClick={() => setMobileTab('order')}
                    className="py-2.5 rounded-md bg-[#00c087] text-black font-semibold text-xs cursor-pointer"
                  >
                    {t('openLong')}
                  </button>
                  <button
                    onClick={() => setMobileTab('order')}
                    className="py-2.5 rounded-md bg-[#f6465d] text-white font-semibold text-xs cursor-pointer"
                  >
                    {t('openShort')}
                  </button>
                </div>
              </>
            )}

            {mobileTab === 'book' && (
              <div className="min-h-[480px]">
                <OrderBookPanel />
              </div>
            )}
          </div>

          {/* Desktop Pro Terminal Grid */}
          <div className="hidden lg:flex p-2 flex-col gap-2 flex-1">
            <div className="grid lg:grid-cols-[1fr_260px_300px] xl:grid-cols-[1fr_280px_320px] gap-2">
              <div className="min-h-[460px]">
                <CandlestickChart />
              </div>
              <div className="min-h-[460px]">
                <OrderBookPanel />
              </div>
              <div className="min-h-[460px]">
                <OrderEntryPanel />
              </div>
            </div>

            <PositionsPanel onOpenHistoryPage={() => setActivePage('history')} />
          </div>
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
