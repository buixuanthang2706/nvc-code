import type {
  Candle,
  MarketInfo,
  MarketTrade,
  OrderBookLevel,
  Timeframe,
} from '../types/trading';

// Dev: go through the Vite proxy. Production (static hosting e.g. GitHub Pages):
// OKX public REST API sends CORS headers, so the browser can call it directly.
const OKX_BASE = import.meta.env.DEV ? '/okx-api' : 'https://www.okx.com';

interface OkxResponse<T> {
  code: string;
  msg: string;
  data: T;
}

interface OkxTickerRaw {
  instId: string;
  last: string;
  open24h: string;
  high24h: string;
  low24h: string;
  volCcy24h: string;
  vol24h: string;
  ts: string;
}

interface OkxInstrumentRaw {
  instId: string;
  ctVal: string;
  lever: string;
  tickSz: string;
  lotSz: string;
  state: string;
}

function countDecimals(stepStr: string): number {
  if (!stepStr || !stepStr.includes('.')) return 0;
  const trimmed = stepStr.replace(/0+$/, '');
  const parts = trimmed.split('.');
  return parts[1] ? parts[1].length : 0;
}

export async function fetchTop100OkxMarkets(): Promise<MarketInfo[]> {
  const [tickersRes, instRes] = await Promise.all([
    fetch(`${OKX_BASE}/api/v5/market/tickers?instType=SWAP`),
    fetch(`${OKX_BASE}/api/v5/public/instruments?instType=SWAP`),
  ]);

  if (!tickersRes.ok) {
    throw new Error(`OKX tickers HTTP ${tickersRes.status}`);
  }

  const tickersJson = (await tickersRes.json()) as OkxResponse<OkxTickerRaw[]>;
  if (tickersJson.code !== '0' || !Array.isArray(tickersJson.data)) {
    throw new Error(tickersJson.msg || 'OKX tickers error');
  }

  const instMap = new Map<string, OkxInstrumentRaw>();
  if (instRes.ok) {
    const instJson = (await instRes.json()) as OkxResponse<OkxInstrumentRaw[]>;
    if (instJson.code === '0' && Array.isArray(instJson.data)) {
      instJson.data.forEach((item) => {
        if (item.state === 'live') {
          instMap.set(item.instId, item);
        }
      });
    }
  }

  const usdtSwaps = tickersJson.data
    .filter((t) => t.instId.endsWith('-USDT-SWAP'))
    .map((t) => {
      const last = parseFloat(t.last) || 0;
      const open24h = parseFloat(t.open24h) || last;
      const high24h = parseFloat(t.high24h) || last;
      const low24h = parseFloat(t.low24h) || last;
      const volCcy = parseFloat(t.volCcy24h) || 0;
      const inst = instMap.get(t.instId);
      const ctVal = inst ? parseFloat(inst.ctVal) || 1 : 1;
      // On OKX SWAP, volCcy24h is base coin volume; USDT turnover ~ volCcy24h * last
      const volumeUsdt = volCcy * last;
      const base = t.instId.split('-')[0];

      const priceDecimals = inst
        ? countDecimals(inst.tickSz)
        : last >= 1000
        ? 1
        : last >= 10
        ? 2
        : last >= 0.1
        ? 4
        : 6;

      const qtyDecimals = inst
        ? Math.max(0, countDecimals(String(ctVal * (parseFloat(inst.lotSz) || 1))))
        : last >= 1000
        ? 4
        : last >= 10
        ? 2
        : 0;

      const maxLeverage = inst ? parseInt(inst.lever, 10) || 50 : 50;

      return {
        symbol: t.instId,
        base,
        quote: 'USDT',
        label: `${base}USDT Vĩnh viễn`,
        lastPrice: last,
        prevPrice: last,
        open24h,
        markPrice: last,
        indexPrice: last,
        high24h,
        low24h,
        volume24h: volumeUsdt,
        volume24hBase: volCcy,
        fundingRate: 0.0001,
        maxLeverage,
        priceDecimals,
        qtyDecimals,
        volatility: 0.0008,
      } satisfies MarketInfo;
    })
    .filter((m) => m.lastPrice > 0)
    .sort((a, b) => b.volume24h - a.volume24h)
    .slice(0, 100);

  return usdtSwaps;
}

export async function fetchOkxCandles(
  instId: string,
  timeframe: Timeframe,
  limit = 300
): Promise<Candle[]> {
  const res = await fetch(
    `${OKX_BASE}/api/v5/market/candles?instId=${encodeURIComponent(instId)}&bar=${timeframe}&limit=${limit}`
  );
  if (!res.ok) throw new Error(`OKX candles HTTP ${res.status}`);
  const json = (await res.json()) as OkxResponse<string[][]>;
  if (json.code !== '0' || !Array.isArray(json.data)) {
    throw new Error(json.msg || 'OKX candles error');
  }

  let allRows = [...json.data];

  // Fetch an additional page of older historical candles (up to ~600 total)
  if (json.data.length > 0) {
    const oldestTs = json.data[json.data.length - 1][0];
    try {
      const histRes = await fetch(
        `${OKX_BASE}/api/v5/market/history-candles?instId=${encodeURIComponent(instId)}&bar=${timeframe}&limit=300&after=${oldestTs}`
      );
      if (histRes.ok) {
        const histJson = (await histRes.json()) as OkxResponse<string[][]>;
        if (histJson.code === '0' && Array.isArray(histJson.data)) {
          allRows = allRows.concat(histJson.data);
        }
      }
    } catch {
      // Ignore optional history page failure
    }
  }

  // OKX returns newest first: [ts, o, h, l, c, vol, ...]; deduplicate & sort ascending
  const seen = new Set<number>();
  const parsed: Candle[] = [];
  for (const row of allRows) {
    const time = Math.floor(Number(row[0]) / 1000);
    if (!Number.isFinite(time) || seen.has(time)) continue;
    seen.add(time);
    parsed.push({
      time,
      open: parseFloat(row[1]),
      high: parseFloat(row[2]),
      low: parseFloat(row[3]),
      close: parseFloat(row[4]),
      volume: parseFloat(row[5]),
    });
  }

  return parsed.sort((a, b) => a.time - b.time);
}

/** Open interest of a perpetual, in USDT. */
export async function fetchOkxOpenInterestUsd(instId: string): Promise<number> {
  const res = await fetch(
    `${OKX_BASE}/api/v5/public/open-interest?instType=SWAP&instId=${encodeURIComponent(instId)}`
  );
  if (!res.ok) throw new Error(`OKX open-interest HTTP ${res.status}`);
  const json = (await res.json()) as OkxResponse<Array<{ oiUsd: string }>>;
  if (json.code !== '0' || !json.data?.[0]) throw new Error(json.msg || 'OKX open-interest error');
  return parseFloat(json.data[0].oiUsd) || 0;
}

export async function fetchOkxOrderBook(
  instId: string,
  sz = 12
): Promise<{ asks: OrderBookLevel[]; bids: OrderBookLevel[] }> {
  const res = await fetch(
    `${OKX_BASE}/api/v5/market/books?instId=${encodeURIComponent(instId)}&sz=${sz}`
  );
  if (!res.ok) throw new Error(`OKX books HTTP ${res.status}`);
  const json = (await res.json()) as OkxResponse<
    Array<{ asks: string[][]; bids: string[][] }>
  >;
  if (json.code !== '0' || !json.data?.[0]) {
    throw new Error(json.msg || 'OKX books error');
  }

  const raw = json.data[0];
  let askCum = 0;
  const asks: OrderBookLevel[] = raw.asks
    .slice(0, sz)
    .map((a) => {
      const price = parseFloat(a[0]);
      const size = parseFloat(a[1]);
      askCum += size;
      return { price, size, total: askCum };
    })
    .reverse();

  let bidCum = 0;
  const bids: OrderBookLevel[] = raw.bids.slice(0, sz).map((b) => {
    const price = parseFloat(b[0]);
    const size = parseFloat(b[1]);
    bidCum += size;
    return { price, size, total: bidCum };
  });

  return { asks, bids };
}

export async function fetchOkxTrades(
  instId: string,
  limit = 25
): Promise<MarketTrade[]> {
  const res = await fetch(
    `${OKX_BASE}/api/v5/market/trades?instId=${encodeURIComponent(instId)}&limit=${limit}`
  );
  if (!res.ok) throw new Error(`OKX trades HTTP ${res.status}`);
  const json = (await res.json()) as OkxResponse<
    Array<{
      tradeId: string;
      px: string;
      sz: string;
      side: 'buy' | 'sell';
      ts: string;
    }>
  >;
  if (json.code !== '0' || !Array.isArray(json.data)) {
    throw new Error(json.msg || 'OKX trades error');
  }

  return json.data.map((t) => ({
    id: t.tradeId,
    price: parseFloat(t.px),
    size: parseFloat(t.sz),
    side: t.side,
    time: Number(t.ts),
  }));
}

export async function fetchOkxFundingAndMark(instId: string): Promise<{
  fundingRate?: number;
  markPrice?: number;
}> {
  const [fundRes, markRes] = await Promise.all([
    fetch(
      `${OKX_BASE}/api/v5/public/funding-rate?instId=${encodeURIComponent(instId)}`
    ),
    fetch(
      `${OKX_BASE}/api/v5/public/mark-price?instType=SWAP&instId=${encodeURIComponent(instId)}`
    ),
  ]);

  let fundingRate: number | undefined;
  let markPrice: number | undefined;

  if (fundRes.ok) {
    const fj = (await fundRes.json()) as OkxResponse<
      Array<{ fundingRate: string }>
    >;
    if (fj.code === '0' && fj.data?.[0]) {
      fundingRate = parseFloat(fj.data[0].fundingRate);
    }
  }
  if (markRes.ok) {
    const mj = (await markRes.json()) as OkxResponse<Array<{ markPx: string }>>;
    if (mj.code === '0' && mj.data?.[0]) {
      markPrice = parseFloat(mj.data[0].markPx);
    }
  }

  return { fundingRate, markPrice };
}
