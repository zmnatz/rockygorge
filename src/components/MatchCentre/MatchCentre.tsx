import { useState } from 'react';
import Box from '@mui/material/Box';
import MuiLink from '@mui/material/Link';
import features from '@config/features.yml';
import { MatchCenter } from '@zmnatz/usa-club-rugby-components';
import { matchUrl } from '@zmnatz/usa-club-rugby-data';
import { ClubRugbyLinks } from '@/components/ClubRugbyLinks';
import type { Match } from '@/components/Scores/useMatch';
import { VenueDialog } from '@/components/Scores/VenueDialog';
import { formatStartDate } from '@/utils/calendar';
import { crestsByName } from '@/utils/clubCrests';
import { playerPath } from '@/utils/playerHistory';

interface MatchCentreProps {
  match: Match;
  // Optional venue, which opens the map and weather.
  location?: string;
  // Optional kickoff, when the calendar has a better one than the feed.
  kickoff?: string;
}

export function MatchCentre({ match, location, kickoff }: MatchCentreProps) {
  const [mapOpen, setMapOpen] = useState(false);
  const { detail } = match;
  const fixture = { ...match.fixture, dateTime: kickoff ?? match.fixture.dateTime };

  return (
    <Box
      data-testid="match-centre"
      sx={{ py: { xs: 2, md: 4 }, px: { xs: 2, md: 3 }, maxWidth: { xs: '100%', lg: 1400, xl: 1800 }, mx: 'auto' }}
    >
      <ClubRugbyLinks>
        <MatchCenter
          fixture={fixture}
          detail={detail}
          clubs={{}}
          crests={crestsByName([fixture.homeTeam, fixture.awayTeam])}
          playerHref={features.playerLinks ? playerPath : undefined}
          links={
            <Box
              component="span"
              sx={{ display: 'flex', flexWrap: 'wrap', justifyContent: 'center', columnGap: 2, rowGap: 0.5 }}
            >
              {/* The package shows the time in UTC, so the visitor's own goes here. */}
              <span>Kickoff {formatStartDate(fixture.dateTime)}</span>
              {location && (
                <MuiLink component="button" type="button" variant="body2" onClick={() => setMapOpen(true)}>
                  Map: {location}
                </MuiLink>
              )}
              <MuiLink
                variant="body2"
                href={matchUrl(fixture.id, 'rocky-gorge-rugby')}
                target="_blank"
                rel="noopener noreferrer"
              >
                View on Rugby Xplorer
              </MuiLink>
            </Box>
          }
        />
      </ClubRugbyLinks>
      {location && (
        <VenueDialog location={location} start={fixture.dateTime} open={mapOpen} onClose={() => setMapOpen(false)} />
      )}
    </Box>
  );
}
