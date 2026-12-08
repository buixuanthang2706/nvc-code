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
  type UTCTimestamp,
} from 'lightweight-charts';
import { useLanguage } from '../context/LanguageContext';
import { useTheme } from '../context/ThemeContext';
import { useTrading } from '../context/TradingContext';
import type { Candle, Timeframe } from '../types/trading';
import { formatPrice } from '../utils/format';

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

export const CandlestickChart: React.FC = () => {
  const {
    markets,
    selectedSymbol,
    timeframe,
    setTimeframe,
    candles,
    positions,
    positionHistory,
  } = useTrading();
  const { t } = useLanguage();
  const { theme } = useTheme();

  const market = markets[selectedSymbol];
  const containerRef = useRef<HTMLDivElement>(null);
  const chartRef = useRef<IChartApi | null>(null);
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
      layout: {
        background: { type: ColorType.Solid, color: '#121316' },
        textColor: '#848e9c',
        fontFamily: "'JetBrains Mono', monospace",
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
          labelBackgroundColor: '#262930',
        },
        horzLine: {
          color: '#3d4452',
          width: 1,
          style: LineStyle.Dashed,
          labelBackgroundColor: '#262930',
        },
      },
      rightPriceScale: {
        borderColor: '#262930',
        scaleMargins: { top: 0.1, bottom: 0.22 },
      },
      timeScale: {
        borderColor: '#262930',
        timeVisible: true,
        secondsVisible: false,
      },
      width: el.clientWidth,
      height: el.clientHeight,
    });

    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#00c087',
      downColor: '#f6465d',
      borderUpColor: '#00c087',
      borderDownColor: '#f6465d',
      wickUpColor: '#00c087',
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
  }, []);

  // Sync chart canvas colors with Light / Dark theme
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart) return;
    const isLight = theme === 'light';
    chart.applyOptions({
      layout: {
        background: {
          type: ColorType.Solid,
          color: isLight ? '#ffffff' : '#121316',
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
          labelBackgroundColor: isLight ? '#374151' : '#262930',
        },
        horzLine: {
          color: isLight ? '#9ca3af' : '#3d4452',
          labelBackgroundColor: isLight ? '#374151' : '#262930',
        },
      },
      rightPriceScale: {
        borderColor: isLight ? '#e5e7eb' : '#262930',
      },
      timeScale: {
        borderColor: isLight ? '#e5e7eb' : '#262930',
      },
    });
  }, [theme]);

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
              ? 'rgba(0, 192, 135, 0.25)'
              : 'rgba(246, 70, 93, 0.25)',
        }))
      );
      chart.timeScale().fitContent();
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
              ? 'rgba(0, 192, 135, 0.25)'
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
  }, [sortedCandles, market?.priceDecimals, selectedSymbol, timeframe]);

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
        color: pos.side === 'long' ? '#00c087' : '#f6465d',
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
            color: '#00c087',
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

    const BUY = '#00c087';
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

  const displayCandle =
    hoverCandle ?? sortedCandles[sortedCandles.length - 1];
  const isGreen = displayCandle
    ? displayCandle.close >= displayCandle.open
    : true;
  const decimals = market?.priceDecimals ?? 2;

  return (
    <div className="bg-[#121316] border border-[#262930] rounded-lg flex flex-col h-full min-h-[420px] overflow-hidden">
      {/* Chart Toolbar */}
      <div className="px-3 py-2 border-b border-[#262930] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1">
          <span className="text-[11px] text-[#848e9c] mr-1">{t('timeframeLabel')}</span>
          {TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              onClick={() => setTimeframe(tf)}
              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                timeframe === tf
                  ? 'bg-[#262930] text-white'
                  : 'text-[#848e9c] hover:text-white hover:bg-[#181a1f]'
              }`}
            >
              {tf}
            </button>
          ))}

          <div className="w-px h-3.5 bg-[#262930] mx-1.5" />

          {/* Technical Indicator Toggles */}
          {(['MA', 'EMA', 'BOLL'] as IndicatorKey[]).map((ind) => (
            <button
              key={ind}
              onClick={() => toggleIndicator(ind)}
              className={`px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
                activeIndicators[ind]
                  ? 'bg-[#00c087]/15 text-[#00c087] border border-[#00c087]/30'
                  : 'text-[#848e9c] hover:text-white hover:bg-[#181a1f]'
              }`}
            >
              {ind}
            </button>
          ))}

          <div className="w-px h-3.5 bg-[#262930] mx-1.5" />

          <button
            onClick={() => setShowTradeMarkers((v) => !v)}
            title="Hiện điểm Buy/Sell của lệnh cũ và vị thế đang mở"
            className={`px-2 py-1 rounded text-[11px] font-medium transition-colors cursor-pointer ${
              showTradeMarkers
                ? 'bg-[#00c087]/15 text-[#00c087] border border-[#00c087]/30'
                : 'text-[#848e9c] hover:text-white hover:bg-[#181a1f]'
            }`}
          >
            Lệnh
          </button>
        </div>

        {/* OHLCV Readout */}
        {displayCandle && (
          <div className="flex flex-wrap items-center gap-3 text-[11px] font-mono-num">
            <span className="text-[#848e9c]">
              O:{' '}
              <span className={isGreen ? 'text-[#00c087]' : 'text-[#f6465d]'}>
                {formatPrice(displayCandle.open, decimals)}
              </span>
            </span>
            <span className="text-[#848e9c]">
              H:{' '}
              <span className={isGreen ? 'text-[#00c087]' : 'text-[#f6465d]'}>
                {formatPrice(displayCandle.high, decimals)}
              </span>
            </span>
            <span className="text-[#848e9c]">
              L:{' '}
              <span className={isGreen ? 'text-[#00c087]' : 'text-[#f6465d]'}>
                {formatPrice(displayCandle.low, decimals)}
              </span>
            </span>
            <span className="text-[#848e9c]">
              C:{' '}
              <span className={isGreen ? 'text-[#00c087]' : 'text-[#f6465d]'}>
                {formatPrice(displayCandle.close, decimals)}
              </span>
            </span>
            <span className="text-[10px] text-[#5e6673]">
              {t('candlesCount', { count: sortedCandles.length })}
            </span>
          </div>
        )}
      </div>

      {/* Indicator Legend Strip */}
      {(activeIndicators.MA || activeIndicators.EMA || activeIndicators.BOLL) && (
        <div className="px-3 py-1 border-b border-[#262930]/60 bg-[#121316] flex flex-wrap items-center gap-3 text-[10px] font-mono-num">
          {activeIndicators.MA && (
            <>
              <span className="text-[#f59e0b]">● MA(7)</span>
              <span className="text-[#a855f7]">● MA(25)</span>
            </>
          )}
          {activeIndicators.EMA && (
            <>
              <span className="text-[#38bdf8]">● EMA(12)</span>
              <span className="text-[#ec4899]">● EMA(26)</span>
            </>
          )}
          {activeIndicators.BOLL && (
            <>
              <span className="text-[#22d3ee]">--- BOLL(20, 2)</span>
              <span className="text-[#94a3b8]">● MID</span>
            </>
          )}
        </div>
      )}

      {/* TradingView Lightweight-Charts Canvas */}
      <div ref={containerRef} className="flex-1 w-full min-h-[360px]" />
    </div>
  );
};
