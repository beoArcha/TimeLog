declare module 'bun:sqlite' {
  export interface Statement<Row = Record<string, unknown>> {
    all(...params: unknown[]): Row[];
    get(...params: unknown[]): Row | null;
  }

  export class Database {
    constructor(
      filename?: string,
      options?: { readonly?: boolean; readwrite?: boolean; create?: boolean },
    );
    query<Row = Record<string, unknown>>(sql: string): Statement<Row>;
    close(): void;
  }
}
