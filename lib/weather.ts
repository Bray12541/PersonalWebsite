import "server-only";

import { readControlSettings } from "@/lib/control";

// Local weather for the public weather card, from Open-Meteo (free, no key).
// The town comes from the private control settings (set in the Personal
// Control app). Only the state or country, never the town or coordinates,
// is passed on to the page. Forecasts are cached for 15 minutes.

const GEOCODE_URL = "https://geocoding-api.open-meteo.com/v1/search";
const FORECAST_URL = "https://api.open-meteo.com/v1/forecast";
const FRESH_MS = 15 * 60_000;
/** After a failed refresh, keep showing the last forecast this long. */
const STALE_MS = 2 * 60 * 60_000;

export type WeatherKind = "clear" | "cloud" | "fog" | "rain" | "snow" | "storm";

export type WeatherHour = { label: string; emoji: string; tempF: number };

export type Weather = {
  /** State (or country) only, e.g. "Pennsylvania". */
  region: string;
  tempF: number;
  feelsF: number;
  highF: number;
  lowF: number;
  label: string;
  emoji: string;
  kind: WeatherKind;
  windMph: number;
  humidity: number;
  sunset: string | null;
  hours: WeatherHour[];
};

type Place = { name: string; region: string; latitude: number; longitude: number };

const STATES: Record<string, string> = {
  AL: "Alabama", AK: "Alaska", AZ: "Arizona", AR: "Arkansas", CA: "California",
  CO: "Colorado", CT: "Connecticut", DE: "Delaware", FL: "Florida", GA: "Georgia",
  HI: "Hawaii", ID: "Idaho", IL: "Illinois", IN: "Indiana", IA: "Iowa",
  KS: "Kansas", KY: "Kentucky", LA: "Louisiana", ME: "Maine", MD: "Maryland",
  MA: "Massachusetts", MI: "Michigan", MN: "Minnesota", MS: "Mississippi",
  MO: "Missouri", MT: "Montana", NE: "Nebraska", NV: "Nevada", NH: "New Hampshire",
  NJ: "New Jersey", NM: "New Mexico", NY: "New York", NC: "North Carolina",
  ND: "North Dakota", OH: "Ohio", OK: "Oklahoma", OR: "Oregon", PA: "Pennsylvania",
  RI: "Rhode Island", SC: "South Carolina", SD: "South Dakota", TN: "Tennessee",
  TX: "Texas", UT: "Utah", VT: "Vermont", VA: "Virginia", WA: "Washington",
  WV: "West Virginia", WI: "Wisconsin", WY: "Wyoming",
};

const placeCache = new Map<string, Place | null>();
let weatherCache: { place: string; at: number; value: Weather } | null = null;
let inflight: Promise<Weather | null> | null = null;

export function resetWeatherCache() {
  weatherCache = null;
}

async function getJson(url: string) {
  const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(6_000) });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return (await response.json()) as Record<string, unknown>;
}

/** "Springfield, PA" → the best match, preferring the given state. */
export async function findWeatherPlace(input: string): Promise<Place | null> {
  const key = input.trim().toLowerCase();
  if (!key) return null;
  if (placeCache.has(key)) return placeCache.get(key) ?? null;

  const [town, hint = ""] = input.split(",").map((part) => part.trim());
  const wanted = (STATES[hint.toUpperCase()] ?? hint).toLowerCase();
  try {
    const data = await getJson(
      `${GEOCODE_URL}?name=${encodeURIComponent(town ?? "")}&count=10&language=en&format=json`,
    );
    const results = Array.isArray(data.results) ? (data.results as Record<string, unknown>[]) : [];
    const pick =
      results.find(
        (item) =>
          wanted &&
          (String(item.admin1 ?? "").toLowerCase() === wanted ||
            String(item.country ?? "").toLowerCase() === wanted),
      ) ?? results[0];
    const place: Place | null =
      pick && typeof pick.latitude === "number" && typeof pick.longitude === "number"
        ? {
            name: String(pick.name ?? town),
            region: String(pick.admin1 ?? pick.country ?? ""),
            latitude: pick.latitude,
            longitude: pick.longitude,
          }
        : null;
    placeCache.set(key, place);
    return place;
  } catch {
    return null;
  }
}

/** WMO weather code → words, emoji and the card's falling effect. */
function describe(code: number, isDay: boolean): { label: string; emoji: string; kind: WeatherKind } {
  if (code === 0) return { label: "Clear", emoji: isDay ? "☀️" : "🌙", kind: "clear" };
  if (code === 1) return { label: "Mostly clear", emoji: isDay ? "🌤️" : "🌙", kind: "clear" };
  if (code === 2) return { label: "Partly cloudy", emoji: isDay ? "⛅" : "☁️", kind: "cloud" };
  if (code === 3) return { label: "Cloudy", emoji: "☁️", kind: "cloud" };
  if (code === 45 || code === 48) return { label: "Foggy", emoji: "🌫️", kind: "fog" };
  if (code >= 51 && code <= 55) return { label: "Drizzle", emoji: "🌦️", kind: "rain" };
  if (code === 56 || code === 57) return { label: "Freezing drizzle", emoji: "🌧️", kind: "rain" };
  if (code === 61) return { label: "Light rain", emoji: "🌧️", kind: "rain" };
  if (code === 63) return { label: "Rain", emoji: "🌧️", kind: "rain" };
  if (code === 65) return { label: "Heavy rain", emoji: "🌧️", kind: "rain" };
  if (code === 66 || code === 67) return { label: "Freezing rain", emoji: "🌧️", kind: "rain" };
  if (code === 71) return { label: "Light snow", emoji: "🌨️", kind: "snow" };
  if (code === 73) return { label: "Snow", emoji: "🌨️", kind: "snow" };
  if (code === 75) return { label: "Heavy snow", emoji: "❄️", kind: "snow" };
  if (code === 77) return { label: "Snow grains", emoji: "🌨️", kind: "snow" };
  if (code >= 80 && code <= 82) return { label: "Rain showers", emoji: "🌦️", kind: "rain" };
  if (code === 85 || code === 86) return { label: "Snow showers", emoji: "🌨️", kind: "snow" };
  if (code >= 95) return { label: "Thunderstorm", emoji: "⛈️", kind: "storm" };
  return { label: "Cloudy", emoji: "☁️", kind: "cloud" };
}

/** "2026-12-09T16:41" (already local to the place) → "4:41 PM". */
function clockText(iso: string) {
  const match = /T(\d{2}):(\d{2})/.exec(iso);
  if (!match) return null;
  const hour = Number(match[1]);
  const suffix = hour >= 12 ? "PM" : "AM";
  return `${hour % 12 || 12}:${match[2]} ${suffix}`;
}

function hourText(iso: string) {
  const match = /T(\d{2})/.exec(iso);
  if (!match) return "";
  const hour = Number(match[1]);
  return `${hour % 12 || 12} ${hour >= 12 ? "PM" : "AM"}`;
}

const num = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);

async function fetchWeather(place: Place): Promise<Weather> {
  const query = new URLSearchParams({
    latitude: place.latitude.toFixed(3),
    longitude: place.longitude.toFixed(3),
    current:
      "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day",
    hourly: "temperature_2m,weather_code,is_day",
    daily: "temperature_2m_max,temperature_2m_min,sunset",
    temperature_unit: "fahrenheit",
    wind_speed_unit: "mph",
    timezone: "auto",
    forecast_days: "2",
  });
  const data = await getJson(`${FORECAST_URL}?${query}`);
  const current = (data.current ?? {}) as Record<string, unknown>;
  const hourly = (data.hourly ?? {}) as Record<string, unknown[]>;
  const daily = (data.daily ?? {}) as Record<string, unknown[]>;

  const now = describe(num(current.weather_code), current.is_day !== 0);
  const times = (hourly.time ?? []) as string[];
  const currentHour = String(current.time ?? "").slice(0, 13);
  const start = Math.max(0, times.findIndex((time) => time.slice(0, 13) === currentHour));
  const hours: WeatherHour[] = [];
  for (let index = start; index < times.length && hours.length < 6; index += 1) {
    const look = describe(num(hourly.weather_code?.[index]), hourly.is_day?.[index] !== 0);
    hours.push({
      label: hours.length === 0 ? "Now" : hourText(times[index] ?? ""),
      emoji: look.emoji,
      tempF: Math.round(hours.length === 0 ? num(current.temperature_2m) : num(hourly.temperature_2m?.[index])),
    });
  }

  return {
    region: place.region,
    tempF: Math.round(num(current.temperature_2m)),
    feelsF: Math.round(num(current.apparent_temperature)),
    highF: Math.round(num(daily.temperature_2m_max?.[0])),
    lowF: Math.round(num(daily.temperature_2m_min?.[0])),
    label: now.label,
    emoji: now.emoji,
    kind: now.kind,
    windMph: Math.round(num(current.wind_speed_10m)),
    humidity: Math.round(num(current.relative_humidity_2m)),
    sunset: typeof daily.sunset?.[0] === "string" ? clockText(daily.sunset[0] as string) : null,
    hours,
  };
}

/** The current weather for the owner's town, or null when none is set. */
export async function getWeather(): Promise<Weather | null> {
  const placeName = readControlSettings().weatherPlace;
  if (!placeName) return null;

  const cached = weatherCache?.place === placeName ? weatherCache : null;
  if (cached && Date.now() - cached.at < FRESH_MS) return cached.value;
  if (inflight) return inflight;

  inflight = (async () => {
    try {
      const place = await findWeatherPlace(placeName);
      if (!place) return null;
      const value = await fetchWeather(place);
      weatherCache = { place: placeName, at: Date.now(), value };
      return value;
    } catch {
      return cached && Date.now() - cached.at < STALE_MS ? cached.value : null;
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}
