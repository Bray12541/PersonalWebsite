import { CloudSun } from "lucide-react";

import { ThemeText } from "@/components/public/ThemeText";
import { getWeather } from "@/lib/weather";

const FALLING: Record<string, { glyph: string; count: number }> = {
  snow: { glyph: "❄", count: 9 },
  rain: { glyph: "", count: 14 },
  storm: { glyph: "", count: 16 },
};

/** Local weather, set up in Personal Control. Shows the state, never the town. */
export async function WeatherCard() {
  const weather = await getWeather();
  if (!weather) return null;
  const falling = FALLING[weather.kind];

  return (
    <section
      id="weather"
      data-weather={weather.kind}
      className="dashboard-card weather-card motion-lift relative flex flex-col overflow-hidden p-5"
    >
      {falling ? (
        <div aria-hidden="true" className="weather-fall">
          {Array.from({ length: falling.count }, (_, index) => (
            <span
              key={index}
              style={{
                left: `${(index * 97) % 100}%`,
                animationDuration: `${(falling.glyph ? 7 : 1.1) + ((index * 37) % 5) * (falling.glyph ? 0.9 : 0.15)}s`,
                animationDelay: `${-((index * 53) % 9) * (falling.glyph ? 0.8 : 0.13)}s`,
              }}
            >
              {falling.glyph}
            </span>
          ))}
        </div>
      ) : null}

      <div className="relative flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="term-card-icon">
            <CloudSun className="h-4 w-4" strokeWidth={1.7} aria-hidden="true" />
          </span>
          <div>
            <h2 className="term-heading">
              <span aria-hidden="true" className="term-accent">
                $
              </span>
              <ThemeText hacker="weather" bunny="🌦️ Weather in the burrow" />
            </h2>
            <p className="term-label mt-1">
              <ThemeText hacker={`// ${weather.region.toLowerCase().replace(/\s+/g, "_")}`} bunny={weather.region} />
            </p>
          </div>
        </div>
      </div>

      <div className="relative mt-4 flex items-center gap-4">
        <p className="weather-temp font-bold leading-none text-[color:var(--term-bright)]">
          {weather.tempF}
          <span className="weather-unit">°F</span>
        </p>
        <div className="min-w-0">
          <p className="text-[14px] font-semibold text-[color:var(--term-bright)]">{weather.label}</p>
          <p className="mt-0.5 text-[11px] text-[color:var(--term-muted)]">
            feels like {weather.feelsF}° · H {weather.highF}° L {weather.lowF}°
          </p>
        </div>
        <span aria-hidden="true" className="weather-emoji ml-auto">
          {weather.emoji}
        </span>
      </div>

      <dl className="relative mt-4 grid grid-cols-3 gap-2 text-[11px]">
        <div className="weather-stat">
          <dt className="text-[color:var(--term-muted)]">💨 Wind</dt>
          <dd className="font-semibold text-[color:var(--term-bright)]">{weather.windMph} mph</dd>
        </div>
        <div className="weather-stat">
          <dt className="text-[color:var(--term-muted)]">💧 Humidity</dt>
          <dd className="font-semibold text-[color:var(--term-bright)]">{weather.humidity}%</dd>
        </div>
        <div className="weather-stat">
          <dt className="text-[color:var(--term-muted)]">🌅 Sunset</dt>
          <dd className="font-semibold text-[color:var(--term-bright)]">{weather.sunset ?? "—"}</dd>
        </div>
      </dl>

      {weather.hours.length > 1 ? (
        <ol className="relative mt-4 flex justify-between border-t border-[color:var(--term-line-soft)] pt-3">
          {weather.hours.map((hour, index) => (
            <li
              key={`${hour.label}-${index}`}
              className={`flex-1 text-center text-[11px] ${
                index === 0 ? "text-[color:var(--term-accent)]" : "text-[color:var(--term-muted)]"
              }`}
            >
              {hour.label}
              <span aria-hidden="true" className="my-1 block text-[18px] leading-none">
                {hour.emoji}
              </span>
              <span className="font-semibold text-[color:var(--term-bright)]">{hour.tempF}°</span>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}
