import { useRouter } from 'next/router';
import Head from 'next/head';
import Box from '@mui/material/Box';
import CircularProgress from '@mui/material/CircularProgress';
import Typography from '@mui/material/Typography';
import { visuallyHidden } from '@mui/utils';
import { useMatch } from '@/components/Scores/useMatch';
import { MatchCentre } from '@/components/MatchCentre';

export default function GamePage() {
  const router = useRouter();
  const { id, comp, season } = router.query;
  const matchId = typeof id === 'string' ? id : undefined;

  const { data, isLoading, error } = useMatch(
    matchId,
    // Given by a player page; otherwise the match is looked up by its id.
    matchId && typeof comp === 'string' && comp && typeof season === 'string' && season
      ? { id: comp, season, fixture: matchId, sourceType: '2' }
      : undefined
  );

  if (!router.isReady || isLoading) {
    return (
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          minHeight: '80vh',
        }}
      >
        <CircularProgress />
      </Box>
    );
  }

  if (error || !data || !matchId) {
    return (
      <Box
        sx={{
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          minHeight: '80vh',
        }}
      >
        <Typography variant="h6">Game not found or failed to load.</Typography>
      </Box>
    );
  }

  const { fixture: game } = data;

  return (
    <>
      <Head>
        <title>{`${game.homeTeam.name} vs ${game.awayTeam.name} | Rocky Gorge Rugby`}</title>
        <meta
          name="description"
          content={`${game.homeTeam.name} ${game.homeTeam.score} - ${game.awayTeam.score} ${game.awayTeam.name}: lineups, scores and match events.`}
        />
      </Head>
      <Typography variant="h4" component="h1" sx={visuallyHidden}>
        {game.homeTeam.name} vs {game.awayTeam.name}
      </Typography>
      <MatchCentre match={data} />
    </>
  );
}
