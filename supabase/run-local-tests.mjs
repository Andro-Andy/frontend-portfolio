// Run PostgreSQL security tests in a temporary in-memory PGlite instance.
// This models Supabase roles and verified JWT claims; no external service or real user access.
// Install @electric-sql/pglite into an isolated folder and pass the module's dist/index.js.
import { readFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
const moduleSpecifier = process.argv[2] ? pathToFileURL(process.argv[2]).href : '@electric-sql/pglite';
const { PGlite } = await import(moduleSpecifier);
const db = new PGlite();
const schema = await readFile(new URL('./schema.sql', import.meta.url), 'utf8');
const tests = await readFile(new URL('./security.test.sql', import.meta.url), 'utf8');
try {
  await db.exec(`
    create role anon nologin;
    create role authenticated nologin;
    create schema auth;
    create table auth.users(id uuid primary key, email text);
    create function auth.jwt() returns jsonb language sql stable as $$
      select coalesce(nullif(current_setting('request.jwt.claims', true), ''), '{}')::jsonb;
    $$;
    create function auth.uid() returns uuid language sql stable as $$
      select nullif(auth.jwt()->>'sub','')::uuid;
    $$;
    grant usage on schema auth to anon, authenticated;
    grant usage on schema public to anon, authenticated;
  `);
  await db.exec(schema);
  console.log('PASS schema applied, seed inserted');
  const qtyBefore = (await db.query('select count(*)::int as n from public.manicure_slots')).rows[0].n;
  await db.exec(schema);
  const qtyAfter = (await db.query('select count(*)::int as n from public.manicure_slots')).rows[0].n;
  if (qtyBefore !== qtyAfter) throw new Error('Second installation duplicated slots');
  console.log(`PASS rerun did not duplicate ${qtyBefore} slots`);
  await db.exec(tests);
  console.log('PASS security.test.sql (anon, RLS, RPC permissions, owner/admin cancellation, duplicate booking, exclusion, rebook)');
} finally { await db.close(); }
