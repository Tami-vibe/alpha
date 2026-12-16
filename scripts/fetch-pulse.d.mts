/** Public testable surface of the server-only refresh script. */
export type Revision = {
  valueNumeric: number;
  publicationDate?: string | null;
  retrievedAt?: string;
  sourceHash?: string;
};
export type MergeableObservation = {
  id: string;
  valueNumeric: number;
  geographyId: string;
  sourceUrl: string;
  geoid?: string;
  date?: string;
  publicationDate?: string | null;
  retrievedAt?: string;
  sourceHash?: string;
  revisions?: Revision[];
};
export type ProviderCheck = {
  status: string;
  lastSuccess?: string;
  lastAttempt?: string;
  checkIntervalDays?: number;
  message?: string;
};
export type RefreshPayload = {
  geographicObservations?: MergeableObservation[];
  boundaries?: Record<string, unknown>;
  providerChecks?: Record<string, ProviderCheck>;
};
export function officialJson(
  url: string | URL,
  request?: (url: string | URL, init: RequestInit) => Promise<
    { ok: false; status: number } | { ok: true; json(): Promise<unknown> }
  >,
): Promise<unknown>;
export function mergeObservations<T extends MergeableObservation>(previous: T[], incoming: T[]): (T & { revisions?: Revision[] })[];
export function parseCsv(text: string): Record<string, string>[];
export function refreshGeography(payload: RefreshPayload, options?: { force?: boolean }): Promise<void>;
