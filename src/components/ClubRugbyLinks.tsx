import NextLink from 'next/link';
import type { ReactNode } from 'react';
import Box from '@mui/material/Box';
import type { SxProps, Theme } from '@mui/material/styles';
import { EligibilityLinksProvider, type EligibilityRoutes } from '@zmnatz/usa-club-rugby-components';
import { ELIGIBILITY_SITE } from '@/utils/eligibilitySite';
import { playerPath } from '@/utils/playerHistory';

const ROUTES: EligibilityRoutes = {
  club: (clubKey) => `${ELIGIBILITY_SITE}/club/${clubKey}/`,
  player: playerPath,
  methodology: () => `${ELIGIBILITY_SITE}/methodology/`,
};

// Where the package's own styles don't suit this site's theme.
const SX: SxProps<Theme> = {
  // The theme insets cards on a phone; these fill the page.
  '& .MuiCard-root': { mx: 0, mb: 0 },
  // The theme's table headings are white on blue.
  '& .MuiTableCell-head': { bgcolor: 'primary.light' },
  '& .MuiTableCell-head .MuiTableSortLabel-root, & .MuiTableCell-head .MuiTableSortLabel-icon': {
    color: 'inherit',
  },
  // Player links in a table are plain anchors, which would be the browser's blue.
  '& th a:not(.MuiLink-root)': { color: 'primary.main' },
  '& th a:not(.MuiLink-root):hover': { textDecoration: 'underline' },
  // Fixes components 0.9.0: the hidden "(didn't come on)" after a substitute's name is meant
  // to be 1px, but `sx` reads 1 as 100%, which makes the page scroll sideways.
  '& [aria-label$="team sheet"] li > span.MuiBox-root:last-child': { width: '1px', height: '1px' },
};

// What the components package needs around its components. It goes around each use rather
// than the whole app, because it also adds print styles that hide buttons and form fields.
export function ClubRugbyLinks({ children }: { children: ReactNode }) {
  return (
    <EligibilityLinksProvider Link={NextLink} routes={ROUTES}>
      <Box sx={SX}>{children}</Box>
    </EligibilityLinksProvider>
  );
}
