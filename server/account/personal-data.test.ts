import { expect, test } from "bun:test";
import { is } from "drizzle-orm";
import { getTableConfig, PgTable } from "drizzle-orm/pg-core";
import * as schema from "../db/schema";
import { EXCLUDED, EXPORTED } from "./personal-data";

const tables = Object.values(schema as Record<string, unknown>)
  .filter((value): value is PgTable => is(value, PgTable))
  .map((table) => getTableConfig(table));

const linked = (table: (typeof tables)[number]) =>
  table.foreignKeys.some((key) => getTableConfig(key.reference().foreignTable).name === "users") ||
  table.columns.some((column) => column.name === "user_id");

test("every table linked to a user is exported or excluded with a reason", () => {
  const unlisted = tables.filter((t) => linked(t) && !(t.name in EXPORTED) && !(t.name in EXCLUDED)).map((t) => t.name);
  expect(unlisted).toEqual([]);
});

test("no table is both exported and excluded", () => {
  expect(Object.keys(EXPORTED).filter((name) => name in EXCLUDED)).toEqual([]);
});

test("exports name real tables and columns", () => {
  const byName = new Map(tables.map((t) => [t.name, new Set(t.columns.map((c) => c.name))]));
  for (const [name, { by, omit = [] }] of Object.entries(EXPORTED)) {
    const columns = byName.get(name);
    expect(columns).toBeDefined();
    for (const column of [...by, ...omit]) expect(columns!.has(column)).toBe(true);
  }
  for (const name of Object.keys(EXCLUDED)) expect(byName.has(name)).toBe(true);
});

test("credentials never leave in an export", () => {
  const secrets = /(^|_)(password|secret|token|hash|key|verifier)(_|$)/;
  const flags = new Set(["subsonic_links.token_auth"]);
  for (const [name, { omit = [] }] of Object.entries(EXPORTED)) {
    const columns = tables.find((t) => t.name === name)!.columns.map((c) => c.name);
    const leaked = columns.filter(
      (column) => secrets.test(column) && !omit.includes(column) && !flags.has(`${name}.${column}`)
    );
    expect({ name, leaked }).toEqual({ name, leaked: [] });
  }
});
