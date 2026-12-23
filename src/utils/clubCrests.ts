import { isPlaceholderCrest } from '@zmnatz/usa-club-rugby-data';
import { crestSrc, resolveTeamCrest } from './crest';
import snapshot from '../../public/data/club-crests.json';

/** Each club's crest URL, by club name (scripts/generate-standings-index.ts). Part of the
 *  bundle, because every crest on the site reads it. */
export const clubCrests: Record<string, string | undefined> = snapshot;

/** Each team's crest image by team name, for the components package. A team with no real
 *  crest is left out, so it shows its initials. */
export function crestsByName(teams: { name: string; crest?: string }[]): Record<string, string> {
  const crests: Record<string, string> = {};
  for (const { name, crest } of teams) {
    const src = resolveTeamCrest(crest, name, clubCrests);
    if (src && !crests[name] && !isPlaceholderCrest(src)) crests[name] = crestSrc(src);
  }
  return crests;
}
