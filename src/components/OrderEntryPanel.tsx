import React, { useEffect, useState } from 'react';
import { Info, X } from 'lucide-react';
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

interface Props {
  /** Mobile layout: narrow column, Long/Short stacked vertically, no summary box. */
  compact?: boolean;
}

const SLIDER_MARKS = [0, 25, 50, 75, 100];

export const OrderEntryPanel: React.FC<Props> = ({ compact = false }) => {
  const {
    markets,
    selectedSymbol,
    balance,
    positions,
    orderBook,
    prefillPrice,
    setPrefillPrice,
    placeOrder,
    closePosition,
    depositDemo,
  } = useTrading();
  const { user, openAuthModal } = useAuth();
  const { lang, t } = useLanguage();
  const isVi = lang === 'vi';

  const market = markets[selectedSymbol];

  const [action, setAction] = useState<'open' | 'close'>('open');
  const [marginMode, setMarginMode] = useState<MarginMode>('cross');
  const [leverage, setLeverage] = useState<number>(10);
  const [levModalOpen, setLevModalOpen] = useState(false);
  const [tempLev, setTempLev] = useState<number>(10);

  const [orderType, setOrderType] = useState<OrderType>('limit');
  const [limitPrice, setLimitPrice] = useState<string>('');
  const [sizeUnit, setSizeUnit] = useState<'base' | 'usdt'>('base');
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
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
    sizeUnit === 'base' ? parsedAmount : effectivePrice > 0 ? parsedAmount / effectivePrice : 0;

  const notionalUsdt = sizeInBase * effectivePrice;
  const estMargin = leverage > 0 ? notionalUsdt / leverage : 0;
  const estFee = notionalUsdt * (orderType === 'market' ? 0.0005 : 0.0002);

  const maxNotional = user ? balance * leverage * 0.995 : 0; // leave room for fee
  const maxBase = effectivePrice > 0 ? maxNotional / effectivePrice : 0;

  // Close mode: existing positions on this symbol
  const symbolPositions = positions.filter((p) => p.symbol === selectedSymbol);
  const longSize = symbolPositions.filter((p) => p.side === 'long').reduce((s, p) => s + p.size, 0);
  const shortSize = symbolPositions.filter((p) => p.side === 'short').reduce((s, p) => s + p.size, 0);

  const handleSliderChange = (pct: number) => {
    setSliderPct(pct);
    if (action === 'close') return; // close mode uses the % directly
    if (pct === 0) {
      setAmountInput('');
      return;
    }
    if (sizeUnit === 'usdt') {
      setAmountInput(((maxNotional * pct) / 100).toFixed(2));
    } else {
      setAmountInput(((maxBase * pct) / 100).toFixed(market.qtyDecimals));
    }
  };

  const resetForm = () => {
    setAmountInput('');
    setSliderPct(0);
    setTpInput('');
    setSlInput('');
  };

  const handleOpen = (side: PositionSide) => {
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
    if (ok) resetForm();
  };

  /** Close long/short positions on this symbol at market, by slider % (defaults to 100%). */
  const handleClose = (side: PositionSide) => {
    if (!user) {
      openAuthModal('login');
      return;
    }
    const pct = sliderPct > 0 ? sliderPct : 100;
    symbolPositions.filter((p) => p.side === side).forEach((p) => closePosition(p.id, pct));
    resetForm();
  };

  const estLiqLong = calcLiquidationPrice(effectivePrice, leverage, 'long', marginMode);
  const estLiqShort = calcLiquidationPrice(effectivePrice, leverage, 'short', marginMode);

  const levPresets = [5, 10, 20, 50, 75, 100, 125].filter((l) => l <= market.maxLeverage);

  const bestBid = orderBook.bids[0]?.price;
  const unitLabel = sizeUnit === 'usdt' ? 'USDT' : market.base;
  const fmtMax = (base: number) =>
    sizeUnit === 'usdt'
      ? `${formatUsdt(base * effectivePrice)} USDT`
      : `${formatQty(base, market.qtyDecimals)} ${market.base}`;

  const inputBox =
    'flex items-center bg-[#19191b] border border-[#262930] rounded-md px-3 focus-within:border-[#848e9c]';
  const pad = compact ? 'py-2' : 'py-2.5';

  // ---------- Buttons ----------
  const longLabel = action === 'open' ? (isVi ? 'Mở long' : 'Open long') : isVi ? 'Đóng long' : 'Close long';
  const shortLabel = action === 'open' ? (isVi ? 'Mở short' : 'Open short') : isVi ? 'Đóng short' : 'Close short';
  const maxLong = action === 'open' ? fmtMax(maxBase) : `${formatQty(longSize, market.qtyDecimals)} ${market.base}`;
  const maxShort = action === 'open' ? fmtMax(maxBase) : `${formatQty(shortSize, market.qtyDecimals)} ${market.base}`;
  const onLong = () => (action === 'open' ? handleOpen('long') : handleClose('long'));
  const onShort = () => (action === 'open' ? handleOpen('short') : handleClose('short'));

  const longBtn = (
    <button
      onClick={onLong}
      className={`w-full ${compact ? 'py-3 rounded-lg text-[14px]' : 'py-3 rounded-md text-[13px]'} bg-[#2ebdcf] hover:bg-[#46cfe0] active:scale-[0.99] text-white font-semibold transition-all cursor-pointer`}
    >
      {longLabel}
    </button>
  );
  const shortBtn = (
    <button
      onClick={onShort}
      className={`w-full ${compact ? 'py-3 rounded-lg text-[14px]' : 'py-3 rounded-md text-[13px]'} bg-[#f0466e] hover:bg-[#ff5c84] active:scale-[0.99] text-white font-semibold transition-all cursor-pointer`}
    >
      {shortLabel}
    </button>
  );
  const maxRow = (val: string) => (
    <div className="flex justify-between text-[11px]">
      <span className={compact ? 'text-white' : 'text-[#848e9c]'}>{isVi ? 'Tối đa' : 'Max'}{compact ? ':' : ''}</span>
      <span className={`font-mono-num ${compact ? 'text-white' : 'text-[#d1d4dc]'}`}>{user ? val : `0.0000 ${market.base}`}</span>
    </div>
  );

  return (
    <div
      className={`${
        compact ? '' : 'bg-[#101011] p-3.5'
      } flex flex-col gap-2.5 relative`}
    >
      {/* Margin mode / leverage */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          onClick={() => setMarginMode((m) => (m === 'cross' ? 'isolated' : 'cross'))}
          className={`${compact ? 'py-1 text-[11px]' : 'py-1.5 text-xs'} rounded bg-[#232326] hover:bg-[#2b303a] font-semibold text-white cursor-pointer`}
          title={isVi ? 'Nhấn để đổi Chéo / Cô lập' : 'Toggle cross / isolated'}
        >
          {marginMode === 'cross' ? 'Cross' : 'Isolated'}
        </button>
        <button
          onClick={() => {
            setTempLev(leverage);
            setLevModalOpen(true);
          }}
          className={`${compact ? 'py-1 text-[11px]' : 'py-1.5 text-xs'} rounded bg-[#232326] hover:bg-[#2b303a] font-semibold text-white font-mono-num cursor-pointer`}
        >
          {leverage}x
        </button>
      </div>

      {/* Open / Close */}
      <div className={`grid grid-cols-2 bg-[#19191b] rounded-md p-0.5 ${compact ? 'text-[13px]' : 'text-xs'}`}>
        {(['open', 'close'] as const).map((a) => (
          <button
            key={a}
            onClick={() => {
              setAction(a);
              resetForm();
            }}
            className={`${compact ? 'py-2' : 'py-1.5'} rounded font-semibold transition-colors cursor-pointer ${
              action === a ? 'bg-[#303034] text-white' : 'text-[#848e9c] hover:text-white'
            }`}
          >
            {a === 'open' ? (isVi ? 'Mở' : 'Open') : isVi ? 'Đóng' : 'Close'}
          </button>
        ))}
      </div>

      {/* Order type */}
      {compact ? (
        <div className={`${inputBox} py-2`}>
          <Info className="w-4 h-4 text-[#19191b] fill-white mr-2 shrink-0" />
          <select
            value={action === 'close' ? 'market' : orderType}
            disabled={action === 'close'}
            onChange={(e) => setOrderType(e.target.value as OrderType)}
            className="bg-transparent text-[13px] font-medium text-white outline-none flex-1 cursor-pointer"
          >
            <option value="limit" className="bg-[#19191b]">{isVi ? 'Lệnh giới hạn' : 'Limit order'}</option>
            <option value="market" className="bg-[#19191b]">{isVi ? 'Lệnh thị trường' : 'Market order'}</option>
          </select>
        </div>
      ) : (
        <div className="flex items-center gap-4 border-b border-[#262930]">
          {(['limit', 'market'] as OrderType[]).map((ot) => {
            const active = (action === 'close' ? 'market' : orderType) === ot;
            return (
              <button
                key={ot}
                disabled={action === 'close' && ot === 'limit'}
                onClick={() => setOrderType(ot)}
                className={`pb-2 text-xs font-semibold border-b-2 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
                  active ? 'border-white text-white' : 'border-transparent text-[#848e9c] hover:text-white'
                }`}
              >
                {ot === 'limit' ? (isVi ? 'Giới hạn' : 'Limit') : isVi ? 'Thị trường' : 'Market'}
              </button>
            );
          })}
        </div>
      )}

      {/* Available (desktop shows above inputs) */}
      {!compact && (
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-[#848e9c]">{t('available')}</span>
          <span className="font-mono-num text-white">{user ? `${formatUsdt(balance)} USDT` : '-- USDT'}</span>
        </div>
      )}

      {action === 'open' ? (
        <>
          {/* Price */}
          <div className="flex gap-1.5">
            <div
              className={`${inputBox} ${compact ? 'h-11 flex-col !items-stretch justify-center' : pad} flex-1 min-w-0 ${
                orderType === 'market' ? 'opacity-60' : ''
              }`}
            >
              {orderType === 'market' ? (
                <span className="text-xs text-[#848e9c] flex-1 truncate">
                  {isVi ? 'Giá thị trường' : 'Market price'}
                </span>
              ) : (
                <>
                  <span className={`text-[#848e9c] ${compact ? 'text-[10px] leading-none' : 'text-[11px] mr-2'}`}>
                    {isVi ? 'Giá' : 'Price'}
                  </span>
                  <input
                    type="number"
                    step="any"
                    value={limitPrice}
                    onChange={(e) => setLimitPrice(e.target.value)}
                    className={`bg-transparent font-mono-num text-white outline-none w-full min-w-0 ${
                      compact ? 'text-[14px] leading-tight' : 'text-xs flex-1'
                    }`}
                    placeholder={isVi ? 'Giá' : 'Price'}
                  />
                </>
              )}
            </div>
            <button
              onClick={() => {
                setOrderType('limit');
                setLimitPrice((bestBid ?? market.lastPrice).toFixed(market.priceDecimals));
              }}
              className={`${compact ? 'px-3.5 h-11 text-[13px]' : `px-2.5 ${pad} text-[11px]`} rounded-md bg-[#19191b] border border-[#262930] hover:border-[#848e9c] font-semibold text-white cursor-pointer`}
              title={isVi ? 'Điền giá tốt nhất trong sổ lệnh' : 'Fill best bid/offer'}
            >
              BBO
            </button>
          </div>

          {/* Size */}
          <div className={`${inputBox} ${compact ? 'h-11' : pad}`}>
            <input
              type="number"
              step="any"
              min="0"
              value={amountInput}
              onChange={(e) => {
                setAmountInput(e.target.value);
                setSliderPct(0);
              }}
              className={`bg-transparent font-mono-num text-white outline-none flex-1 w-full min-w-0 ${compact ? 'text-[14px]' : 'text-xs'}`}
              placeholder={isVi ? 'Số lượng' : 'Amount'}
            />
            <button
              onClick={() => {
                setSizeUnit((u) => (u === 'usdt' ? 'base' : 'usdt'));
                setAmountInput('');
                setSliderPct(0);
              }}
              className={`${compact ? 'text-[13px]' : 'text-[11px]'} font-semibold text-white ml-2 cursor-pointer whitespace-nowrap`}
              title={isVi ? 'Đổi đơn vị' : 'Switch unit'}
            >
              {unitLabel} ▾
            </button>
          </div>
        </>
      ) : (
        <div className="text-[11px] text-[#848e9c] bg-[#19191b] border border-[#262930] rounded-md px-3 py-2">
          {isVi
            ? `Đóng theo giá thị trường: ${sliderPct > 0 ? sliderPct : 100}% vị thế`
            : `Market close: ${sliderPct > 0 ? sliderPct : 100}% of position`}
        </div>
      )}

      {/* Slider with marks */}
      <div className="px-1">
        <div className="relative h-4 flex items-center">
          <div className="absolute left-0 right-0 h-[2px] bg-[#2b303a]" />
          <div className={`absolute left-0 h-[2px] ${compact ? 'bg-white' : 'bg-[#2ebdcf]'}`} style={{ width: `${sliderPct}%` }} />
          {SLIDER_MARKS.map((m) => (
            <button
              key={m}
              onClick={() => handleSliderChange(m)}
              className={
                compact
                  ? `absolute w-1 h-1 -ml-0.5 rounded-full cursor-pointer ${sliderPct >= m ? 'bg-white' : 'bg-[#5e6673]'}`
                  : `absolute w-2.5 h-2.5 -ml-[5px] rotate-45 border cursor-pointer ${
                      sliderPct >= m ? 'bg-[#2ebdcf] border-[#2ebdcf]' : 'bg-[#101011] border-[#5e6673]'
                    }`
              }
              style={{ left: `${m}%` }}
              title={`${m}%`}
            />
          ))}
          {compact && (
            <div
              className="absolute w-3 h-3 -ml-1.5 rounded-full bg-white pointer-events-none"
              style={{ left: `${sliderPct}%` }}
            />
          )}
          <input
            type="range"
            min={0}
            max={100}
            step={1}
            value={sliderPct}
            onChange={(e) => handleSliderChange(Number(e.target.value))}
            className="absolute inset-0 w-full opacity-0 cursor-pointer"
          />
        </div>
        {sliderPct > 0 && (
          <div className={`text-right text-[10px] font-mono-num ${compact ? 'text-white' : 'text-[#2ebdcf]'}`}>{sliderPct}%</div>
        )}
      </div>

      {/* Cost (desktop) */}
      {action === 'open' && (
        <div className="flex justify-between text-[11px]">
          <span className="text-[#848e9c]">{isVi ? 'Chi phí' : 'Cost'}</span>
          <span className="font-mono-num text-[#2ebdcf]">
            {formatUsdt(estMargin + estFee)}
            <span className="text-[#848e9c]">/</span>
            <span className="text-[#f0466e]">{formatUsdt(estMargin + estFee)}</span>
            <span className="text-[#848e9c]"> USDT</span>
          </span>
        </div>
      )}

      {/* TP / SL */}
      {action === 'open' && (
        <div className="flex flex-col gap-2">
          <label className="flex items-center gap-2 text-xs text-[#d1d4dc] cursor-pointer select-none">
            <input
              type="checkbox"
              checked={enableTpSl}
              onChange={(e) => setEnableTpSl(e.target.checked)}
              className="accent-[#2ebdcf] rounded cursor-pointer"
            />
            <span>{isVi ? 'Chốt lời/Cắt lỗ' : 'TP/SL'}</span>
          </label>
          {enableTpSl && (
            <div className={`grid ${compact ? 'grid-cols-1' : 'grid-cols-2'} gap-1.5`}>
              <input
                type="number"
                step="any"
                value={tpInput}
                onChange={(e) => setTpInput(e.target.value)}
                placeholder={isVi ? 'Giá chốt lời' : 'TP price'}
                className="bg-[#19191b] border border-[#262930] rounded-md px-2.5 py-1.5 text-xs font-mono-num text-[#2ebdcf] outline-none"
              />
              <input
                type="number"
                step="any"
                value={slInput}
                onChange={(e) => setSlInput(e.target.value)}
                placeholder={isVi ? 'Giá cắt lỗ' : 'SL price'}
                className="bg-[#19191b] border border-[#262930] rounded-md px-2.5 py-1.5 text-xs font-mono-num text-[#f0466e] outline-none"
              />
            </div>
          )}
        </div>
      )}

      {/* Available (mobile shows above buttons) */}
      {compact && (
        <div className="flex items-center justify-between text-[11px] pt-1">
          <span className="text-white">{t('available')}</span>
          <span className="flex items-center gap-1 font-mono-num text-white">
            {user ? formatUsdt(balance) : '0.00'} USDT
            <button
              onClick={() => (user ? depositDemo(10000) : openAuthModal('login'))}
              title={isVi ? 'Nạp 10.000 USDT demo' : 'Deposit 10,000 demo USDT'}
              className="w-3.5 h-3.5 rounded-sm bg-white text-black text-[11px] leading-none font-bold flex items-center justify-center cursor-pointer"
            >
              +
            </button>
          </span>
        </div>
      )}

      {/* Buttons */}
      {compact ? (
        <div className="flex flex-col gap-1.5">
          {maxRow(maxLong)}
          {longBtn}
          <div className="h-1" />
          {maxRow(maxShort)}
          {shortBtn}
        </div>
      ) : !user ? (
          <div className="flex flex-col gap-2 pt-1">
            <button
              onClick={() => openAuthModal('register')}
              className="py-3 rounded-md bg-white hover:bg-neutral-200 text-black font-semibold text-[13px] cursor-pointer"
            >
              {isVi ? 'Đăng ký' : 'Sign up'}
            </button>
            <button
              onClick={() => openAuthModal('login')}
              className="py-3 rounded-md bg-[#232326] hover:bg-[#2b303a] text-white font-semibold text-[13px] cursor-pointer"
            >
              {isVi ? 'Đăng nhập' : 'Log in'}
            </button>
          </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          <div className="flex flex-col gap-1.5">
            {longBtn}
            {maxRow(maxLong)}
          </div>
          <div className="flex flex-col gap-1.5">
            {shortBtn}
            {maxRow(maxShort)}
          </div>
        </div>
      )}

      {/* Order summary (desktop) */}
      {!compact && action === 'open' && (
        <div className="flex flex-col gap-1 text-[11px] pt-1 border-t border-[#262930]">
          <div className="flex justify-between">
            <span className="text-[#848e9c]">{t('orderValue')}</span>
            <span className="font-mono-num text-white">{formatUsdt(notionalUsdt)} USDT</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#848e9c]">{t('marginRequired')}</span>
            <span className="font-mono-num text-white">{formatUsdt(estMargin)} USDT</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#848e9c]">{t('estFee')}</span>
            <span className="font-mono-num text-[#848e9c]">{formatUsdt(estFee)} USDT</span>
          </div>
          <div className="flex justify-between">
            <span className="text-[#848e9c]">{t('estLiq')}</span>
            <span className="font-mono-num">
              <span className="text-[#2ebdcf]">{formatPrice(estLiqLong, market.priceDecimals)}</span>
              <span className="text-[#5e6673] mx-1">/</span>
              <span className="text-[#f0466e]">{formatPrice(estLiqShort, market.priceDecimals)}</span>
            </span>
          </div>
        </div>
      )}

      {/* Leverage Modal */}
      {levModalOpen && (
        <div className="fixed inset-0 bg-black/70 z-50 flex items-center justify-center p-4">
          <div className="bg-[#19191b] border border-[#2b303a] rounded-xl w-full max-w-sm p-4 shadow-2xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-sm font-semibold text-white">
                {t('adjustLeverageTitle', { symbol: market.symbol })}
              </h3>
              <button onClick={() => setLevModalOpen(false)} className="text-[#848e9c] hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center justify-center gap-4 mb-4">
              <button
                onClick={() => setTempLev((v) => Math.max(1, v - 1))}
                className="w-9 h-9 rounded-md bg-[#232326] hover:bg-[#2b303a] text-white font-bold cursor-pointer"
              >
                -
              </button>
              <div className="text-2xl font-bold font-mono-num text-[#2ebdcf] min-w-[80px] text-center">{tempLev}x</div>
              <button
                onClick={() => setTempLev((v) => Math.min(market.maxLeverage, v + 1))}
                className="w-9 h-9 rounded-md bg-[#232326] hover:bg-[#2b303a] text-white font-bold cursor-pointer"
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
                    tempLev === preset ? 'bg-[#2ebdcf] text-white font-semibold' : 'bg-[#232326] text-[#d1d4dc] hover:bg-[#2b303a]'
                  }`}
                >
                  {preset}x
                </button>
              ))}
            </div>

            <p className="text-[11px] text-[#848e9c] mb-4">{t('leverageWarning')}</p>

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
