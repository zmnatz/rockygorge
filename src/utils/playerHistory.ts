// Where the player snapshots and pages live. The histories themselves are calculated by
// the club rugby data package (`aggregatePlayerHistory`).

import type { PlayerHistory } from '@zmnatz/usa-club-rugby-data';

/** A player's saved history, with each game's competition by fixture id, for its link. */
export interface PlayerSnapshot extends PlayerHistory {
  compIds: Record<string, string>;
}

// Under public/; the script writes it, and the player page reads it on the server.
export const PLAYERS_SNAPSHOT_DIR = 'data/players';

// Per-player snapshot path, shared by the build script and the player page.
export function playerSnapshotFile(id: string): string {
  return `${encodeURIComponent(id)}.json`;
}

/** A player's page, by the base CMS id (the data package's `playerKey`). */
export function playerPath(id: string): string {
  return `/player/${encodeURIComponent(id)}`;
}
