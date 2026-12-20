export function parseCsv(text: string): Record<string, string>[];
export function toIso(s: string | undefined): string | null;
export function buildResults(row: Record<string, string>): unknown[];
export function buildDataset(rows: Record<string, string>[], stationsDoc: { stations: unknown[] }, now?: Date): Record<string, unknown>;
