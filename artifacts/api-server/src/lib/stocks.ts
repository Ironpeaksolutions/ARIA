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

interface Quote {
  symbol: string;
  name: string;
  price: number;
  prevClose: number;
  change: number;
  changePct: number;
  currency: string;
}

/** Fetch a current quote for a symbol from Yahoo Finance's chart endpoint. */
async function fetchQuote(resolved: Resolved): Promise<Quote | null> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${encodeURIComponent(
    resolved.symbol,
  )}`;
  const { status, json } = await httpGet(url);
  if (status !== 200) return null;
  const meta = json?.chart?.result?.[0]?.meta;
  const price = Number(meta?.regularMarketPrice);
  const prevClose = Number(meta?.chartPreviousClose ?? meta?.previousClose);
  if (!Number.isFinite(price) || !Number.isFinite(prevClose) || prevClose === 0) return null;
  const change = price - prevClose;
  return {
    symbol: meta?.symbol || resolved.symbol,
    name: resolved.name,
    price,
    prevClose,
    change,
    changePct: (change / prevClose) * 100,
    currency: typeof meta?.currency === "string" ? meta.currency : "USD",
  };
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

function formatQuotes(quotes: Quote[]): string {
  const lines = quotes.map((q) => {
    const sign = q.change >= 0 ? "+" : "";
    return `- ${q.name} (${q.symbol}): ${q.price.toFixed(2)} ${q.currency}, ${sign}${q.change.toFixed(
      2,
    )} (${sign}${q.changePct.toFixed(2)}%) vs previous close.`;
  });
  return `LIVE STOCK QUOTES — fetched from the market just now:
${lines.join("\n")}

Use this real, current data to answer the user naturally and conversationally, in your own voice. You CAN share your honest opinion or a take on these stocks if they ask for one — be thoughtful and direct. But whenever you give an opinion, recommendation, or outlook on a stock, you MUST clearly note that it's just your perspective and not financial advice. Never invent prices — only use the numbers above.`;
}

const TROUBLE_NOTE = `The user seems to be asking about stocks, but your live market lookup is temporarily unavailable. Let them know you're having trouble pulling current prices right now and to try again in a moment — do NOT invent or guess any prices. If they want your general opinion on a company you can still share it, but make clear it's not financial advice.`;

/**
 * Returns a context block with live stock quotes to inject into ARIA's prompt,
 * or null when the message isn't about stocks. Best-effort: any failure returns
 * a short note so ARIA can respond gracefully rather than inventing prices.
 */
export async function getStockContext(userContent: string): Promise<string | null> {
  if (!STOCK_HINT.test(userContent)) return null;

  const intent = await classifyStocks(userContent);
  if (intent.failed) return TROUBLE_NOTE;
  if (!intent.stock || intent.queries.length === 0) return null;

  const resolved = await Promise.all(intent.queries.map((q) => resolveSymbol(q)));
  const quotes = (
    await Promise.all(
      resolved.map((r) => (r ? fetchQuote(r) : Promise.resolve(null))),
    )
  ).filter((q): q is Quote => q !== null);

  if (quotes.length === 0) return TROUBLE_NOTE;
  return formatQuotes(quotes);
}
