// Personal Control titles episodes as "Series · S01E02 · Episode name".
// Group only the videos already authorized for the current tab.
export function groupEpisodes<T extends { title: string }>(videos: T[]) {
  const movies: T[] = [];
  const shows = new Map<string, Map<number, { number: number; video: T }[]>>();
  for (const video of videos) {
    const match = /^(.+?) · S(\d{1,2})E(\d{1,3})(?: · |$)/i.exec(video.title);
    if (!match) {
      movies.push(video);
      continue;
    }
    const name = match[1]!;
    const season = Number(match[2]);
    const seasons = shows.get(name) ?? new Map<number, { number: number; video: T }[]>();
    const episodes = seasons.get(season) ?? [];
    episodes.push({ number: Number(match[3]), video });
    seasons.set(season, episodes);
    shows.set(name, seasons);
  }
  const series = Array.from(shows, ([name, groups]) => ({
    name,
    seasons: Array.from(groups, ([season, rows]) => ({
      season,
      episodes: rows.sort((a, b) => a.number - b.number).map((row) => row.video),
    })).sort((a, b) => a.season - b.season),
  }));
  return { movies, series };
}
