import type { NextApiRequest, NextApiResponse } from 'next';
import { type League, readLeague, REVALIDATE_SECONDS } from '@/utils/clubRugbyServer';

// Parts of the league the standings page isn't built with, for the browser:
//   ?season=2025/2026          that season's fixtures and tables
//   ?season=2025/2026&leaders  its scoring leaders
//   ?match=<fixture id>        one fixture, in any season
// Cached by the CDN. After an hour the old copy is still served while a new one is made, and
// for up to a day if that fails.
const CACHE_CONTROL = `public, s-maxage=${REVALIDATE_SECONDS}, stale-while-revalidate=86400, stale-if-error=86400`;

function find({ seasons, leaders }: League, query: NextApiRequest['query']) {
  const { season, match } = query;
  if (typeof match === 'string') {
    return Object.values(seasons)
      .flatMap(({ fixtures }) => fixtures)
      .find(({ id }) => id === match);
  }
  const from = 'leaders' in query ? leaders : seasons;
  return typeof season === 'string' && Object.hasOwn(from, season) ? from[season] : undefined;
}

export default async function handler(req: NextApiRequest, res: NextApiResponse) {
  let league: League;
  try {
    league = await readLeague();
  } catch {
    return res.status(502).json({ error: 'The standings could not be read.' });
  }
  const found = find(league, req.query);
  res.setHeader('Cache-Control', found ? CACHE_CONTROL : 'public, s-maxage=60');
  return found ? res.status(200).json(found) : res.status(404).json({ error: 'Not found.' });
}
