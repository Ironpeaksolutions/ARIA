import { getTickerQuotes } from "./stocks";
import { getCurrentConditions } from "./weather";

/**
 * Proactive insights are things ARIA notices on her own from live, real data —
 * never invented. The engine scans the same market ticker and weather feeds the
 * display already uses and only surfaces genuinely noteworthy moves (a real
 * threshold crossing), so the assistant can volunteer something true rather than
 * fabricating a "headline".
 */
export interface ProactiveInsight {
  id: string;
  kind: "market" | "weather";
  severity: "notable" | "alert";
  title: string;
  detail: string;
  /** A natural question the user can tap to have ARIA expand on the insight. */
  prompt: string;
}

const SEVERITY_ORDER: Record<ProactiveInsight["severity"], number> = { alert: 0, notable: 1 };

export async function getProactiveInsights(lat?: number, lon?: number): Promise<ProactiveInsight[]> {
  const haveCoords = Number.isFinite(lat) && Number.isFinite(lon);
  const [ticker, weather] = await Promise.all([
    getTickerQuotes().catch(() => []),
    haveCoords ? getCurrentConditions(lat as number, lon as number).catch(() => null) : Promise.resolve(null),
  ]);

  const insights: ProactiveInsight[] = [];

  for (const t of ticker) {
    if (!Number.isFinite(t.changePct)) continue;
    const mag = Math.abs(t.changePct);
    const isCrypto = t.symbol.endsWith("-USD");
    const threshold = isCrypto ? 4 : 1.5;
    if (mag < threshold) continue;
    const dir = t.changePct >= 0 ? "up" : "down";
    const pct = mag.toFixed(2);
    const price = t.price.toLocaleString(undefined, { maximumFractionDigits: 2 });
    insights.push({
      id: `mkt-${t.symbol}-${dir}-${Math.round(mag * 10)}`,
      kind: "market",
      severity: mag >= threshold * 2 ? "alert" : "notable",
      title: `${t.label} ${dir} ${pct}%`,
      detail: `${t.label} is at ${price} ${t.currency}, ${dir} ${pct}% today.`,
      prompt: `What's driving ${t.label}'s ${pct}% move ${dir} today?`,
    });
  }

  if (weather) {
    const code = weather.code;
    const t = weather.temperature; // always Fahrenheit from getCurrentConditions
    const thunder = code >= 95;
    const snow = (code >= 71 && code <= 77) || (code >= 85 && code <= 86);
    const rain = (code >= 51 && code <= 67) || (code >= 80 && code <= 82);
    const hot = t >= 95;
    const cold = t <= 20;
    if (thunder || snow || rain || hot || cold) {
      const place = weather.place ?? "your area";
      const title = thunder
        ? `Storms near ${place}`
        : snow
          ? `Snow in ${place}`
          : rain
            ? `Rain in ${place}`
            : hot
              ? `Heat in ${place}`
              : `Cold in ${place}`;
      insights.push({
        id: `wx-${code}-${Math.round(t)}`,
        kind: "weather",
        severity: thunder ? "alert" : "notable",
        title,
        detail: `It's ${weather.condition.toLowerCase()}, ${Math.round(t)}°${weather.unit} in ${place} right now.`,
        prompt: `What's the weather looking like for the rest of the day in ${place}?`,
      });
    }
  }

  return insights.sort((a, b) => SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity]).slice(0, 3);
}
