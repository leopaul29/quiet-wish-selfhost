# AGENTS.md

Quiet Wish: private New Year cards for a group of family or friends. One Next.js app with one API route, and Upstash Redis as its only storage. It is made to be hosted on Vercel.

- Asked to **deploy** or host it: follow the next section.
- Asked to **change the code**: go to [Working on the code](#working-on-the-code).

## Deploy to Vercel

If the person prefers to click, send them to the Deploy button in [README.md](README.md). Otherwise use the Vercel CLI from the root of this repository.

Two steps belong to the person. Never do them on their behalf:

1. Signing in to Vercel.
2. Accepting Upstash's terms.

Ask before choosing any plan that costs money. The free plans of Vercel and Upstash are enough for a few small groups.

### 1. Sign in

```bash
npx vercel@latest whoami
```

If nobody is signed in, ask the person to run `npx vercel@latest login`. If they belong to several teams, ask which one to use, and add `--scope <team>` to every command below.

### 2. Create the project

```bash
npx vercel@latest project create quiet-wish
```

```bash
npx vercel@latest link --yes --project quiet-wish
```

If the name is taken, choose another one and use it in both commands. Do not link to a project that was already there.

### 3. Create the database

Ask the person to run this in their own terminal and read the terms. It needs a person to confirm:

```bash
npx vercel@latest integration accept-terms upstash
```

Then look up the current plans and settings:

```bash
npx vercel@latest integration add upstash/upstash-kv --help
```

Create the database, with the free plan's id from that output:

```bash
npx vercel@latest integration add upstash/upstash-kv --name quiet-wish-db --billing-plan <free plan id> --meta primaryRegion=iad1 --environment production --no-env-pull --json
```

- `iad1` is the default region of Vercel functions, so the API and the database are close to each other.
- Leave **eviction** off. With eviction on, a full database deletes cards.
- `--environment production` and `--no-env-pull` keep the real database away from previews and from this computer.
- Check for `"connected": true` in the result. If the database exists but is not connected, connect it with `integration resource connect`. Do not create a second one.

There is no variable to set by hand. The app reads `KV_REST_API_URL` and `KV_REST_API_TOKEN`, which the integration adds, or `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.

### 4. Deploy

```bash
npx vercel@latest deploy --prod
```

### 5. Check it

Use the production address, not the address of one deployment, which can ask visitors to sign in to Vercel:

```bash
curl -s -X POST https://<production address>/api -H 'content-type: application/json' -d '{"action":"get-group","data":{}}'
```

| Answer | Meaning |
|---|---|
| `{"error":"Group not found"}` | The app and the database work |
| `{"error":"Internal server error"}` | The database is not connected. Connect it, then deploy again: new variables only reach new deployments |
| A Vercel sign-in page | Deployment protection is on for this address. Ask the person before changing it |

Then ask the person to open the site, create a group and join it from a private window.

### Tell the person

- Whoever hosts the app can read every card. The members should know that.
- Each member's private link is their way back in. If they lose it, the creator of the group can send a new one from that person's card. If the creator loses theirs, the host can make one: see "Lost links" in [README.md](README.md#lost-links).
- Open the invite link in the usual browser, not inside a chat app, which may not remember who joined.
- Cards open on January 1st at midnight, in each reader's own time zone. A group created after 00:00 UTC on January 1st opens a year later.
- Only the person who created the group can remove someone: the link is under that person's card. It deletes the cards they wrote and received.
- Groups are deleted 30 days after the reveal.
- Upstash can delete a free database after about 30 days without use. It sends warning emails first.

### Update a deployed copy

Pull the new version, then run `npx vercel@latest deploy --prod` again. A copy made with the Deploy button is a separate repository: bring the changes into it and push, and Vercel deploys it.

## Working on the code

Setup is in [README.md](README.md#run-it-locally). Use pnpm, not npm or yarn. Before every commit, run:

```bash
pnpm lint && pnpm test && pnpm build
```

After a change in `src/server/` or `src/app/api/`, also run `pnpm test:api` with the app running on the local database. **Never point it at a real database:** it writes and deletes groups.

### Where things are

| Path | What it holds |
|---|---|
| `src/server/` | The API: actions, access rules, reveal check, Redis storage |
| `src/lib/store.ts` | The only place where the browser calls the API |
| `src/lib/secret.ts` | The random secrets in the links |
| `src/lib/reveal.ts`, `src/server/reveal.ts` | The reveal time, in the browser and on the server. `scripts/test-reveal.ts` checks that they agree |
| `src/lib/i18n.ts` | All interface text, in four languages. A missing translation fails the build |
| `src/components/YearbookPdf.tsx`, `src/lib/ink.ts` | The PDF yearbook |

### Rules that must hold

- Cards are not encrypted, so the host can read them. Never claim otherwise in the interface or the docs.
- Store private links and recovery codes only as hashes, never log them, and keep them after `#` in a link.
- The member token is the only proof of identity. Never trust a user id sent in a request.
- The server returns received cards only after the reader's midnight, and once they have written a card to themselves.
- Every group has an expiry. Write group fields only through `writeFields`, or `claimSeat`, which keeps the expiry of a group that exists.
- Only the creator of a group can remove someone or make a recovery link. The server checks it against `created_by`.
- A recovery link works once, and using it ends the old private links of that member. That is how misuse gets noticed.
- Each card stays its own Redis field, so two people can save at the same time.
- Never load a third-party script, tracker or widget: it could read the private links saved in the browser.
- Build every link people send with `shareLink` (`src/lib/utils.ts`): it asks LINE to open the link in the phone's usual browser.
- The photo in the yearbook never leaves the browser.
- Never renumber the card pictures (`PRINTS` in `src/components/nengajo.tsx`): saved cards refer to them by number.
