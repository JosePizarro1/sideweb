type LyricLine = { time: number; text: string };

type CatalogTrack = {
  trackName: string;
  artistName: string;
  duration: number;
  syncedLyrics: string | null;
};

export function parseLyrics(source = ''): LyricLine[] {
  return source.split(/\r?\n/).flatMap((line) => {
    const timestamps = [...line.matchAll(/\[(\d+):([0-5]\d)(?:[.:](\d{1,3}))?\]/g)];
    const lastTimestamp = timestamps.at(-1);
    if (!lastTimestamp) return [];
    const text = line.slice(lastTimestamp.index + lastTimestamp[0].length).trim();

    return timestamps.map(([, minutes, seconds, fraction]) => ({
      time: Number(minutes) * 60 + Number(seconds) + Number(`0.${fraction ?? '0'}`),
      text,
    }));
  }).sort((first, second) => first.time - second.time);
}

export async function loadCatalogLyrics(): Promise<Partial<Record<'es' | 'ko', LyricLine[]>>> {
  const query = new URLSearchParams({ track_name: 'Best of Me', artist_name: 'BTS' });
  const response = await fetch(`https://lrclib.net/api/search?${query}`, {
    headers: { 'Lrclib-Client': `Surprise BTS Isabel (${location.origin})` },
    signal: AbortSignal.timeout(5000),
  });
  if (!response.ok) return {};

  const tracks: CatalogTrack[] = await response.json();
  if (!Array.isArray(tracks)) return {};

  const versions = tracks.filter((track) =>
    track.artistName?.trim().toLowerCase() === 'bts' &&
    Math.abs(track.duration - 227) <= 3 &&
    typeof track.syncedLyrics === 'string',
  );
  const original = versions.find((track) => /^best of me$/i.test(track.trackName?.trim()));
  const spanish = versions.find((track) => /^best of me.*(?:español|spanish)/i.test(track.trackName?.trim()));

  return { es: parseLyrics(spanish?.syncedLyrics ?? undefined), ko: parseLyrics(original?.syncedLyrics ?? undefined) };
}

export async function translateLyric(text: string): Promise<string> {
  const source = /[가-힣]/.test(text) ? 'ko' : 'en';
  const query = new URLSearchParams({ q: text, langpair: source + '|es' });
  const response = await fetch(`https://api.mymemory.translated.net/get?${query}`, {
    signal: AbortSignal.timeout(4500),
    referrerPolicy: 'no-referrer',
  });
  if (!response.ok) return '';

  const result = await response.json();
  return Number(result.responseStatus) === 200 && typeof result.responseData?.translatedText === 'string'
    ? result.responseData.translatedText
    : '';
}
