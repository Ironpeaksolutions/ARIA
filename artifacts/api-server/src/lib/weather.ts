import { openai } from "@workspace/integrations-openai-ai-server";

// NWS requires a descriptive User-Agent identifying the application.
const NWS_UA = "ARIA Voice Assistant (Replit app)";

// Cheap pre-filter so the classifier LLM only runs on plausibly weather-related
// turns — keeps latency at zero for the vast majority of messages.
const WEATHER_HINT =
  /\b(weather|forecast|temperature|temp|how (?:hot|cold|warm)|rain|rainy|snow|snowy|sleet|hail|sun|sunny|sunshine|cloud|cloudy|wind|windy|humid|humidity|storm|thunder|hot|cold|chilly|freezing|degrees?|umbrella|jacket|coat|sunscreen|fahrenheit|celsius|outside|outdoors)\b/i;

// Strong, unambiguous weather words — used to decide whether to surface a
// "lookup is having trouble" note when the classifier itself fails.
const STRONG_WEATHER =
  /\b(weather|forecast|temperature|rain|raining|snow|snowing|sleet|hail|sunny|cloudy|windy|storm|thunder|humidity|fahrenheit|celsius|umbrella)\b/i;

interface GeoResult {
  lat: number;
  lon: number;
  name: string;
}

interface HttpResult {
  status: number; // 0 = network failure / timeout
  json: any | null;
}

async function httpGet(url: string, headers?: Record<string, string>): Promise<HttpResult> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 5000);
  try {
    const r = await fetch(url, { headers, signal: controller.signal });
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

/** Resolve a place name to coordinates using the free Open-Meteo geocoder. */
async function geocode(query: string): Promise<GeoResult | null> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(
    query,
  )}&count=1&language=en&format=json`;
  const { json } = await httpGet(url);
  const first = json?.results?.[0];
  if (!first || typeof first.latitude !== "number" || typeof first.longitude !== "number") {
    return null;
  }
  const label = [first.name, first.admin1, first.country_code].filter(Boolean).join(", ");
  return { lat: first.latitude, lon: first.longitude, name: label };
}

interface ForecastPeriod {
  name: string;
  temperature: number;
  temperatureUnit: string;
  windSpeed: string;
  windDirection: string;
  shortForecast: string;
  detailedForecast: string;
}

interface NwsForecast {
  place: string;
  periods: ForecastPeriod[];
}

// Distinguish "NWS genuinely has no coverage here" (outside the US) from a
// transient upstream failure, so ARIA never tells a US user their valid city
// isn't covered just because a request timed out.
type NwsResult =
  | { kind: "ok"; data: NwsForecast }
  | { kind: "no-coverage" }
  | { kind: "error" };

/**
 * Fetch a forecast from the US National Weather Service. NWS only covers the
 * United States and its territories.
 */
async function nwsForecast(lat: number, lon: number): Promise<NwsResult> {
  // NWS rejects coordinates with more than 4 decimal places.
  const point = `${lat.toFixed(4)},${lon.toFixed(4)}`;
  const headers = { "User-Agent": NWS_UA, Accept: "application/geo+json" };

  const points = await httpGet(`https://api.weather.gov/points/${point}`, headers);
  // 404 from /points means the coordinate is outside NWS coverage (non-US).
  if (points.status === 404) return { kind: "no-coverage" };
  if (points.status !== 200) return { kind: "error" };

  const forecastUrl: string | undefined = points.json?.properties?.forecast;
  if (!forecastUrl) return { kind: "error" };
  // SSRF guard: only follow forecast URLs that point back at NWS.
  try {
    if (new URL(forecastUrl).hostname !== "api.weather.gov") return { kind: "error" };
  } catch {
    return { kind: "error" };
  }

  const rel = points.json?.properties?.relativeLocation?.properties;
  const place = rel?.city && rel?.state ? `${rel.city}, ${rel.state}` : "";

  const forecast = await httpGet(forecastUrl, headers);
  if (forecast.status !== 200) return { kind: "error" };
  const periods = forecast.json?.properties?.periods;
  if (!Array.isArray(periods) || periods.length === 0) return { kind: "error" };

  return {
    kind: "ok",
    data: {
      place,
      periods: periods.slice(0, 5).map((p: any) => ({
        name: String(p.name ?? ""),
        temperature: Number(p.temperature),
        temperatureUnit: String(p.temperatureUnit ?? "F"),
        windSpeed: String(p.windSpeed ?? ""),
        windDirection: String(p.windDirection ?? ""),
        shortForecast: String(p.shortForecast ?? ""),
        detailedForecast: String(p.detailedForecast ?? ""),
      })),
    },
  };
}

interface WeatherIntent {
  weather: boolean;
  location: string | null;
  failed: boolean;
}

/** Use a fast model to confirm weather intent and pull out the location. */
async function classifyWeather(userContent: string, memories: string[]): Promise<WeatherIntent> {
  const known =
    memories.length > 0
      ? `\n\nKnown facts about the user (use these to infer their location if they don't name one):\n${memories
          .map((m) => `- ${m}`)
          .join("\n")}`
      : "";
  try {
    const result = await openai.chat.completions.create(
      {
        model: "gpt-4.1-mini",
        max_completion_tokens: 60,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content: `Decide whether the user's message is asking about current weather, temperature, or forecast conditions for a place.

Return ONLY JSON: {"weather": boolean, "location": string|null}
- "weather" is true only if they actually want weather/forecast info (not idioms like "hot take" or "cold call").
- "location" is the place they want weather for (city, town, or area). If they don't name one but a location can be inferred from the known facts, use that. Otherwise null.${known}`,
          },
          { role: "user", content: userContent },
        ],
      },
      { timeout: 4000, maxRetries: 0 },
    );
    const raw = result.choices[0]?.message?.content?.trim() ?? "{}";
    const parsed = JSON.parse(raw) as Partial<WeatherIntent>;
    return {
      weather: parsed.weather === true,
      location:
        typeof parsed.location === "string" && parsed.location.trim() ? parsed.location.trim() : null,
      failed: false,
    };
  } catch {
    return { weather: false, location: null, failed: true };
  }
}

export interface WeatherCard {
  kind: "weather";
  place: string;
  periods: { name: string; temperature: number; unit: string; shortForecast: string }[];
}

function buildWeatherCard(fc: NwsForecast, fallbackName: string): WeatherCard {
  return {
    kind: "weather",
    place: fc.place || fallbackName,
    periods: fc.periods.map((p) => ({
      name: p.name,
      temperature: p.temperature,
      unit: p.temperatureUnit,
      shortForecast: p.shortForecast,
    })),
  };
}

function formatForecast(fc: NwsForecast, fallbackName: string): string {
  const place = fc.place || fallbackName;
  const lines = fc.periods.map((p) => {
    const wind = p.windSpeed ? `, wind ${p.windSpeed}${p.windDirection ? ` ${p.windDirection}` : ""}` : "";
    return `- ${p.name}: ${p.temperature}°${p.temperatureUnit}, ${p.shortForecast}${wind}. ${p.detailedForecast}`;
  });
  return `LIVE WEATHER — official US National Weather Service data, fetched just now for ${place}:
${lines.join("\n")}

Use this real, current data to answer the user's weather question naturally and conversationally, in your own voice. You don't need to read out every period — give them what they asked for. Don't mention "NWS" or data sources unless they ask.`;
}

const TROUBLE_NOTE = `The user seems to be asking about the weather, but your live weather lookup is temporarily unavailable. Let them know you're having trouble pulling current conditions right now and to try again in a moment — do NOT invent or guess a forecast.`;

export interface WeatherContext {
  prose: string | null;
  card: WeatherCard | null;
}

/**
 * Returns prose (live weather to inject into ARIA's prompt) and a structured
 * card for the UI, or nulls when the message isn't about weather. Best-effort:
 * any failure returns a short note so ARIA can respond gracefully rather than
 * inventing a forecast.
 */
export async function getWeatherContext(userContent: string, memories: string[]): Promise<WeatherContext> {
  if (!WEATHER_HINT.test(userContent)) return { prose: null, card: null };

  const intent = await classifyWeather(userContent, memories);

  // Classifier itself failed — only surface a note for clearly weather-y
  // messages, so ambiguous hits ("hot take") don't trigger spurious weather talk.
  if (intent.failed) {
    return { prose: STRONG_WEATHER.test(userContent) ? TROUBLE_NOTE : null, card: null };
  }

  if (!intent.weather) return { prose: null, card: null };

  if (!intent.location) {
    return {
      prose: `The user is asking about the weather, but no location was given and you don't know where they are. Ask them which city or area they'd like the forecast for — don't guess or make up conditions.`,
      card: null,
    };
  }

  const geo = await geocode(intent.location);
  if (!geo) {
    return {
      prose: `The user asked about the weather in "${intent.location}", but that place couldn't be located right now. Ask them to clarify the city or area — don't invent a forecast.`,
      card: null,
    };
  }

  const result = await nwsForecast(geo.lat, geo.lon);
  if (result.kind === "ok") {
    return { prose: formatForecast(result.data, geo.name), card: buildWeatherCard(result.data, geo.name) };
  }
  if (result.kind === "no-coverage") {
    return {
      prose: `The user asked about the weather in ${geo.name}. Your live weather source is the US National Weather Service, which only covers the United States, so you don't have data for this location. Tell them that honestly — don't invent a forecast.`,
      card: null,
    };
  }
  // Transient upstream failure — never claim the (possibly valid US) location is uncovered.
  return { prose: TROUBLE_NOTE, card: null };
}

// WMO weather interpretation codes → short human label, for Open-Meteo's
// global current-conditions feed (used by the always-on display corner).
const WMO_CODES: Record<number, string> = {
  0: "Clear",
  1: "Mainly clear",
  2: "Partly cloudy",
  3: "Overcast",
  45: "Fog",
  48: "Rime fog",
  51: "Light drizzle",
  53: "Drizzle",
  55: "Heavy drizzle",
  56: "Freezing drizzle",
  57: "Freezing drizzle",
  61: "Light rain",
  63: "Rain",
  65: "Heavy rain",
  66: "Freezing rain",
  67: "Freezing rain",
  71: "Light snow",
  73: "Snow",
  75: "Heavy snow",
  77: "Snow grains",
  80: "Rain showers",
  81: "Rain showers",
  82: "Violent showers",
  85: "Snow showers",
  86: "Snow showers",
  95: "Thunderstorm",
  96: "Thunderstorm w/ hail",
  99: "Thunderstorm w/ hail",
};

export interface CurrentConditions {
  place: string | null;
  temperature: number;
  unit: string;
  condition: string;
  code: number;
}

/** Reverse-geocode coordinates to a city label via Open-Meteo (global, keyless). */
async function reverseGeocode(lat: number, lon: number): Promise<string | null> {
  const url = `https://geocoding-api.open-meteo.com/v1/search?latitude=${lat}&longitude=${lon}&count=1&language=en&format=json`;
  const { json } = await httpGet(url);
  const first = json?.results?.[0];
  if (!first) return null;
  return [first.name, first.admin1].filter(Boolean).join(", ") || null;
}

/**
 * Current conditions for the always-on display corner. Uses Open-Meteo's global,
 * keyless current-weather feed so it works worldwide (NWS is US-only).
 */
export async function getCurrentConditions(lat: number, lon: number): Promise<CurrentConditions | null> {
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,weather_code&temperature_unit=fahrenheit`;
  const [{ status, json }, place] = await Promise.all([httpGet(url), reverseGeocode(lat, lon)]);
  if (status !== 200) return null;
  const cur = json?.current;
  const temp = Number(cur?.temperature_2m);
  const code = Number(cur?.weather_code);
  if (!Number.isFinite(temp)) return null;
  const unit = json?.current_units?.temperature_2m === "°C" ? "C" : "F";
  return {
    place,
    temperature: temp,
    unit,
    condition: WMO_CODES[code] ?? "—",
    code: Number.isFinite(code) ? code : -1,
  };
}
