export const movieCategories = [
  "Barbie",
  "Disney & Pixar",
  "Horror Movies",
  "Sci-Fi & Adventure",
  "Comedy",
  "Documentaries",
  "TV Shows",
  "Other Movies",
] as const;

export type MovieCategory = (typeof movieCategories)[number];

export function movieCategory(video: { title: string; category?: string | null }): MovieCategory {
  const override = movieCategories.find((name) => name === video.category);
  if (override) return override;
  const title = video.title.trim();
  if (/ · S\d{1,2}E\d{1,3}(?: · |$)/i.test(title)) return "TV Shows";
  if (/^barbie\b/i.test(title)) return "Barbie";
  if (/^(?:cars|inside out|moana|bolt|big hero 6|wall[- ]?e|zootopia|toy story|frozen|encanto|tangled|finding nemo|finding dory|the incredibles|the lion king|ratatouille|monsters inc|coco|lilo (?:and|&) stitch)\b/i.test(title)) return "Disney & Pixar";
  if (/^(?:obsession|scary movie|the conjuring|scream|insidious|a quiet place|the nun|final destination|sinister|annabelle)\b/i.test(title)) return "Horror Movies";
  if (/^(?:project hail mary|the odyssey|interstellar|star wars|dune|avatar|jurassic (?:park|world))\b/i.test(title)) return "Sci-Fi & Adventure";
  if (/^home alone\b/i.test(title)) return "Comedy";
  if (/^you can see everything\b/i.test(title)) return "Documentaries";
  return "Other Movies";
}
