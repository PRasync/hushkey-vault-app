/** A small in-memory stand-in for the Supabase client */
type Row = Record<string, any>;

export const server = {
  tables: {} as Record<string, Row[]>,
  sessionUserId: null as string | null,
  /** Return an error to reject a write */
  onWrite: null as null | ((table: string, op: string, values: Row) => Row | null),
  /** Return an error to reject a read */
  onRead: null as null | ((table: string) => Row | null),
  /** Runs before every request is answered */
  beforeReply: null as null | (() => void | Promise<void>),
  writes: [] as string[],
  /** Refuse rows that point to a missing vault, category or item */
  checkLinks: false,
  files: new Map<string, Blob>(),
  reset() {
    this.checkLinks = false;
    this.files.clear();
    this.tables = {};
    this.sessionUserId = null;
    this.onWrite = null;
    this.onRead = null;
    this.beforeReply = null;
    this.writes = [];
  },
  rows(table: string): Row[] {
    return (this.tables[table] ??= []);
  },
};

const LINKS = { vault_id: "vaults", category_id: "categories", item_id: "items" };

class Query implements PromiseLike<any> {
  private op = "select";
  private values: Row = {};
  private filters: ((row: Row) => boolean)[] = [];
  private one = false;
  private optional = false;
  private page: [number, number] = [0, 999];

  constructor(private table: string) {}

  select() { return this; }
  order() { return this; }
  limit() { return this; }
  range(from: number, to: number) { this.page = [from, to]; return this; }
  insert(values: Row) { this.op = "insert"; this.values = values; return this; }
  upsert(values: Row) { this.op = "insert"; this.values = values; return this; }
  update(values: Row) { this.op = "update"; this.values = values; return this; }
  delete() { this.op = "delete"; return this; }
  eq(column: string, value: any) {
    if (column === "vaults.user_id") {
      const own = (row: Row) => server.rows("vaults").some(
        (vault) => vault.id === row.vault_id && vault.user_id === value
      );
      this.filters.push(own);
      return this;
    }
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
    if (this.op === "select") {
      const error = server.onRead?.(this.table);
      if (error) return { data: null, error };
    } else {
      const error = server.onWrite?.(this.table, this.op, this.values);
      if (error) return { data: null, error };
      server.writes.push(`${this.op} ${this.table}`);
    }
    if (this.op === "insert" && Array.isArray(this.values)) {
      const added = this.values.map((values) => ({ id: crypto.randomUUID(), ...values }));
      rows.push(...added);
      return { data: added, error: null };
    }
    if (this.op === "insert") {
      const row = { id: crypto.randomUUID(), ...this.values };
      // One profile for each user
      const key = this.table === "user_profiles" ? "user_id" : "id";
      if (rows.some((existing) => existing[key] === row[key])) {
        const message = `duplicate key value violates unique constraint "${this.table}_pkey"`;
        return { data: null, error: { code: "23505", message } };
      }
      const broken = Object.entries(LINKS).some(
        ([column, table]) =>
          row[column] && !server.rows(table).some((other) => other.id === row[column])
      );
      if (server.checkLinks && broken) {
        return { data: null, error: { code: "23503", message: "violates foreign key" } };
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
    // Like the real server: never more than 1000 rows
    const [from, to] = this.page;
    const page = found.slice(from, Math.min(to + 1, from + 1000));
    return { data: this.one ? found[0] : page.map((row) => ({ ...row })), error: null };
  }

  then(ok?: any, fail?: any): Promise<any> {
    return this.run().then(ok, fail);
  }
}

/** Like the database: attachments go with their item, and items with their vault */
function leftoverFiles() {
  const has = (table: string, id: string) => server.rows(table).some((row) => row.id === id);
  const live = server.rows("file_attachments").filter((file) => {
    const item = server.rows("items").find((row) => row.id === file.item_id);
    return item && has("vaults", item.vault_id);
  });
  return [...server.files.keys()].filter(
    (path) => !live.some((file) => file.file_data_encrypted === path)
  );
}

export const supabase = {
  from: (table: string) => new Query(table),
  rpc: async (name: string): Promise<any> => ({
    data: name === "leftover_files" ? leftoverFiles() : null,
    error: null,
  }),
  storage: {
    from: () => ({
      upload: async (path: string, file: Blob) => {
        server.files.set(path, file);
        return { data: { path }, error: null };
      },
      download: async (path: string) =>
        server.files.has(path)
          ? { data: server.files.get(path), error: null }
          : { data: null, error: { message: "Object not found" } },
      remove: async (paths: string[]) => {
        const removed = paths.filter((path) => server.files.delete(path));
        return { data: removed.map((name) => ({ name })), error: null };
      },
    }),
  },
  auth: {
    signUp: async ({ email }: Row) => {
      const id = crypto.randomUUID();
      server.sessionUserId = id;
      const user = { id, email, identities: [{}] };
      return { data: { user, session: {} }, error: null };
    },
    signInWithPassword: async ({ email }: Row) => ({
      data: { user: { id: server.sessionUserId, email }, session: {} },
      error: null,
    }),
    signOut: async () => ({ error: null }),
    getUser: async () => ({
      data: { user: server.sessionUserId ? { id: server.sessionUserId } : null },
    }),
    getSession: async () => ({
      data: {
        session: server.sessionUserId
          ? { user: { id: server.sessionUserId, email: "a@example.com" } }
          : null,
      },
    }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
  },
};
