# Garden

A private growth journal. Every kind of entry grows its own flower: a note about today grows a rose, a photo a sunflower, a late-night thought a moonflower.

- The first entry of a kind plants its flower. The first one each day grows it, and at its target it blooms for good.
- Nothing wilts. Entries can be edited or deleted at any time, and growth is never taken back.
- The day turns over at 4 a.m. in each person's own time zone.
- Gardens are private. An optional link shows the flowers and the garden's name, never anything written.

Next.js, React and Supabase. The garden is a painted lakeside scene rendered with WebGPU (`src/components/world/`): every flower is a 3D model grown from its seed (`src/lib/world/flowers/`), so each one is different and always looks the same, and the sky follows the time of day where the gardener lives. Browsers without WebGPU get a flat illustrated garden drawn as SVG (`src/lib/flowers/`, `src/components/plot.tsx`) with the same plants.

## Run it

You need Node 24 and Docker.

```sh
npm ci
npm run db:start      # local Supabase: API on 57321, database on 57322
npm run db:migrate
cp .env.example .env.local
npm run dev
```

Fill in `.env.local` with the API URL and publishable key that `npx supabase status` prints, and `APP_ORIGIN=http://localhost:3000`. Sign-in emails arrive at http://127.0.0.1:57324. `/dev/flowers` shows every flower at every stage, in development only.

## Check it

```sh
npm run typecheck && npm run lint && npm test && npm run build
npm run db:test       # access rules, growth rules and concurrent writes
```

## How it is put together

| Where | What |
| --- | --- |
| `db/migrations` | The whole `journal` schema: tables, row-level security, and the functions that do every write |
| `src/lib/garden` | Flower catalog, entry rules, questions, badges, server actions |
| `src/app/(app)` | Garden, journal and account pages |
| `src/app/g/[token]` | The shared, read-only garden |
| `src/app/auth` | Google and email sign-in |

The browser can read only its owner's rows. All writes go through database functions that work out the account, the day and the growth themselves. Photos are redrawn in the browser before upload, which removes location data, and files live in a private bucket under the owner's folder.

## Put it online

The hosted database may be shared with another application. Everything here stays in its own schema and bucket and keeps its own migration record. **Never run `supabase db push` from this repository.**

1. Apply the migrations: `DATABASE_URL=… npm run db:migrate -- --hosted`
2. In Supabase:
   - API settings: add `journal` to the exposed schemas.
   - Auth hooks: set "Before user created" to `journal.before_user_created`. Until then, only accounts the previous hook allowed can be created. Setting it back undoes this.
   - Auth URLs: add `https://your-domain/auth/callback` and `https://your-domain/auth/confirm`.
   - Email templates: use `supabase/templates/sign-in.html` for both "Magic link" and "Confirm signup". Set the code length to 6.
   - SMTP: add a provider. The built-in sender is only for testing.
3. In Google Cloud: publish the OAuth consent screen so that anyone can sign in.
4. On the host, set the variables from `.env.example`. The two Spotify values are optional; without them, songs are added by link.
