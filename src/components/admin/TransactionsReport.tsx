import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Alert,
  Box,
  Button,
  CircularProgress,
  Container,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TableSortLabel,
  TextField,
  Typography,
} from '@mui/material';
import { useRequireAuth } from '@/components/RequireAuth';
import { useTransactions } from '@/api/transactions';
import { post } from '@zmnatz/usa-club-rugby-data';
import { downloadCsv, toCsv } from '@zmnatz/usa-club-rugby-data';
import { MAX_RANGE_DAYS, countDays } from '@/utils/date-range';
import { itemMatcher, itemSlugsMatching, matchBySlug } from '@/utils/item-match';
import { reduceTransactionsToLedgerDraft } from '@/utils/dues-ledger';
import { compareValues } from '@zmnatz/usa-club-rugby-data';

import type { DateRange } from '@/types/date-range';
import type { StoreItem } from '@/types/data';
import type { PaypalTransaction } from '@/types/paypal';

interface TransactionColumn {
  key: keyof PaypalTransaction;
  label: string;
  numeric?: boolean;
}

const COLUMNS: TransactionColumn[] = [
  { key: 'date', label: 'Date' },
  { key: 'name', label: 'Name' },
  { key: 'email', label: 'Email' },
  { key: 'type', label: 'Type' },
  { key: 'status', label: 'Status' },
  { key: 'itemTitle', label: 'Item Title' },
  { key: 'itemSlug', label: 'Item Slug' },
  { key: 'gross', label: 'Gross', numeric: true },
  { key: 'fee', label: 'Fee', numeric: true },
  { key: 'net', label: 'Net', numeric: true },
  { key: 'txnId', label: 'Txn ID' },
];

/** Columns that default to newest/largest-first when first sorted. */
const DEFAULT_DESC_KEYS = new Set<keyof PaypalTransaction>(['date', 'net']);

function toDateInput(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function defaultDateRange(): DateRange {
  const end = new Date();
  const start = new Date(end);
  start.setDate(start.getDate() - 30);
  return { start: toDateInput(start), end: toDateInput(end) };
}

interface SortState {
  key: keyof PaypalTransaction;
  direction: 'asc' | 'desc';
}

/** Render a cell's value; money columns are fixed to two decimal places. */
function formatCell(txn: PaypalTransaction, col: TransactionColumn): string {
  return col.numeric ? (txn[col.key] as number).toFixed(2) : String(txn[col.key]);
}

const NO_STORE_ITEMS: StoreItem[] = [];

export interface TransactionsReportProps {
  title: string;
  subtitle: string;
  /** Value the free-text filter input starts with (used when the report is not
   *  scoped to a Store Item), e.g. a store item's description. */
  initialFilter?: string;
  /** The Store Item the report is about. Transactions carrying its slug are
   *  always shown, even when the free-text filter would exclude them. */
  item?: StoreItem;
  /** When true (with `item`), only transactions attributed to the item by the
   *  Item Match rule are shown and the free-text filter is hidden. */
  scoped?: boolean;
  /** Store Items the free-text filter can match by name: a search for an
   *  item's title or description also finds its transactions by slug. */
  storeItems?: StoreItem[];
  /** Prefix used for the exported CSV filename. */
  fileStem?: string;
}

export function TransactionsReport({
  title,
  subtitle,
  initialFilter,
  item,
  scoped = false,
  storeItems = NO_STORE_ITEMS,
  fileStem,
}: TransactionsReportProps) {
  const { getAccessToken } = useRequireAuth();
  const [start, setStart] = useState('');
  const [end, setEnd] = useState('');
  const [range, setRange] = useState<DateRange | null>(null);
  const [filter, setFilter] = useState(initialFilter ?? '');
  const [sort, setSort] = useState<SortState>({ key: 'date', direction: 'desc' });
  const [syncing, setSyncing] = useState(false);
  const [syncMessage, setSyncMessage] = useState<{ severity: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    const defaults = defaultDateRange();
    setStart(defaults.start);
    setEnd(defaults.end);
  }, []);

  const { data = [], isPending, isFetching, error } = useTransactions(
    range ?? { start: '', end: '' },
    getAccessToken,
  );

  const rangeError = useMemo(() => {
    if (!start || !end) return '';
    return countDays({ start, end }) > MAX_RANGE_DAYS
      ? `Date range may not exceed ${MAX_RANGE_DAYS} days.`
      : '';
  }, [start, end]);

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    if (!start || !end || rangeError) return;
    setRange({ start, end });
  };

  const visible = useMemo(() => {
    if (scoped && item) return data.filter(itemMatcher(item));
    const query = filter.trim().toLowerCase();
    const slugsByName = itemSlugsMatching(storeItems, query);
    return data.filter((txn) => {
      const bySlug = item ? matchBySlug(txn, item.slug) : null;
      if (bySlug !== null) return bySlug;
      if (!query) return true;
      if (txn.itemSlug && slugsByName.has(txn.itemSlug)) return true;
      return (
        txn.name.toLowerCase().includes(query) ||
        txn.email.toLowerCase().includes(query) ||
        txn.itemTitle.toLowerCase().includes(query)
      );
    });
  }, [data, filter, item, scoped, storeItems]);

  const sorted = useMemo(() => {
    const { key, direction } = sort;
    return [...visible].sort((a, b) => compareValues(a[key], b[key], direction));
  }, [visible, sort]);

  const totalNet = useMemo(
    () => visible.reduce((sum, txn) => sum + txn.net, 0),
    [visible],
  );

  const handleSort = (key: keyof PaypalTransaction) => {
    setSort((prev) =>
      prev.key === key
        ? { key, direction: prev.direction === 'asc' ? 'desc' : 'asc' }
        : { key, direction: DEFAULT_DESC_KEYS.has(key) ? 'desc' : 'asc' },
    );
  };

  const handleExport = () => {
    const rows = sorted.map((txn) =>
      COLUMNS.reduce<Record<string, string>>((row, col) => {
        row[col.key] = formatCell(txn, col);
        return row;
      }, {}),
    );
    const csv = toCsv(
      COLUMNS.map((col) => ({ key: col.key, title: col.label })),
      rows,
    );
    const stem = fileStem ?? 'paypal-transactions';
    downloadCsv(`${stem}_${range?.start ?? ''}_${range?.end ?? ''}.csv`, csv);
  };

  /** Push the selected range's dues transactions into the ledger, sending only
   *  the minimal row fields (name, date, monthly/supporter flags) so no
   *  contact or money details leave the browser. */
  const handleSyncLedger = async () => {
    if (!item) return;
    setSyncing(true);
    setSyncMessage(null);
    try {
      const accessToken = await getAccessToken();
      const entries = reduceTransactionsToLedgerDraft(visible);
      const result = await post<{ message: string; added: number }>(
        '/.netlify/functions/admin-dues-sync',
        { entries },
        accessToken,
      );
      setSyncMessage({
        severity: 'success',
        text: result.message,
      });
    } catch (error) {
      setSyncMessage({
        severity: 'error',
        text: error instanceof Error ? error.message : 'Ledger sync failed.',
      });
    } finally {
      setSyncing(false);
    }
  };

  return (
    <Container sx={{ mt: 4 }}>
      <Typography variant="h4" sx={{ mb: 1 }}>
        {title}
      </Typography>
      <Typography variant="body1" color="text.secondary" sx={{ mb: 4 }}>
        {subtitle}
      </Typography>

      <Box
        component="form"
        onSubmit={handleSubmit}
        sx={{ display: 'flex', gap: 2, alignItems: 'flex-end', mb: 2, flexWrap: 'wrap' }}
      >
        <TextField
          label="Start Date"
          type="date"
          value={start}
          onChange={(event) => setStart(event.target.value)}
          error={Boolean(rangeError)}
          slotProps={{ inputLabel: { shrink: true } }}
        />
        <TextField
          label="End Date"
          type="date"
          value={end}
          onChange={(event) => setEnd(event.target.value)}
          error={Boolean(rangeError)}
          helperText={rangeError}
          slotProps={{ inputLabel: { shrink: true } }}
        />
        <Button type="submit" variant="contained" disabled={isFetching}>
          Run Report
        </Button>
        <Button type="button" variant="outlined" onClick={handleExport} disabled={sorted.length === 0}>
          Export CSV
        </Button>
        {item?.slug === 'dues' && (
          <Button
            type="button"
            variant="contained"
            color="secondary"
            onClick={handleSyncLedger}
            disabled={syncing || visible.length === 0}
          >
            {syncing ? 'Syncing ledger...' : 'Sync to Ledger'}
          </Button>
        )}
        {isFetching && <CircularProgress size={20} />}
      </Box>

      {!scoped && (
        <TextField
          label="Filter by Name, Email, or Item"
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          sx={{ mb: 2, maxWidth: 400 }}
          fullWidth
        />
      )}

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error.message}
        </Alert>
      )}

      {syncMessage && (
        <Alert severity={syncMessage.severity} sx={{ mb: 2 }}>
          {syncMessage.text}
        </Alert>
      )}

      {range === null ? (
        <Typography color="text.secondary" sx={{ mt: 4 }}>
          Pick a date range and run the report to see transactions.
        </Typography>
      ) : isPending ? (
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mt: 4 }}>
          <CircularProgress size={24} />
          <Typography>Loading transactions...</Typography>
        </Box>
      ) : (
        <TableContainer component={Paper}>
          <Table size="small">
            <TableHead>
              <TableRow>
                {COLUMNS.map((col) => (
                  <TableCell key={col.key} align={col.numeric ? 'right' : 'left'}>
                    <TableSortLabel
                      active={sort.key === col.key}
                      direction={sort.key === col.key ? sort.direction : 'asc'}
                      onClick={() => handleSort(col.key)}
                    >
                      {col.label}
                    </TableSortLabel>
                  </TableCell>
                ))}
              </TableRow>
            </TableHead>
            <TableBody>
              {sorted.map((txn) => (
                <TableRow key={txn.txnId}>
                  {COLUMNS.map((col) => (
                    <TableCell key={col.key} align={col.numeric ? 'right' : 'left'}>
                      {formatCell(txn, col)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
              {sorted.length === 0 && (
                <TableRow>
                  <TableCell colSpan={COLUMNS.length} align="center">
                    No transactions found for the selected range.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
            {sorted.length > 0 && (
              <TableBody component="tfoot">
                <TableRow>
                  <TableCell colSpan={8} align="right" sx={{ fontWeight: 'bold' }}>
                    Net Amount
                  </TableCell>
                  <TableCell align="right" sx={{ fontWeight: 'bold' }}>
                    {totalNet.toFixed(2)}
                  </TableCell>
                  <TableCell />
                </TableRow>
              </TableBody>
            )}
          </Table>
        </TableContainer>
      )}
    </Container>
  );
}
