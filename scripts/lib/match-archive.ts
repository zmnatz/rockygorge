import fs from 'node:fs';
import path from 'node:path';
import { type MatchCentreData, seasonFile } from '@zmnatz/usa-club-rugby-data';
import { syncDir } from './snapshot-freshness';

// The raw match-centre data for every played match, by season then fixture id,
// so snapshots are calculated locally instead of downloaded again. null records a
// match the CMS has no details for, so it isn't asked again. Committed under
// .cache/matches and refreshed by the player job. See docs/snapshots.md.
export type MatchArchive = Record<string, Record<string, MatchCentreData | null>>;

export const MATCH_ARCHIVE_DIR = path.join('.cache', 'matches');

interface ArchiveFixture {
  id: string;
  season: string;
}

/** The matches to download: every one from `refreshFrom` on, since the current
 *  season can still be corrected, and any locked-season match not yet stored.
 *  An empty `refreshFrom` downloads everything. */
export function matchesToFetch<Fixture extends ArchiveFixture>(
  fixtures: Fixture[],
  archive: MatchArchive,
  refreshFrom: string,
): Fixture[] {
  return fixtures.filter(
    (fixture) => fixture.season >= refreshFrom || !(fixture.id in (archive[fixture.season] ?? {})),
  );
}

/** The archive after a download: locked seasons keep what they had plus anything
 *  new. Seasons from `refreshFrom` on hold only what was just downloaded for the
 *  scheduled competitions, so a fixture dropped from the schedule goes too. Matches of
 *  competitions that aren't scheduled any more stay as they were, for the player pages. */
export function updateArchive(
  archive: MatchArchive,
  fetched: Map<string, { season: string; match: MatchCentreData | null }>,
  refreshFrom: string,
  scheduled: Set<string>,
): MatchArchive {
  const next: MatchArchive = {};
  for (const [season, matches] of Object.entries(archive)) {
    next[season] =
      season < refreshFrom
        ? { ...matches }
        : Object.fromEntries(
            Object.entries(matches).filter(([, match]) => match && !scheduled.has(match.fixture.compId)),
          );
  }
  for (const [id, { season, match }] of fetched) {
    next[season] = { ...next[season], [id]: match };
  }
  return next;
}

/** Every stored match, leaving out those with no details. */
export function archivedMatches(archive: MatchArchive): MatchCentreData[] {
  return Object.values(archive).flatMap((matches) => Object.values(matches).filter((match) => match !== null));
}

export function readMatchArchive(dir: string): MatchArchive {
  if (!fs.existsSync(dir)) return {};
  const archive: MatchArchive = {};
  for (const name of fs.readdirSync(dir)) {
    const { season, matches } = JSON.parse(fs.readFileSync(path.join(dir, name), 'utf-8'));
    archive[season] = matches;
  }
  return archive;
}

/** Writes one file per season, a match per line in fixture-id order so a season's
 *  diff shows only the matches that changed. Returns whether anything changed. */
export function writeMatchArchive(dir: string, archive: MatchArchive): boolean {
  const files: Record<string, string> = {};
  for (const [season, matches] of Object.entries(archive)) {
    const lines = Object.keys(matches)
      .sort()
      .map((id) => `${JSON.stringify(id)}:${JSON.stringify(matches[id])}`);
    files[seasonFile(season)] =
      `{"season":${JSON.stringify(season)},"matches":{\n${lines.join(',\n')}\n}}\n`;
  }
  return syncDir(dir, files);
}
