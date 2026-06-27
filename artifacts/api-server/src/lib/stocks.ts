import { openai } from "@workspace/integrations-openai-ai-server";

// Cheap pre-filter so the classifier LLM only runs on plausibly stock-related
// turns — keeps latency at zero for the vast majority of messages.
const STOCK_HINT =
  /\b(stocks?|shares?|share price|stock price|ticker|nasdaq|dow(?: jones)?|s\s?&\s?p|s and p|nyse|market cap|trading at|earnings|equit(?:y|ies)|portfolio|invest(?:ing|ment)?|\$[A-Za-z]{1,5})\b/i;

interface HttpResult {
  status: number; // 0 = network failure / timeout
  json: any | null;
}

async function httpGet(url: string): Promise<HttpResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const r = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0 (compatible; ARIA Voice Assistant)" },
      signal: controller.signal,
    });
    let json: any = null;
    try {
      json = await r.json();
    } catch {
      json = null;
    }
    return { status: r.status, json };
  } catch {
    return { status: 0, json: null };
  } finally {
    clearTimeout(timeout);
  }
}

interface Resolved {
  symbol: string;
  name: string;
}

/** Resolve a company name or ticker to a Yahoo Finance symbol. */
async function resolveSymbol(query: string): Promise<Resolved | null> {
  const url = `https://query1.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
    query,
  )}&quotesCount=1&newsCount=0`;
  const { json } = await httpGet(url);
  const q = json?.quotes?.find((x: any) => typeof x?.symbol === "string");
  if (!q) return null;
  return {
    symbol: q.symbol,
    name: q.shortname || q.longname || q.symbol,
  };
}

export type Freshness = "live" | "delayed" | "closed";

export interface StockQuoteCard {
  symbol: string;
  name: string;
  exchange: string | null;
  price: number;
  prevClose: number;
  change: number;
  changePct: number;
  currency: string;
  dayLow: number | null;
  dayHigh: number | null;
  asOf: string; // ISO timestamp of the data point
  asOfLabel: string; // human label, e.g. "Live · 3:58 PM EDT"
  freshness: Freshness;
  spark: number[]; // recent intraday close points for a sparkline
}

export interface StockCard {
  kind: "stock";
  quotes: StockQuoteCard[];
  market: { label: string; symbol: string; changePct: number }[];
}

interface ChartData {
  meta: any;
  closes: number[];
}

/** Fetch the raw intraday chart (meta + close series) for a Yahoo symbol. */
async function fetchChart(symbol: string): Promise<ChartData | null> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    symbol,
  )}?range=1d&interval=5m&includePrePost=false`;
  const { status, json } = await httpGet(url);
  if (status !== 200) return null;
  const result = json?.chart?.result?.[0];
  const meta = result?.meta;
  if (!meta) return null;
  const rawCloses: any[] = result?.indicators?.quote?.[0]?.close ?? [];
  const closes = rawCloses
    .filter((c) => typeof c === "number" && Number.isFinite(c))
    .map((c) => Number(c));
  return { meta, closes };
}

/** Downsample a series to at most `max` evenly-spaced points for a sparkline. */
function downsample(series: number[], max = 40): number[] {
  if (series.length <= max) return series;
  const step = series.length / max;
  const out: number[] = [];
  for (let i = 0; i < max; i++) out.push(series[Math.floor(i * step)]);
  out.push(series[series.length - 1]);
  return out;
}

/**
 * Derive an honest freshness label from the data's own timestamp and the
 * exchange's current trading window. We never claim certainty we don't have:
 * outside market hours it's "At close", during hours it's "Live" only if the
 * data point is very recent, otherwise "Delayed".
 */
function deriveFreshness(meta: any): { freshness: Freshness; asOf: string; asOfLabel: string } {
  const t = Number(meta?.regularMarketTime); // unix seconds
  const tz = typeof meta?.exchangeTimezoneName === "string" ? meta.exchangeTimezoneName : "America/New_York";
  const reg = meta?.currentTradingPeriod?.regular;
  const nowSec = Date.now() / 1000;

  // We only know the market's open/closed state if the exchange gave us a valid
  // regular-session window. Without it we must NOT guess — claiming "closed"
  // when the state is unknown would be misleading.
  const haveWindow = !!reg && Number.isFinite(Number(reg.start)) && Number.isFinite(Number(reg.end));
  const marketOpen = haveWindow && nowSec >= Number(reg.start) && nowSec <= Number(reg.end);

  const asOfDate = Number.isFinite(t) ? new Date(t * 1000) : new Date();
  let timeLabel: string;
  try {
    timeLabel = new Intl.DateTimeFormat("en-US", {
      hour: "numeric",
      minute: "2-digit",
      timeZoneName: "short",
      timeZone: tz,
    }).format(asOfDate);
  } catch {
    timeLabel = asOfDate.toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
  }

  let freshness: Freshness;
  let asOfLabel: string;
  if (haveWindow && !marketOpen) {
    // We can prove the regular session is over — an honest "at close".
    freshness = "closed";
    asOfLabel = `At close · ${timeLabel}`;
  } else if (marketOpen && Number.isFinite(t) && nowSec - t <= 120) {
    freshness = "live";
    asOfLabel = `Live · ${timeLabel}`;
  } else {
    // Either the market is open but the tick is stale, or we don't know the
    // market state at all. In both cases the only honest claim is the data's
    // own timestamp — never assert "live" or "closed" we can't verify.
    freshness = "delayed";
    asOfLabel = `As of ${timeLabel}`;
  }
  return { freshness, asOf: asOfDate.toISOString(), asOfLabel };
}

/** Build a full quote card from a resolved symbol's chart data. */
async function fetchQuoteCard(resolved: Resolved): Promise<StockQuoteCard | null> {
  const chart = await fetchChart(resolved.symbol);
  if (!chart) return null;
  const { meta, closes } = chart;
  const price = Number(meta?.regularMarketPrice);
  const prevClose = Number(meta?.chartPreviousClose ?? meta?.previousClose);
  if (!Number.isFinite(price) || !Number.isFinite(prevClose) || prevClose === 0) return null;
  const change = price - prevClose;
  const { freshness, asOf, asOfLabel } = deriveFreshness(meta);
  const dayLow = Number(meta?.regularMarketDayLow);
  const dayHigh = Number(meta?.regularMarketDayHigh);
  return {
    symbol: meta?.symbol || resolved.symbol,
    name: resolved.name,
    exchange:
      typeof meta?.fullExchangeName === "string"
        ? meta.fullExchangeName
        : typeof meta?.exchangeName === "string"
          ? meta.exchangeName
          : null,
    price,
    prevClose,
    change,
    changePct: (change / prevClose) * 100,
    currency: typeof meta?.currency === "string" ? meta.currency : "USD",
    dayLow: Number.isFinite(dayLow) ? dayLow : null,
    dayHigh: Number.isFinite(dayHigh) ? dayHigh : null,
    asOf,
    asOfLabel,
    freshness,
    spark: downsample(closes),
  };
}

const MARKET_INDICES: { label: string; symbol: string }[] = [
  { label: "S&P 500", symbol: "^GSPC" },
  { label: "Nasdaq", symbol: "^IXIC" },
  { label: "Dow", symbol: "^DJI" },
];

/** Fetch broad market context (index day moves) for the stock card. */
async function fetchMarketContext(): Promise<{ label: string; symbol: string; changePct: number }[]> {
  const results = await Promise.all(
    MARKET_INDICES.map(async (idx) => {
      const chart = await fetchChart(idx.symbol);
      const meta = chart?.meta;
      const price = Number(meta?.regularMarketPrice);
      const prevClose = Number(meta?.chartPreviousClose ?? meta?.previousClose);
      if (!Number.isFinite(price) || !Number.isFinite(prevClose) || prevClose === 0) return null;
      return { label: idx.label, symbol: idx.symbol, changePct: ((price - prevClose) / prevClose) * 100 };
    }),
  );
  return results.filter((r): r is { label: string; symbol: string; changePct: number } => r !== null);
}

interface StockIntent {
  stock: boolean;
  queries: string[];
  failed: boolean;
}

/** Use a fast model to confirm stock intent and extract company names/tickers. */
async function classifyStocks(userContent: string): Promise<StockIntent> {
  try {
    const result = await openai.chat.completions.create(
      {
        model: "gpt-4.1-mini",
        max_completion_tokens: 120,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: `Decide whether the user wants current stock/market information about specific companies or tickers.

Return ONLY JSON: {"stock": boolean, "queries": string[]}
- "stock" is true only if they actually want stock prices, quotes, or an opinion/take on specific publicly traded companies or indexes.
- "queries" lists each company name or ticker symbol they mentioned (e.g. ["Apple", "NVDA", "Tesla"]). Use the plain company name or ticker. Empty array if none are identifiable.`,
          },
          { role: "user", content: userContent },
        ],
      },
      { timeout: 4000, maxRetries: 0 },
    );
    const raw = result.choices[0]?.message?.content?.trim() ?? "{}";
    const parsed = JSON.parse(raw) as Partial<StockIntent>;
    const queries = Array.isArray(parsed.queries)
      ? parsed.queries
          .filter((q): q is string => typeof q === "string" && q.trim().length > 0)
          .map((q) => q.trim())
          .slice(0, 4)
      : [];
    return { stock: parsed.stock === true, queries, failed: false };
  } catch {
    return { stock: false, queries: [], failed: true };
  }
}

function formatQuotes(quotes: StockQuoteCard[]): string {
  const lines = quotes.map((q) => {
    const sign = q.change >= 0 ? "+" : "";
    const state =
      q.freshness === "closed" ? "at last close" : q.freshness === "delayed" ? "delayed quote" : "live";
    return `- ${q.name} (${q.symbol}): ${q.price.toFixed(2)} ${q.currency}, ${sign}${q.change.toFixed(
      2,
    )} (${sign}${q.changePct.toFixed(2)}%) vs previous close — ${state}, ${q.asOfLabel}.`;
  });
  return `LIVE STOCK QUOTES — fetched from the market just now:
${lines.join("\n")}

Each quote includes its freshness (live / delayed / at last close) and the time it's as of — when relevant, mention this so the user knows how current the number is. Use this real, current data to answer the user naturally and conversationally, in your own voice. You CAN share your honest opinion or a take on these stocks if they ask for one — be thoughtful and direct. But whenever you give an opinion, recommendation, or outlook on a stock, you MUST clearly note that it's just your perspective and not financial advice. Never invent prices — only use the numbers above.`;
}

const TROUBLE_NOTE = `The user seems to be asking about stocks, but your live market lookup is temporarily unavailable. Let them know you're having trouble pulling current prices right now and to try again in a moment — do NOT invent or guess any prices. If they want your general opinion on a company you can still share it, but make clear it's not financial advice.`;

export interface StockContext {
  prose: string | null;
  card: StockCard | null;
}

/**
 * Returns prose (live stock quotes to inject into ARIA's prompt) and a
 * structured card for the UI, or nulls when the message isn't about stocks.
 * Best-effort: any failure returns a short note so ARIA can respond gracefully
 * rather than inventing prices.
 */
export async function getStockContext(userContent: string): Promise<StockContext> {
  if (!STOCK_HINT.test(userContent)) return { prose: null, card: null };

  const intent = await classifyStocks(userContent);
  if (intent.failed) return { prose: TROUBLE_NOTE, card: null };
  if (!intent.stock || intent.queries.length === 0) return { prose: null, card: null };

  const resolved = await Promise.all(intent.queries.map((q) => resolveSymbol(q)));
  const [quotes, market] = await Promise.all([
    Promise.all(resolved.map((r) => (r ? fetchQuoteCard(r) : Promise.resolve(null)))).then((arr) =>
      arr.filter((q): q is StockQuoteCard => q !== null),
    ),
    fetchMarketContext(),
  ]);

  if (quotes.length === 0) return { prose: TROUBLE_NOTE, card: null };
  return { prose: formatQuotes(quotes), card: { kind: "stock", quotes, market } };
}

export interface TickerItem {
  label: string;
  symbol: string;
  price: number;
  changePct: number;
  currency: string;
}

const TICKER_SYMBOLS: { label: string; symbol: string }[] = [
  { label: "S&P 500", symbol: "^GSPC" },
  { label: "Nasdaq", symbol: "^IXIC" },
  { label: "Dow", symbol: "^DJI" },
  { label: "Bitcoin", symbol: "BTC-USD" },
  { label: "Ethereum", symbol: "ETH-USD" },
  { label: "Gold", symbol: "GC=F" },
  { label: "Oil (WTI)", symbol: "CL=F" },
];

/** Fetch a compact set of index/crypto/commodity quotes for the idle ticker. */
export async function getTickerQuotes(): Promise<TickerItem[]> {
  const results = await Promise.all(
    TICKER_SYMBOLS.map(async (t) => {
      const chart = await fetchChart(t.symbol);
      const meta = chart?.meta;
      const price = Number(meta?.regularMarketPrice);
      const prevClose = Number(meta?.chartPreviousClose ?? meta?.previousClose);
      if (!Number.isFinite(price) || !Number.isFinite(prevClose) || prevClose === 0) return null;
      return {
        label: t.label,
        symbol: t.symbol,
        price,
        changePct: ((price - prevClose) / prevClose) * 100,
        currency: typeof meta?.currency === "string" ? meta.currency : "USD",
      };
    }),
  );
  return results.filter((r): r is TickerItem => r !== null);
}
