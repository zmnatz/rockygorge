/** A player's page, by the base CMS id (the data package's `playerKey`). */
export function playerPath(id: string): string {
  return `/player/${encodeURIComponent(id)}`;
}
