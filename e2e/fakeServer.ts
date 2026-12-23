import type { BrowserContext, Route } from "@playwright/test";

/** A small in-memory Supabase. No request leaves the computer. */
type Row = Record<string, any>;

const CORS = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "*",
  "access-control-allow-methods": "*",
  "access-control-expose-headers": "*",
};

const token = (part: object) =>
  Buffer.from(JSON.stringify(part)).toString("base64url");

export class FakeServer {
  tables: Record<string, Row[]> = {};
  files = new Map<string, Buffer>();
  private user = {
    id: crypto.randomUUID(),
    aud: "authenticated",
    role: "authenticated",
    email: "",
    app_metadata: {},
    user_metadata: {},
    created_at: new Date().toISOString(),
  };

  rows(table: string): Row[] {
    return (this.tables[table] ??= []);
  }

  async attach(context: BrowserContext) {
    await context.route(/^https:\/\//, (route) => route.abort());
    await context.route("https://fake.supabase.co/**", (route) => this.answer(route));
  }

  private async answer(route: Route) {
    const request = route.request();
    const url = new URL(request.url());
    const method = request.method();
    const send = (status: number, json: unknown, headers: Row = {}) =>
      route.fulfill({ status, headers: { ...CORS, ...headers }, json });

    if (method === "OPTIONS") return send(200, {});
    if (url.pathname.startsWith("/auth/")) return this.auth(url, request, send);
    if (url.pathname.startsWith("/storage/")) return this.storage(url, route, send);
    if (url.pathname.startsWith("/functions/")) return send(200, {});
    return this.table(url, request, send);
  }

  private auth(url: URL, request: any, send: any) {
    if (!/signup|token/.test(url.pathname)) return send(200, this.user);
    this.user.email = request.postDataJSON().email ?? this.user.email;
    const exp = Math.floor(Date.now() / 1000) + 3600;
    return send(200, {
      access_token: `${token({ alg: "HS256", typ: "JWT" })}.${token({ sub: this.user.id, exp })}.c2ln`,
      token_type: "bearer",
      expires_in: 3600,
      expires_at: exp,
      refresh_token: "r",
      user: this.user,
    });
  }

  private storage(url: URL, route: Route, send: any) {
    const request = route.request();
    const path = decodeURIComponent(url.pathname.split("/hushkey-vault/")[1] ?? "");
    if (request.method() === "GET") {
      const file = this.files.get(path);
      if (!file) return send(404, { message: "Object not found" });
      return route.fulfill({ status: 200, headers: CORS, body: file });
    }
    if (request.method() !== "POST") return send(200, []);
    // Take the file out of the form the client sends
    const body = request.postDataBuffer()!;
    const type = request.headers()["content-type"];
    const boundary = `--${type.split("boundary=")[1]}`;
    const start = body.indexOf("\r\n\r\n", body.lastIndexOf('name=""')) + 4;
    const end = body.indexOf(`\r\n${boundary}`, start);
    this.files.set(path, Buffer.from(body.subarray(start, end)));
    return send(200, { Key: `hushkey-vault/${path}`, Id: crypto.randomUUID() });
  }

  private table(url: URL, request: any, send: any) {
    const name = url.pathname.split("/").pop()!;
    if (url.pathname.includes("/rpc/")) return send(200, []);

    const method = request.method();
    let rows = this.rows(name).filter((row) => this.matches(row, url.searchParams));

    if (method === "POST") {
      const added: Row[] = [request.postDataJSON()].flat().map((row: Row) => ({
        id: crypto.randomUUID(),
        is_deleted: false,
        deleted_at: null,
        ...row,
      }));
      for (const row of added) {
        const missing =
          (row.category_id && !this.rows("categories").some((c) => c.id === row.category_id)) ||
          (row.vault_id && !this.rows("vaults").some((v) => v.id === row.vault_id)) ||
          (row.item_id && !this.rows("items").some((i) => i.id === row.item_id));
        if (missing) return send(409, { code: "23503", message: "violates foreign key" });
      }
      const upsertBy = url.searchParams.get("on_conflict");
      if (upsertBy) {
        this.tables[name] = this.rows(name).filter(
          (row) => !added.some((next) => next[upsertBy] === row[upsertBy])
        );
      }
      this.rows(name).push(...added);
      rows = added;
    }
    if (method === "PATCH") rows.forEach((row) => Object.assign(row, request.postDataJSON()));
    if (method === "DELETE") {
      this.tables[name] = this.rows(name).filter((row) => !rows.includes(row));
    }

    const total = rows.length;
    const from = Number(url.searchParams.get("offset") ?? 0);
    rows = rows.slice(from, from + Number(url.searchParams.get("limit") ?? 1000));
    const range = { "content-range": `${from}-${from + rows.length}/${total}` };
    if ((request.headers().accept ?? "").includes("pgrst.object")) {
      return rows.length === 1
        ? send(200, rows[0], range)
        : send(406, { code: "PGRST116", message: "0 rows", details: "0 rows" });
    }
    return send(200, rows, range);
  }

  private matches(row: Row, filters: URLSearchParams): boolean {
    return [...filters].every(([column, filter]) => {
      const dot = filter.indexOf(".");
      const [op, value] = [filter.slice(0, dot), filter.slice(dot + 1)];
      if (column.includes(".") || row[column] === undefined) return true;
      if (op === "eq") return String(row[column]) === value;
      if (op === "is") return row[column] === null;
      if (op === "in") return value.replace(/["()]/g, "").split(",").includes(String(row[column]));
      return true;
    });
  }
}
