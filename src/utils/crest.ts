import { isPlaceholderCrest } from '@zmnatz/usa-club-rugby-data';

/** A crest's image, small and in the browser's best format from Netlify's image CDN, which
 *  netlify.toml allows to read the CMS's crests. Elsewhere it is the CMS's own. */
export function crestSrc(url: string | undefined | null): string {
  if (!url) return '';
  return process.env.IMAGE_CDN ? `/.netlify/images?${new URLSearchParams({ url, w: '96', h: '96', fit: 'contain' })}` : url;
}

/** Each team's crest image by team name, for the components package. A team with no real
 *  crest is left out, so it shows its initials. */
export function crestsByName(teams: { name: string; crest?: string }[]): Record<string, string> {
  const crests: Record<string, string> = {};
  for (const { name, crest } of teams) {
    if (crest && !crests[name] && !isPlaceholderCrest(crest)) crests[name] = crestSrc(crest);
  }
  return crests;
}

// Short code for avatar fallbacks, e.g. "Rocky Gorge MD3" -> "RGM".
export function teamAbbreviation(teamName: string): string {
  const letters = teamName
    .split(/\s+/)
    .map((word) => word.replace(/[^A-Za-z]/g, '').charAt(0))
    .join('')
    .toUpperCase();
  return (letters.slice(0, 3) || '?').padEnd(2, '•');
}
