/** A small in-memory stand-in for the Supabase client */
type Row = Record<string, any>;

export const server = {
  tables: {} as Record<string, Row[]>,
  sessionUserId: null as string | null,
  /** Return an error to reject a write */
  onWrite: null as null | ((table: string, op: string) => Row | null),
  /** Runs before every request is answered */
  beforeReply: null as null | (() => void | Promise<void>),
  writes: [] as string[],
  reset() {
    this.tables = {};
    this.sessionUserId = null;
    this.onWrite = null;
    this.beforeReply = null;
    this.writes = [];
  },
  rows(table: string): Row[] {
    return (this.tables[table] ??= []);
  },
};

class Query implements PromiseLike<any> {
  private op = "select";
  private values: Row = {};
  private filters: ((row: Row) => boolean)[] = [];
  private one = false;
  private optional = false;

  constructor(private table: string) {}

  select() { return this; }
  order() { return this; }
  limit() { return this; }
  insert(values: Row) { this.op = "insert"; this.values = values; return this; }
  upsert(values: Row) { this.op = "insert"; this.values = values; return this; }
  update(values: Row) { this.op = "update"; this.values = values; return this; }
  delete() { this.op = "delete"; return this; }
  eq(column: string, value: any) {
    this.filters.push((row) => (row[column] ?? false) === value);
    return this;
  }
  is(column: string, value: any) {
    this.filters.push((row) => (row[column] ?? null) === value);
    return this;
  }
  in(column: string, values: any[]) {
    this.filters.push((row) => values.includes(row[column]));
    return this;
  }
  single() { this.one = true; return this; }
  maybeSingle() { this.one = true; this.optional = true; return this; }

  private async run() {
    await server.beforeReply?.();
    const rows = server.rows(this.table);
    if (this.op !== "select") {
      const error = server.onWrite?.(this.table, this.op);
      if (error) return { data: null, error };
      server.writes.push(`${this.op} ${this.table}`);
    }
    if (this.op === "insert") {
      const row = { id: crypto.randomUUID(), ...this.values };
      if (rows.some((existing) => existing.id === row.id)) {
        const message = `duplicate key value violates unique constraint "${this.table}_pkey"`;
        return { data: null, error: { code: "23505", message } };
      }
      rows.push(row);
      return { data: this.one ? row : [row], error: null };
    }
    const found = rows.filter((row) => this.filters.every((test) => test(row)));
    if (this.op === "update") found.forEach((row) => Object.assign(row, this.values));
    if (this.op === "delete") {
      server.tables[this.table] = rows.filter((row) => !found.includes(row));
    }
    if (this.one && this.op === "select" && found.length !== 1) {
      if (this.optional && found.length === 0) return { data: null, error: null };
      return { data: null, error: { code: "PGRST116", message: "0 rows" } };
    }
    return { data: this.one ? found[0] : found.map((row) => ({ ...row })), error: null };
  }

  then(ok?: any, fail?: any): Promise<any> {
    return this.run().then(ok, fail);
  }
}

export const supabase = {
  from: (table: string) => new Query(table),
  rpc: async () => ({ data: [], error: null }),
  auth: {
    getSession: async () => ({
      data: {
        session: server.sessionUserId ? { user: { id: server.sessionUserId } } : null,
      },
    }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
  },
};
