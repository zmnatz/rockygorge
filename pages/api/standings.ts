import type { NextApiRequest, NextApiResponse } from 'next';
import { club, readStandings, REVALIDATE_SECONDS } from '@/utils/clubRugbyServer';

// Parts of the league the standings page isn't built with, for the browser:
//   ?season=2025/2026          that season's fixtures and tables
//   ?season=2025/2026&leaders  its scoring leaders
//   ?match=<fixture id>        one fixture, in any season
// Cached by the CDN. After an hour the old copy is still served while a new one is made, and
// for up to a day if that fails.
const CACHE_CONTROL = `public, s-maxage=${REVALIDATE_SECONDS}, stale-while-revalidate=86400, stale-if-error=86400`;

async function find({ season: name, match, leaders }: NextApiRequest['query']) {
  if (typeof match === 'string') {
    return (await club.standings()).seasons.flatMap(({ fixtures }) => fixtures).find(({ id }) => id === match);
  }
  if (typeof name !== 'string') return undefined;
  const { season } = await readStandings(name);
  return season && leaders !== undefined ? club.leaders(name) : season;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  let found: Awaited<ReturnType<typeof find>>;
  try {
    found = await find(req.query);
  } catch {
    return res.status(502).json({ error: 'The standings could not be read.' });
  }
  res.setHeader('Cache-Control', found ? CACHE_CONTROL : 'public, s-maxage=60');
  return found ? res.status(200).json(found) : res.status(404).json({ error: 'Not found.' });
}
