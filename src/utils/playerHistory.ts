import type { PlayerHistory } from '@zmnatz/usa-club-rugby-data';

/** A player's history (`readPlayerHistory`), with each game's competition by fixture id, for
 *  its link. */
export interface PlayerSnapshot extends PlayerHistory {
  compIds: Record<string, string>;
}

/** A player's page, by the base CMS id (the data package's `playerKey`). */
export function playerPath(id: string): string {
  return `/player/${encodeURIComponent(id)}`;
}
