import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CandlestickSeries,
  ColorType,
  createChart,
  createSeriesMarkers,
  CrosshairMode,
  type ISeriesMarkersPluginApi,
  type SeriesMarker,
  type Time,
  HistogramSeries,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  LineSeries,
  LineStyle,
  PriceScaleMode,
  type UTCTimestamp,
} from 'lightweight-charts';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useTrading } from '../context/TradingContext';
import type { Candle, Timeframe } from '../types/trading';
import { SlidersHorizontal } from 'lucide-react';
import { fmtNum, formatCompactUsdt, formatPrice } from '../utils/format';
import { ContractInfoList, MarketTradesList } from './MarketInfoPanels';

const TIMEFRAMES: Timeframe[] = ['1m', '5m', '15m', '1H', '4H', '1D'];

const TF_SECONDS: Record<Timeframe, number> = {
  '1m': 60,
  '5m': 300,
  '15m': 900,
  '1H': 3600,
  '4H': 14400,
  '1D': 86400,
};

function compactPnl(v: number): string {
  const sign = v >= 0 ? '+' : '-';
  const a = Math.abs(v);
  return sign + (a >= 1000 ? `${(a / 1000).toFixed(1)}K` : a.toFixed(a >= 100 ? 0 : 2));
}

type IndicatorKey = 'MA' | 'EMA' | 'BOLL';

function calcSMA(candles: Candle[], period: number) {
  const res: { time: UTCTimestamp; value: number }[] = [];
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += candles[i].close;
    if (i >= period) sum -= candles[i - period].close;
    if (i >= period - 1) {
      res.push({
        time: candles[i].time as UTCTimestamp,
        value: sum / period,
      });
    }
  }
  return res;
}

function calcEMA(candles: Candle[], period: number) {
  if (candles.length < period) return [];
  const res: { time: UTCTimestamp; value: number }[] = [];
  const k = 2 / (period + 1);
  let ema =
    candles.slice(0, period).reduce((s, c) => s + c.close, 0) / period;
  res.push({ time: candles[period - 1].time as UTCTimestamp, value: ema });
  for (let i = period; i < candles.length; i++) {
    ema = candles[i].close * k + ema * (1 - k);
    res.push({ time: candles[i].time as UTCTimestamp, value: ema });
  }
  return res;
}

function calcBOLL(candles: Candle[], period = 20, mult = 2) {
  const upper: { time: UTCTimestamp; value: number }[] = [];
  const mid: { time: UTCTimestamp; value: number }[] = [];
  const lower: { time: UTCTimestamp; value: number }[] = [];

  for (let i = period - 1; i < candles.length; i++) {
    const slice = candles.slice(i - period + 1, i + 1);
    const mean = slice.reduce((s, c) => s + c.close, 0) / period;
    const variance =
      slice.reduce((s, c) => s + Math.pow(c.close - mean, 2), 0) / period;
    const std = Math.sqrt(variance);
    const t = candles[i].time as UTCTimestamp;
    mid.push({ time: t, value: mean });
    upper.push({ time: t, value: mean + mult * std });
    lower.push({ time: t, value: mean - mult * std });
  }
  return { upper, mid, lower };
}

const TF_SHORT_VI: Record<Timeframe, string> = {
  '1m': '1ph',
  '5m': '5ph',
  '15m': '15ph',
  '1H': '1h',
  '4H': '4h',
  '1D': '1ng',
};

function candleDate(sec: number): string {
  const d = new Date(sec * 1000);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${p(d.getMonth() + 1)}/${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`;
}


/** `mobile` renders the compact phone toolbar, overlay legend and scale footer. */
export const CandlestickChart: React.FC<{ mobile?: boolean }> = ({ mobile = false }) => {
  const {
    markets,
    selectedSymbol,
    timeframe,
    setTimeframe,
    candles,
    positions,
    positionHistory,
  } = useTrading();
  const { lang } = useLanguage();
  const isVi = lang === 'vi';
  const { theme } = useTheme();
  const [scaleMode, setScaleMode] = useState<'normal' | 'percent' | 'log'>('normal');
  const [mobileMenu, setMobileMenu] = useState<'tf' | 'ind' | null>(null);
  const [deskTab, setDeskTab] = useState<'chart' | 'info' | 'trades'>('chart');

  const market = markets[selectedSymbol];
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
  const priceDecRef = useRef(2);
  const candleSeriesRef = useRef<ISeriesApi<'Candlestick'> | null>(null);
  const volumeSeriesRef = useRef<ISeriesApi<'Histogram'> | null>(null);

  // Indicator series refs
  const ma7Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const ma25Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const ema12Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const ema26Ref = useRef<ISeriesApi<'Line'> | null>(null);
  const bollUpRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bollMidRef = useRef<ISeriesApi<'Line'> | null>(null);
  const bollLowRef = useRef<ISeriesApi<'Line'> | null>(null);

  const priceLinesRef = useRef<IPriceLine[]>([]);
  const markersRef = useRef<ISeriesMarkersPluginApi<Time> | null>(null);
  const [showTradeMarkers, setShowTradeMarkers] = useState(true);
  const lastSymbolTfRef = useRef<string>('');
  const lastFirstTimeRef = useRef<number>(0);
  const lastLatestTimeRef = useRef<number>(0);
  const lastLenRef = useRef<number>(0);

  const [hoverCandle, setHoverCandle] = useState<Candle | null>(null);
  const [activeIndicators, setActiveIndicators] = useState<
    Record<IndicatorKey, boolean>
  >({
    MA: true,
    EMA: false,
    BOLL: false,
  });

  const toggleIndicator = (key: IndicatorKey) => {
    setActiveIndicators((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  // Deduplicated & sorted candles for chart & indicators
  const sortedCandles = useMemo(() => {
    const seen = new Set<number>();
    return [...candles]
      .sort((a, b) => a.time - b.time)
      .filter((c) => {
        if (seen.has(c.time)) return false;
        seen.add(c.time);
        return true;
      });
  }, [candles]);

  // Initialize chart once
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const chart = createChart(el, {
      localization: { priceFormatter: (p: number) => fmtNum(p, priceDecRef.current) },
      layout: {
        background: { type: ColorType.Solid, color: '#181a20' },
        textColor: '#848e9c',
        fontFamily: "'IBM Plex Sans', Inter, -apple-system, 'Segoe UI', Roboto, sans-serif",
        fontSize: 11,
      },
      grid: {
        vertLines: { color: '#1b1d22' },
        horzLines: { color: '#1b1d22' },
      },
      crosshair: {
        mode: CrosshairMode.Normal,
        vertLine: {
          color: '#3d4452',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#2b3139',
        },
        horzLine: {
          color: '#3d4452',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#2b3139',
        },
      },
      rightPriceScale: {
        borderColor: '#2b3139',
        scaleMargins: { top: mobile ? 0.14 : 0.1, bottom: 0.22 },
      },
      timeScale: {
        borderColor: '#2b3139',
        timeVisible: true,
        secondsVisible: false,
        barSpacing: mobile ? 9 : 6,
      },
      width: el.clientWidth,
      height: el.clientHeight,
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#0ecb81',
      downColor: '#f6465d',
      borderUpColor: '#0ecb81',
      borderDownColor: '#f6465d',
      wickUpColor: '#0ecb81',
      wickDownColor: '#f6465d',
    });

    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: '',
    });
    volumeSeries.priceScale().applyOptions({
      scaleMargins: { top: 0.82, bottom: 0 },
    });

    const lineOpts = {
      lineWidth: 1 as const,
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    };

    ma7Ref.current = chart.addSeries(LineSeries, {
      ...lineOpts,
      color: '#f59e0b',
    });
    ma25Ref.current = chart.addSeries(LineSeries, {
      ...lineOpts,
      color: '#a855f7',
    });
    ema12Ref.current = chart.addSeries(LineSeries, {
      ...lineOpts,
      color: '#38bdf8',
    });
    ema26Ref.current = chart.addSeries(LineSeries, {
      ...lineOpts,
      color: '#ec4899',
    });
    bollUpRef.current = chart.addSeries(LineSeries, {
      ...lineOpts,
      color: '#22d3ee',
      lineStyle: LineStyle.Dashed,
    });
    bollMidRef.current = chart.addSeries(LineSeries, {
      ...lineOpts,
      color: '#94a3b8',
    });
    bollLowRef.current = chart.addSeries(LineSeries, {
      ...lineOpts,
      color: '#22d3ee',
      lineStyle: LineStyle.Dashed,
    });

    chart.subscribeCrosshairMove((param) => {
      if (!param.time || !param.seriesData) {
        setHoverCandle(null);
        return;
      }
      const data = param.seriesData.get(candleSeries) as
        | { open: number; high: number; low: number; close: number }
        | undefined;
      const vol = param.seriesData.get(volumeSeries) as
        | { value: number }
        | undefined;
      if (data) {
        setHoverCandle({
          time: Number(param.time),
          open: data.open,
          high: data.high,
          low: data.low,
          close: data.close,
          volume: vol?.value ?? 0,
        });
      }
    });

    chartRef.current = chart;
    candleSeriesRef.current = candleSeries;
    volumeSeriesRef.current = volumeSeries;
    markersRef.current = createSeriesMarkers(candleSeries, []);

    const ro = new ResizeObserver((entries) => {
      if (entries.length === 0) return;
      const { width, height } = entries[0].contentRect;
      if (width > 0 && height > 0) {
        chart.applyOptions({ width, height });
      }
    });
    ro.observe(el);

    return () => {
      ro.disconnect();
      chart.remove();
      chartRef.current = null;
      candleSeriesRef.current = null;
      volumeSeriesRef.current = null;
      markersRef.current = null;
      ma7Ref.current = null;
      ma25Ref.current = null;
      ema12Ref.current = null;
      ema26Ref.current = null;
      bollUpRef.current = null;
      bollMidRef.current = null;
      bollLowRef.current = null;
    };
  }, [mobile]);

  // Sync chart canvas colors with Light / Dark theme
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const isLight = theme === 'light';
    chart.applyOptions({
      layout: {
        background: {
          type: ColorType.Solid,
          color: isLight ? '#ffffff' : '#181a20',
        },
        textColor: isLight ? '#6b7280' : '#848e9c',
      },
      grid: {
        vertLines: { color: isLight ? '#f1f5f9' : '#1b1d22' },
        horzLines: { color: isLight ? '#f1f5f9' : '#1b1d22' },
      },
      crosshair: {
        vertLine: {
          color: isLight ? '#9ca3af' : '#3d4452',
          labelBackgroundColor: isLight ? '#374151' : '#2b3139',
        },
        horzLine: {
          color: isLight ? '#9ca3af' : '#3d4452',
          labelBackgroundColor: isLight ? '#374151' : '#2b3139',
        },
      },
      rightPriceScale: {
        borderColor: isLight ? '#e5e7eb' : '#2b3139',
      },
      timeScale: {
        borderColor: isLight ? '#e5e7eb' : '#2b3139',
      },
    });
  }, [theme, mobile]);

  // Update candles & price format when candles change
  useEffect(() => {
    const cSeries = candleSeriesRef.current;
    const vSeries = volumeSeriesRef.current;
    const chart = chartRef.current;
    if (!cSeries || !vSeries || !chart || sortedCandles.length === 0) return;

    const decimals = market?.priceDecimals ?? 2;
    const minMove = Number(Math.pow(10, -decimals).toFixed(decimals));
    cSeries.applyOptions({
      priceFormat: {
        type: 'price',
        precision: decimals,
        minMove,
      },
    });

    const symbolTfKey = `${selectedSymbol}-${timeframe}`;
    const firstTime = sortedCandles[0].time;
    const latest = sortedCandles[sortedCandles.length - 1];
    const needsFullSetData =
      lastSymbolTfRef.current !== symbolTfKey ||
      lastFirstTimeRef.current !== firstTime ||
      latest.time < lastLatestTimeRef.current ||
      Math.abs(sortedCandles.length - lastLenRef.current) > 2;

    if (needsFullSetData) {
      cSeries.setData(
        sortedCandles.map((c) => ({
          time: c.time as UTCTimestamp,
          open: c.open,
          high: c.high,
          low: c.low,
          close: c.close,
        }))
      );
      vSeries.setData(
        sortedCandles.map((c) => ({
          time: c.time as UTCTimestamp,
          value: c.volume,
          color:
            c.close >= c.open
              ? 'rgba(14, 203, 129, 0.25)'
              : 'rgba(246, 70, 93, 0.25)',
        }))
      );
      if (mobile && sortedCandles.length > 45) {
        chart.timeScale().setVisibleLogicalRange({
          from: sortedCandles.length - 45,
          to: sortedCandles.length + 2,
        });
      } else {
        chart.timeScale().fitContent();
      }
      lastSymbolTfRef.current = symbolTfKey;
      lastFirstTimeRef.current = firstTime;
      lastLatestTimeRef.current = latest.time;
      lastLenRef.current = sortedCandles.length;
    } else {
      try {
        cSeries.update({
          time: latest.time as UTCTimestamp,
          open: latest.open,
          high: latest.high,
          low: latest.low,
          close: latest.close,
        });
        vSeries.update({
          time: latest.time as UTCTimestamp,
          value: latest.volume,
          color:
            latest.close >= latest.open
              ? 'rgba(14, 203, 129, 0.25)'
              : 'rgba(246, 70, 93, 0.25)',
        });
        lastLatestTimeRef.current = latest.time;
        lastLenRef.current = sortedCandles.length;
      } catch {
        cSeries.setData(
          sortedCandles.map((c) => ({
            time: c.time as UTCTimestamp,
            open: c.open,
            high: c.high,
            low: c.low,
            close: c.close,
          }))
        );
        lastLatestTimeRef.current = latest.time;
        lastLenRef.current = sortedCandles.length;
      }
    }
  }, [sortedCandles, market?.priceDecimals, selectedSymbol, timeframe, mobile]);

  // Update Technical Indicators (MA, EMA, BOLL)
  useEffect(() => {
    if (sortedCandles.length === 0) return;

    if (activeIndicators.MA) {
      ma7Ref.current?.setData(calcSMA(sortedCandles, 7));
      ma25Ref.current?.setData(calcSMA(sortedCandles, 25));
    } else {
      ma7Ref.current?.setData([]);
      ma25Ref.current?.setData([]);
    }

    if (activeIndicators.EMA) {
      ema12Ref.current?.setData(calcEMA(sortedCandles, 12));
      ema26Ref.current?.setData(calcEMA(sortedCandles, 26));
    } else {
      ema12Ref.current?.setData([]);
      ema26Ref.current?.setData([]);
    }

    if (activeIndicators.BOLL) {
      const boll = calcBOLL(sortedCandles, 20, 2);
      bollUpRef.current?.setData(boll.upper);
      bollMidRef.current?.setData(boll.mid);
      bollLowRef.current?.setData(boll.lower);
    } else {
      bollUpRef.current?.setData([]);
      bollMidRef.current?.setData([]);
      bollLowRef.current?.setData([]);
    }
  }, [sortedCandles, activeIndicators]);

  // Draw active position entry & liquidation price lines
  useEffect(() => {
    const cSeries = candleSeriesRef.current;
    if (!cSeries) return;

    priceLinesRef.current.forEach((line) => {
      try {
        cSeries.removePriceLine(line);
      } catch {
        // ignore
      }
    });
    priceLinesRef.current = [];

    const activePos = positions.filter((p) => p.symbol === selectedSymbol);
    activePos.forEach((pos) => {
      const entryLine = cSeries.createPriceLine({
        price: pos.entryPrice,
        color: pos.side === 'long' ? '#0ecb81' : '#f6465d',
        lineWidth: 1,
        lineStyle: LineStyle.Solid,
        axisLabelVisible: true,
        title: `${pos.side === 'long' ? 'LONG' : 'SHORT'} ${pos.leverage}x`,
      });
      const liqLine = cSeries.createPriceLine({
        price: pos.liquidationPrice,
        color: '#f59e0b',
        lineWidth: 1,
        lineStyle: LineStyle.Dashed,
        axisLabelVisible: true,
        title: 'LIQ',
      });
      priceLinesRef.current.push(entryLine, liqLine);

      if (pos.takeProfit) {
        priceLinesRef.current.push(
          cSeries.createPriceLine({
            price: pos.takeProfit,
            color: '#0ecb81',
            lineWidth: 1,
            lineStyle: LineStyle.Dotted,
            axisLabelVisible: true,
            title: 'TP',
          })
        );
      }
      if (pos.stopLoss) {
        priceLinesRef.current.push(
          cSeries.createPriceLine({
            price: pos.stopLoss,
            color: '#f6465d',
            lineWidth: 1,
            lineStyle: LineStyle.Dotted,
            axisLabelVisible: true,
            title: 'SL',
          })
        );
      }
    });
  }, [positions, selectedSymbol]);

  // Buy / Sell markers for past trades (history) and currently open positions
  useEffect(() => {
    const plugin = markersRef.current;
    if (!plugin) return;
    if (!showTradeMarkers || sortedCandles.length === 0) {
      plugin.setMarkers([]);
      return;
    }

    const first = sortedCandles[0].time;
    const last = sortedCandles[sortedCandles.length - 1].time;
    const tfSec = TF_SECONDS[timeframe];

    /** Snap a ms timestamp to the open time of the candle that contains it; null if outside loaded range. */
    const snap = (ms: number): UTCTimestamp | null => {
      const t = Math.floor(ms / 1000);
      if (t < first || t >= last + tfSec) return null;
      let lo = 0;
      let hi = sortedCandles.length - 1;
      while (lo < hi) {
        const mid = (lo + hi + 1) >> 1;
        if (sortedCandles[mid].time <= t) lo = mid;
        else hi = mid - 1;
      }
      return sortedCandles[lo].time as UTCTimestamp;
    };

    const BUY = '#0ecb81';
    const SELL = '#f6465d';
    const buy = (time: UTCTimestamp, text: string, id: string): SeriesMarker<Time> => ({
      time, position: 'belowBar', shape: 'arrowUp', color: BUY, text, id,
    });
    const sell = (time: UTCTimestamp, text: string, id: string): SeriesMarker<Time> => ({
      time, position: 'aboveBar', shape: 'arrowDown', color: SELL, text, id,
    });

    const markers: SeriesMarker<Time>[] = [];

    positionHistory
      .filter((p) => p.symbol === selectedSymbol)
      .forEach((p) => {
        // Hand-entered / edited trades keep a "✎" so they stay distinguishable on the chart too
        const tag = p.source === 'manual' || p.editedAt ? ' ✎' : '';
        const openT = snap(p.openedAt);
        const closeT = snap(p.closedAt);
        if (openT !== null) {
          markers.push(
            p.side === 'long'
              ? buy(openT, `Buy${tag}`, `${p.id}-o`)
              : sell(openT, `Sell${tag}`, `${p.id}-o`)
          );
        }
        if (closeT !== null) {
          const pnl = compactPnl(p.realizedPnl);
          markers.push(
            p.side === 'long'
              ? sell(closeT, `Sell ${pnl}${tag}`, `${p.id}-c`)
              : buy(closeT, `Buy ${pnl}${tag}`, `${p.id}-c`)
          );
        }
      });

    positions
      .filter((p) => p.symbol === selectedSymbol)
      .forEach((p) => {
        const openT = snap(p.openedAt);
        if (openT === null) return;
        markers.push(
          p.side === 'long'
            ? buy(openT, `Buy ${p.leverage}x`, `${p.id}-open`)
            : sell(openT, `Sell ${p.leverage}x`, `${p.id}-open`)
        );
      });

    markers.sort((a, b) => (a.time as number) - (b.time as number));
    plugin.setMarkers(markers);
  }, [positionHistory, positions, selectedSymbol, sortedCandles, timeframe, showTradeMarkers]);


  useEffect(() => {
    chartRef.current?.priceScale('right').applyOptions({
      mode:
        scaleMode === 'log'
          ? PriceScaleMode.Logarithmic
          : scaleMode === 'percent'
          ? PriceScaleMode.Percentage
          : PriceScaleMode.Normal,
    });
  }, [scaleMode]);

  const displayCandle =
    hoverCandle ?? sortedCandles[sortedCandles.length - 1];
  const isGreen = displayCandle
    ? displayCandle.close >= displayCandle.open
    : true;
  const decimals = market?.priceDecimals ?? 2;
  useEffect(() => {
    priceDecRef.current = decimals;
  }, [decimals]);
  const maMaps = useMemo(
    () => ({
      m7: new Map(calcSMA(sortedCandles, 7).map((p) => [p.time as number, p.value])),
      m25: new Map(calcSMA(sortedCandles, 25).map((p) => [p.time as number, p.value])),
    }),
    [sortedCandles]
  );
  const ma7At = displayCandle ? maMaps.m7.get(displayCandle.time) : undefined;
  const ma25At = displayCandle ? maMaps.m25.get(displayCandle.time) : undefined;

  return (
    <div
      className={
        mobile
          ? 'bg-[#181a20] flex flex-col flex-1 min-h-0'
          : 'bg-[#181a20] flex flex-col h-full min-h-[420px] overflow-hidden'
      }
    >
      {mobile && (
        <div className="relative h-9 px-3 flex items-center gap-3.5 text-[12px] text-[#848e9c] border-b border-[#2b3139] shrink-0">
          <div className="flex-1 min-w-0 flex items-center gap-3.5 overflow-x-auto no-scrollbar whitespace-nowrap">
            <span>{isVi ? 'Thời gian' : 'Time'}</span>
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf}
                onClick={() => setTimeframe(tf)}
                className={`cursor-pointer ${timeframe === tf ? 'text-[#eaecef] font-semibold' : ''}`}
              >
                {isVi ? TF_SHORT_VI[tf] : tf.toLowerCase()}
              </button>
            ))}
          </div>
          <button
            onClick={() => setShowTradeMarkers((v) => !v)}
            className={`cursor-pointer whitespace-nowrap ${showTradeMarkers ? 'text-[#f0b90b]' : ''}`}
            title={isVi ? 'Điểm lệnh' : 'Trades'}
          >
            {isVi ? 'Điểm lệnh' : 'Trades'}
          </button>
          <button
            onClick={() => setMobileMenu(mobileMenu === 'ind' ? null : 'ind')}
            className="cursor-pointer"
            title={isVi ? 'Chỉ báo' : 'Indicators'}
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>
          {mobileMenu && (
            <>
              <div className="fixed inset-0 z-30" onClick={() => setMobileMenu(null)} />
              <div className="absolute right-3 top-full mt-1 z-40 bg-[#2b3139] rounded-lg p-2 grid grid-cols-3 gap-1.5 shadow-xl w-48">
                {(['MA', 'EMA', 'BOLL'] as IndicatorKey[]).map((ind) => (
                  <button
                    key={ind}
                    onClick={() => toggleIndicator(ind)}
                    className={`py-1.5 rounded text-xs cursor-pointer ${
                      activeIndicators[ind] ? 'bg-[#474d57] text-white font-semibold' : 'text-[#eaecef]'
                    }`}
                  >
                    {ind}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* Desktop: tabs + toolbar */}
      {!mobile && (
        <>
          <div className="h-11 px-3 flex items-center gap-1 border-b border-[#2b3139]">
            {(
              [
                ['chart', isVi ? 'Đồ thị' : 'Chart'],
                ['info', isVi ? 'Thông tin' : 'Info'],
                ['trades', isVi ? 'Dữ liệu Giao dịch' : 'Trading Data'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => setDeskTab(k)}
                className={`px-2.5 py-1 rounded-md text-[13px] cursor-pointer ${
                  deskTab === k ? 'bg-[#2b3139] text-white font-semibold' : 'text-[#848e9c] hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {deskTab === 'chart' && (
            <div className="h-9 px-3 flex items-center gap-3 border-b border-[#2b3139] text-[12px] text-[#848e9c]">
              <span>{isVi ? 'Thời gian' : 'Time'}</span>
              {TIMEFRAMES.map((tf) => (
                <button
                  key={tf}
                  onClick={() => setTimeframe(tf)}
                  className={`cursor-pointer ${timeframe === tf ? 'text-white font-semibold' : 'hover:text-white'}`}
                >
                  {isVi ? TF_SHORT_VI[tf] : tf.toLowerCase()}
                </button>
              ))}
              <span className="w-px h-3.5 bg-[#2b3139]" />
              {(['MA', 'EMA', 'BOLL'] as IndicatorKey[]).map((ind) => (
                <button
                  key={ind}
                  onClick={() => toggleIndicator(ind)}
                  className={`cursor-pointer ${activeIndicators[ind] ? 'text-[#f0b90b]' : 'hover:text-white'}`}
                >
                  {ind}
                </button>
              ))}
              <button
                onClick={() => setShowTradeMarkers((v) => !v)}
                title={isVi ? 'Hiện điểm Buy/Sell của lệnh cũ và vị thế đang mở' : 'Show past trades on chart'}
                className={`cursor-pointer ${showTradeMarkers ? 'text-[#f0b90b]' : 'hover:text-white'}`}
              >
                {isVi ? 'Điểm lệnh' : 'Trades'}
              </button>
              <div className="ml-auto flex items-center gap-3">
                <button
                  onClick={() => setScaleMode(scaleMode === 'percent' ? 'normal' : 'percent')}
                  className={`cursor-pointer ${scaleMode === 'percent' ? 'text-white font-semibold' : 'hover:text-white'}`}
                >
                  %
                </button>
                <button
                  onClick={() => setScaleMode(scaleMode === 'log' ? 'normal' : 'log')}
                  className={`cursor-pointer ${scaleMode === 'log' ? 'text-white font-semibold' : 'hover:text-white'}`}
                >
                  log
                </button>
                <button
                  onClick={() => chartRef.current?.priceScale('right').applyOptions({ autoScale: true })}
                  className="cursor-pointer hover:text-white"
                >
                  {isVi ? 'Tự động' : 'Auto'}
                </button>
              </div>
            </div>
          )}
        </>
      )}

      {/* TradingView Lightweight-Charts Canvas */}
      <div className={`relative flex-1 w-full ${mobile ? 'min-h-0' : 'min-h-[360px]'}`}>
        <div ref={containerRef} className="absolute inset-0" />
        {!mobile && deskTab !== 'chart' && (
          <div className="absolute inset-0 z-20 bg-[#181a20] overflow-y-auto px-4 py-2">
            {deskTab === 'info' ? (
              <ContractInfoList className="max-w-xl" />
            ) : (
              <MarketTradesList className="max-w-xl" stickyBg="bg-[#181a20]" />
            )}
          </div>
        )}
        {displayCandle && (
          <>
            <div className={`absolute ${mobile ? 'left-2 right-14 text-[10px] leading-[15px]' : 'left-3 text-[12px] leading-[18px]'} top-1.5 z-10 pointer-events-none tabular-nums`}>
              <div className="flex flex-wrap gap-x-2 text-[#848e9c]">
                <span>{candleDate(displayCandle.time)}</span>
                {(
                  [
                    [isVi ? 'Mở' : 'Open', formatPrice(displayCandle.open, decimals)],
                    [isVi ? 'Trần' : 'High', formatPrice(displayCandle.high, decimals)],
                    [isVi ? 'Sàn' : 'Low', formatPrice(displayCandle.low, decimals)],
                    [isVi ? 'Đóng' : 'Close', formatPrice(displayCandle.close, decimals)],
                    [
                      isVi ? 'BIẾN ĐỘNG' : 'CHANGE',
                      `${fmtNum(((displayCandle.close - displayCandle.open) / displayCandle.open) * 100, 2)}%`,
                    ],
                    [
                      isVi ? 'Khung' : 'Range',
                      `${fmtNum(((displayCandle.high - displayCandle.low) / displayCandle.open) * 100, 2)}%`,
                    ],
                  ] as const
                ).map(([k, v]) => (
                  <span key={k}>
                    {k} <span className={isGreen ? 'text-[#0ecb81]' : 'text-[#f6465d]'}>{v}</span>
                  </span>
                ))}
              </div>
              {activeIndicators.MA && (
                <div className="flex gap-2 text-[#848e9c]">
                  <span>
                    MA(7) <span className="text-[#f59e0b]">{ma7At !== undefined ? formatPrice(ma7At, decimals) : '--'}</span>
                  </span>
                  <span>
                    MA(25) <span className="text-[#a855f7]">{ma25At !== undefined ? formatPrice(ma25At, decimals) : '--'}</span>
                  </span>
                </div>
              )}
            </div>
            <div className={`absolute ${mobile ? 'left-2 text-[10px]' : 'left-3 text-[12px]'} z-10 pointer-events-none tabular-nums text-[#848e9c] flex gap-2`} style={{ top: 'calc(80% - 20px)' }}>
              <span>
                Vol({market?.base ?? ''}) <span className="text-[#eaecef]">{fmtNum(displayCandle.volume, 3)}</span>
              </span>
              <span>
                Vol(USDT) <span className="text-[#eaecef]">{formatCompactUsdt(displayCandle.volume * displayCandle.close)}</span>
              </span>
            </div>
          </>
        )}
      </div>

    </div>
  );
};
