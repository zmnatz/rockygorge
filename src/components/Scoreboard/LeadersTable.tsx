import { useState } from 'react';
import { CompetitionLeaders } from '@zmnatz/usa-club-rugby-components';
import {
  type CompetitionLeaders as Leaders,
  DEFAULT_LEADER_FILTERS,
  type LeaderFilters,
  leaderTeams,
} from '@zmnatz/usa-club-rugby-data';
import Typography from '@mui/material/Typography';
import { ALL, type CapitalFixture } from '@/api/capital';
import { ClubRugbyLinks } from '@/components/ClubRugbyLinks';
import { crestsByName } from '@/utils/clubCrests';
import { playerPath } from '@/utils/playerHistory';

// One division's scoring leaders. The team filter is the page's, and a team links to its
// standings in the same season and division.
export function LeadersTable({
  leaders,
  compId,
  season,
  selectedTeamNames,
  fixtures,
  onTeamChange,
}: {
  leaders: Leaders;
  compId: string;
  season: string;
  selectedTeamNames: string[];
  /** The division's fixtures, the source of team crests. */
  fixtures: CapitalFixture[];
  /** Given a team's name, or an empty string for every team. */
  onTeamChange: (team: string) => void;
}) {
  const [filters, setFilters] = useState<LeaderFilters>(DEFAULT_LEADER_FILTERS);
  const teams = leaderTeams(leaders);
  const team = teams.find((name) => selectedTeamNames.includes(name)) ?? '';

  if (!team && teams.length > 0 && !selectedTeamNames.includes(ALL)) {
    return (
      <Typography variant="body2" color="text.secondary" sx={{ py: 4, textAlign: 'center' }}>
        No scoring leaders for the selected team in this division.
      </Typography>
    );
  }
  return (
    <ClubRugbyLinks>
      <CompetitionLeaders
        leaders={leaders}
        // Keyed by name rather than club, as the links are to a team's standings here.
        clubs={Object.fromEntries(teams.map((name) => [name, name]))}
        clubHref={(name) => `/standings?${new URLSearchParams({ season, comp: compId, team: name })}`}
        crests={crestsByName(fixtures.flatMap(({ homeTeam, awayTeam }) => [homeTeam, awayTeam]))}
        playerHref={playerPath}
        filters={{ ...filters, team }}
        onFiltersChange={(next) => {
          setFilters(next);
          if (next.team !== team) onTeamChange(next.team);
        }}
      />
    </ClubRugbyLinks>
  );
}
