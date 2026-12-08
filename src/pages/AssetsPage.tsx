import React from 'react';
import { PlusCircle, RotateCcw, Wallet } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { useTrading } from '../context/TradingContext';
import { formatUsdt } from '../utils/format';

export const AssetsPage: React.FC = () => {
  const {
    balance,
    totalMarginUsed,
    totalUnrealizedPnl,
    equity,
    depositDemo,
    resetDemoAccount,
  } = useTrading();
  const { t } = useLanguage();

  return (
    <div className="max-w-4xl mx-auto px-4 py-6 flex flex-col gap-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-lg font-bold text-white">
            {t('assetsTitle')}
          </h1>
          <p className="text-xs text-[#848e9c]">
            {t('assetsSubtitle')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => depositDemo(10000)}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#00c087] hover:bg-[#00d696] text-black font-semibold text-xs cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            <span>{t('deposit10k')}</span>
          </button>
          <button
            onClick={resetDemoAccount}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#181a1f] hover:bg-[#20232a] border border-[#262930] text-[#d1d4dc] text-xs font-medium cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t('resetAccount')}</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#121316] border border-[#262930] rounded-xl p-5">
          <div className="flex items-center gap-2 text-xs text-[#848e9c] mb-2">
            <Wallet className="w-4 h-4 text-[#00c087]" />
            <span>{t('totalEquityCard')}</span>
          </div>
          <div className="text-2xl font-bold font-mono-num text-white">
            {formatUsdt(equity)} USDT
          </div>
        </div>

        <div className="bg-[#121316] border border-[#262930] rounded-xl p-5">
          <div className="text-xs text-[#848e9c] mb-2">{t('availableBalanceCard')}</div>
          <div className="text-2xl font-bold font-mono-num text-white">
            {formatUsdt(balance)} USDT
          </div>
        </div>

        <div className="bg-[#121316] border border-[#262930] rounded-xl p-5">
          <div className="text-xs text-[#848e9c] mb-2">
            {t('usedMarginCard')}
          </div>
          <div className="text-xl font-bold font-mono-num text-white">
            {formatUsdt(totalMarginUsed)} USDT
          </div>
          <div
            className={`text-xs font-mono-num mt-1 ${
              totalUnrealizedPnl >= 0 ? 'text-[#00c087]' : 'text-[#f6465d]'
            }`}
          >
            {t('unrealizedPnlLabel')} {formatUsdt(totalUnrealizedPnl, true)} USDT
          </div>
        </div>
      </div>
    </div>
  );
};
