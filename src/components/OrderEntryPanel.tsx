import React, { useEffect, useState } from 'react';
import { SlidersHorizontal, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { useTrading } from '../context/TradingContext';
import type { MarginMode, OrderType, PositionSide } from '../types/trading';
import {
  calcLiquidationPrice,
  formatPrice,
  formatQty,
  formatUsdt,
} from '../utils/format';

export const OrderEntryPanel: React.FC = () => {
  const {
    markets,
    selectedSymbol,
    balance,
    prefillPrice,
    setPrefillPrice,
    placeOrder,
  } = useTrading();
  const { user, openAuthModal } = useAuth();
  const { lang, t } = useLanguage();

  const market = markets[selectedSymbol];

  const [marginMode, setMarginMode] = useState<MarginMode>('isolated');
  const [leverage, setLeverage] = useState<number>(20);
  const [levModalOpen, setLevModalOpen] = useState(false);
  const [tempLev, setTempLev] = useState<number>(20);

  const [orderType, setOrderType] = useState<OrderType>('market');
  const [limitPrice, setLimitPrice] = useState<string>('');
  const [sizeUnit, setSizeUnit] = useState<'base' | 'usdt'>('usdt');
  const [amountInput, setAmountInput] = useState<string>('');
  const [sliderPct, setSliderPct] = useState<number>(0);

  const [enableTpSl, setEnableTpSl] = useState(false);
  const [tpInput, setTpInput] = useState('');
  const [slInput, setSlInput] = useState('');

  // Clamp leverage when switching to a pair with lower maxLeverage
  useEffect(() => {
    if (leverage > market.maxLeverage) {
      setLeverage(market.maxLeverage);
    }
    setLimitPrice(market.lastPrice.toFixed(market.priceDecimals));
    setAmountInput('');
    setSliderPct(0);
    setTpInput('');
    setSlInput('');
  }, [selectedSymbol, market.maxLeverage]);

  // Autofill price when clicking Order Book
  useEffect(() => {
    if (prefillPrice !== null) {
      setOrderType('limit');
      setLimitPrice(prefillPrice.toFixed(market.priceDecimals));
      setPrefillPrice(null);
    }
  }, [prefillPrice, market.priceDecimals, setPrefillPrice]);

  const effectivePrice =
    orderType === 'market'
      ? market.lastPrice
      : Math.max(0, parseFloat(limitPrice) || market.lastPrice);

  const parsedAmount = Math.max(0, parseFloat(amountInput) || 0);
  const sizeInBase =
    sizeUnit === 'base'
      ? parsedAmount
      : effectivePrice > 0
      ? parsedAmount / effectivePrice
      : 0;

  const notionalUsdt = sizeInBase * effectivePrice;
  const estMargin = leverage > 0 ? notionalUsdt / leverage : 0;
  const estFee = notionalUsdt * (orderType === 'market' ? 0.0005 : 0.0002);

  const maxNotional = balance * leverage * 0.995; // leave room for fee
  const maxBase = effectivePrice > 0 ? maxNotional / effectivePrice : 0;

  const handleSliderChange = (pct: number) => {
    setSliderPct(pct);
    if (pct === 0) {
      setAmountInput('');
      return;
    }
    if (sizeUnit === 'usdt') {
      const val = (maxNotional * pct) / 100;
      setAmountInput(val.toFixed(2));
    } else {
      const val = (maxBase * pct) / 100;
      setAmountInput(val.toFixed(market.qtyDecimals));
    }
  };

  const handleSubmit = (side: PositionSide) => {
    if (!user) {
      openAuthModal('login');
      return;
    }
    const tp = enableTpSl && tpInput ? parseFloat(tpInput) : undefined;
    const sl = enableTpSl && slInput ? parseFloat(slInput) : undefined;

    const ok = placeOrder({
      symbol: selectedSymbol,
      side,
      orderType,
      marginMode,
      leverage,
      price: orderType === 'limit' ? effectivePrice : undefined,
      size: Number(sizeInBase.toFixed(Math.max(4, market.qtyDecimals))),
      takeProfit: tp && tp > 0 ? tp : undefined,
      stopLoss: sl && sl > 0 ? sl : undefined,
    });

    if (ok) {
      setAmountInput('');
      setSliderPct(0);
      setTpInput('');
      setSlInput('');
    }
  };

  const estLiqLong = calcLiquidationPrice(
    effectivePrice,
    leverage,
    'long',
    marginMode
  );
  const estLiqShort = calcLiquidationPrice(
    effectivePrice,
    leverage,
    'short',
    marginMode
  );

  const levPresets = [5, 10, 20, 50, 75, 100, 125].filter(
    (l) => l <= market.maxLeverage
  );

  return (
    <div className="bg-[#121316] border border-[#262930] rounded-lg p-3.5 flex flex-col gap-3.5 h-full relative">
      {/* Margin Mode & Leverage */}
      <div className="grid grid-cols-2 gap-2">
        <div className="flex bg-[#181a1f] border border-[#262930] rounded-md p-0.5 text-xs">
          <button
            onClick={() => setMarginMode('isolated')}
            className={`flex-1 py-1.5 rounded font-medium transition-colors cursor-pointer ${
              marginMode === 'isolated'
                ? 'bg-[#262930] text-white'
                : 'text-[#848e9c] hover:text-white'
            }`}
          >
            {t('isolated')}
          </button>
          <button
            onClick={() => setMarginMode('cross')}
            className={`flex-1 py-1.5 rounded font-medium transition-colors cursor-pointer ${
              marginMode === 'cross'
                ? 'bg-[#262930] text-white'
                : 'text-[#848e9c] hover:text-white'
            }`}
          >
            {t('cross')}
          </button>
        </div>

        <button
          onClick={() => {
            setTempLev(leverage);
            setLevModalOpen(true);
          }}
          className="flex items-center justify-between px-3 py-1.5 bg-[#181a1f] hover:bg-[#20232a] border border-[#262930] rounded-md text-xs font-semibold text-white transition-colors cursor-pointer"
        >
          <span className="text-[#848e9c] font-normal">{t('leverage')}</span>
          <span className="flex items-center gap-1 font-mono-num text-[#00c087]">
            {leverage}x
            <SlidersHorizontal className="w-3 h-3 text-[#848e9c]" />
          </span>
        </button>
      </div>

      {/* Order Type Tabs */}
      <div className="flex items-center gap-4 border-b border-[#262930]">
        <button
          onClick={() => setOrderType('limit')}
          className={`pb-2 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
            orderType === 'limit'
              ? 'border-white text-white'
              : 'border-transparent text-[#848e9c] hover:text-white'
          }`}
        >
          {t('limitOrder')}
        </button>
        <button
          onClick={() => setOrderType('market')}
          className={`pb-2 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
            orderType === 'market'
              ? 'border-white text-white'
              : 'border-transparent text-[#848e9c] hover:text-white'
          }`}
        >
          {t('marketOrder')}
        </button>
      </div>

      {/* Available Balance */}
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#848e9c]">{t('available')}</span>
        <span className="font-mono-num font-medium text-white">
          {user ? `${formatUsdt(balance)} USDT` : '-- USDT'}
        </span>
      </div>

      {/* Price Input */}
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between text-[11px] text-[#848e9c]">
          <span>{t('orderPriceLabel')}</span>
          {orderType === 'limit' && (
            <button
              onClick={() =>
                setLimitPrice(market.lastPrice.toFixed(market.priceDecimals))
              }
              className="text-[#00c087] hover:underline cursor-pointer"
            >
              {t('lastPriceBtn')}
            </button>
          )}
        </div>
        <div
          className={`flex items-center bg-[#181a1f] border border-[#262930] rounded-md px-3 py-2 focus-within:border-[#848e9c] ${
            orderType === 'market' ? 'opacity-60' : ''
          }`}
        >
          {orderType === 'market' ? (
            <span className="text-xs text-[#848e9c] flex-1">
              {t('bestMarketPrice', { price: formatPrice(market.lastPrice, market.priceDecimals) })}
            </span>
          ) : (
            <input
              type="number"
              step="any"
              value={limitPrice}
              onChange={(e) => setLimitPrice(e.target.value)}
              className="bg-transparent text-xs font-mono-num text-white outline-none flex-1 w-full"
              placeholder="0.00"
            />
          )}
          <span className="text-[11px] text-[#848e9c] ml-2">USDT</span>
        </div>
      </div>

      {/* Size Input */}
      <div className="flex flex-col gap-1.5">
        <div className="flex items-center justify-between text-[11px] text-[#848e9c]">
          <span>{t('amountLabel')}</span>
          <div className="flex items-center gap-1 bg-[#181a1f] rounded p-0.5 border border-[#262930]">
            <button
              onClick={() => {
                setSizeUnit('usdt');
                setAmountInput('');
                setSliderPct(0);
              }}
              className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${
                sizeUnit === 'usdt'
                  ? 'bg-[#262930] text-white'
                  : 'text-[#848e9c]'
              }`}
            >
              USDT
            </button>
            <button
              onClick={() => {
                setSizeUnit('base');
                setAmountInput('');
                setSliderPct(0);
              }}
              className={`px-1.5 py-0.5 rounded text-[10px] cursor-pointer ${
                sizeUnit === 'base'
                  ? 'bg-[#262930] text-white'
                  : 'text-[#848e9c]'
              }`}
            >
              {market.base}
            </button>
          </div>
        </div>

        <div className="flex items-center bg-[#181a1f] border border-[#262930] rounded-md px-3 py-2 focus-within:border-[#848e9c]">
          <input
            type="number"
            step="any"
            min="0"
            value={amountInput}
            onChange={(e) => {
              setAmountInput(e.target.value);
              setSliderPct(0);
            }}
            className="bg-transparent text-xs font-mono-num text-white outline-none flex-1 w-full"
            placeholder={sizeUnit === 'usdt' ? 'VD: 1000 USDT' : `VD: 0.1 ${market.base}`}
          />
          <span className="text-[11px] text-[#848e9c] ml-2">
            {sizeUnit === 'usdt' ? 'USDT' : market.base}
          </span>
        </div>

        {/* Percentage Slider */}
        <div className="pt-1">
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={sliderPct}
            onChange={(e) => handleSliderChange(Number(e.target.value))}
            className="w-full okx-slider"
          />
          <div className="flex justify-between text-[10px] text-[#848e9c] mt-1 font-mono-num">
            {[0, 25, 50, 75, 100].map((pct) => (
              <button
                key={pct}
                onClick={() => handleSliderChange(pct)}
                className={`hover:text-white cursor-pointer ${
                  sliderPct === pct ? 'text-[#00c087] font-semibold' : ''
                }`}
              >
                {pct}%
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* TP / SL Toggle */}
      <div className="flex flex-col gap-2">
        <label className="flex items-center gap-2 text-xs text-[#d1d4dc] cursor-pointer select-none">
          <input
            type="checkbox"
            checked={enableTpSl}
            onChange={(e) => setEnableTpSl(e.target.checked)}
            className="accent-[#00c087] rounded cursor-pointer"
          />
          <span>{t('tpSlToggle')}</span>
        </label>

        {enableTpSl && (
          <div className="grid grid-cols-2 gap-2">
            <div className="bg-[#181a1f] border border-[#262930] rounded-md px-2.5 py-1.5">
              <div className="text-[10px] text-[#848e9c]">{t('tpShort')}</div>
              <input
                type="number"
                step="any"
                value={tpInput}
                onChange={(e) => setTpInput(e.target.value)}
                placeholder={t('tpPricePlaceholder')}
                className="bg-transparent text-xs font-mono-num text-[#00c087] outline-none w-full mt-0.5"
              />
            </div>
            <div className="bg-[#181a1f] border border-[#262930] rounded-md px-2.5 py-1.5">
              <div className="text-[10px] text-[#848e9c]">{t('slShort')}</div>
              <input
                type="number"
                step="any"
                value={slInput}
                onChange={(e) => setSlInput(e.target.value)}
                placeholder={t('slPricePlaceholder')}
                className="bg-transparent text-xs font-mono-num text-[#f6465d] outline-none w-full mt-0.5"
              />
            </div>
          </div>
        )}
      </div>

      {/* Order Summary Info */}
      <div className="bg-[#181a1f] border border-[#262930] rounded-md p-2.5 flex flex-col gap-1.5 text-[11px]">
        <div className="flex justify-between">
          <span className="text-[#848e9c]">{t('orderValue')}</span>
          <span className="font-mono-num text-white">
            {formatUsdt(notionalUsdt)} USDT ({formatQty(sizeInBase, market.qtyDecimals)}{' '}
            {market.base})
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#848e9c]">{t('marginRequired')}</span>
          <span className="font-mono-num text-white font-medium">
            {formatUsdt(estMargin)} USDT
          </span>
        </div>
        <div className="flex justify-between">
          <span className="text-[#848e9c]">{t('estFee')}</span>
          <span className="font-mono-num text-[#848e9c]">
            {formatUsdt(estFee)} USDT
          </span>
        </div>
        <div className="flex justify-between pt-1 border-t border-[#262930]/80">
          <span className="text-[#848e9c]">{t('estLiq')}</span>
          <span className="font-mono-num">
            <span className="text-[#00c087]">
              {formatPrice(estLiqLong, market.priceDecimals)}
            </span>
            <span className="text-[#5e6673] mx-1">/</span>
            <span className="text-[#f6465d]">
              {formatPrice(estLiqShort, market.priceDecimals)}
            </span>
          </span>
        </div>
      </div>

      {/* Long & Short Action Buttons */}
      {user ? (
        <div className="grid grid-cols-2 gap-2.5 mt-auto pt-1">
          <button
            onClick={() => handleSubmit('long')}
            className="py-2.5 px-3 rounded-md bg-[#00c087] hover:bg-[#00d696] active:scale-[0.99] text-black font-semibold text-xs transition-all cursor-pointer shadow-lg shadow-[#00c087]/10"
          >
            {t('openLong')}
          </button>
          <button
            onClick={() => handleSubmit('short')}
            className="py-2.5 px-3 rounded-md bg-[#f6465d] hover:bg-[#ff5970] active:scale-[0.99] text-white font-semibold text-xs transition-all cursor-pointer shadow-lg shadow-[#f6465d]/10"
          >
            {t('openShort')}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2.5 mt-auto pt-1">
          <button
            onClick={() => openAuthModal('login')}
            className="py-2.5 px-3 rounded-md bg-[#00c087] hover:bg-[#00d696] text-black font-semibold text-xs transition-all cursor-pointer"
          >
            {lang === 'vi' ? 'Đăng nhập' : 'Log in'}
          </button>
          <button
            onClick={() => openAuthModal('register')}
            className="py-2.5 px-3 rounded-md bg-[#20232a] hover:bg-[#2b303a] text-white font-semibold text-xs transition-all cursor-pointer border border-[#2b303a]"
          >
            {lang === 'vi' ? 'Đăng ký' : 'Sign up'}
          </button>
        </div>
      )}

      {/* Leverage Modal */}
      {levModalOpen && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <div className="bg-[#181a1f] border border-[#2b303a] rounded-xl w-full max-w-sm p-4 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-white">
                {t('adjustLeverageTitle', { symbol: market.symbol })}
              </h3>
              <button
                onClick={() => setLevModalOpen(false)}
                className="text-[#848e9c] hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-center gap-4 mb-4">
              <button
                onClick={() => setTempLev((v) => Math.max(1, v - 1))}
                className="w-9 h-9 rounded-md bg-[#20232a] hover:bg-[#2b303a] text-white font-bold cursor-pointer"
              >
                -
              </button>
              <div className="text-2xl font-bold font-mono-num text-[#00c087] min-w-[80px] text-center">
                {tempLev}x
              </div>
              <button
                onClick={() =>
                  setTempLev((v) => Math.min(market.maxLeverage, v + 1))
                }
                className="w-9 h-9 rounded-md bg-[#20232a] hover:bg-[#2b303a] text-white font-bold cursor-pointer"
              >
                +
              </button>
            </div>

            <input
              type="range"
              min={1}
              max={market.maxLeverage}
              value={tempLev}
              onChange={(e) => setTempLev(Number(e.target.value))}
              className="w-full okx-slider mb-3"
            />

            <div className="flex flex-wrap gap-1.5 mb-4">
              {levPresets.map((preset) => (
                <button
                  key={preset}
                  onClick={() => setTempLev(preset)}
                  className={`px-2.5 py-1 rounded text-xs font-mono-num cursor-pointer ${
                    tempLev === preset
                      ? 'bg-[#00c087] text-black font-semibold'
                      : 'bg-[#20232a] text-[#d1d4dc] hover:bg-[#2b303a]'
                  }`}
                >
                  {preset}x
                </button>
              ))}
            </div>

            <p className="text-[11px] text-[#848e9c] mb-4">
              {t('leverageWarning')}
            </p>

            <button
              onClick={() => {
                setLeverage(tempLev);
                setLevModalOpen(false);
              }}
              className="w-full py-2.5 rounded-md bg-white hover:bg-neutral-200 text-black font-semibold text-xs cursor-pointer"
            >
              {t('confirmLev', { lev: tempLev })}
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
