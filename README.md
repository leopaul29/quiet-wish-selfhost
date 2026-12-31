# Quiet Wish, self-hosted

Private New Year cards for your family and friends. Everyone writes to everyone, and the cards open at midnight on January 1st.

> **Work in progress.** The app and its API work locally. The guide for deploying to Vercel is not written yet.

- **Only a link to join.** No account and no password.
- **Sealed until midnight,** in each reader's own time zone, and only once they have written a card to themselves.
- **Encrypted in the browser.** The server never receives the key, so it cannot read the cards. See [docs/ENCRYPTION.md](docs/ENCRYPTION.md) for what this does and does not protect.
- **Something to keep.** Members can save a PDF yearbook or a backup file.
- **Then it disappears.** A group is deleted 30 days after the reveal.
- In English, French, Japanese and Korean.

## Run it locally

You need Node.js 22, pnpm and Docker.

Create `.env.local`:

```env
UPSTASH_REDIS_REST_URL=http://127.0.0.1:8079
UPSTASH_REDIS_REST_TOKEN=local
```

Then start the local database and the app:

```bash
docker compose up -d
```

```bash
pnpm install
```

```bash
pnpm dev
```

Open http://localhost:3000.

## Checks

| Command | What it checks |
|---|---|
| `pnpm lint` | Code style |
| `pnpm test` | Encryption, reveal time, group progress, yearbook text. No database needed |
| `pnpm test:api` | The API: access rules, reveal, simultaneous saves, expiry. Needs the app running and the two variables above in your shell. Never point it at a real database |

## How it works

One Next.js app: the pages, and one API route (`src/app/api/route.ts`) with its logic in `src/server/`. Each group is one hash in [Upstash Redis](https://upstash.com/docs/redis), and each card is its own field, so people can save at the same time.

## Limits

- A lost private link cannot be recovered.
- Whoever hosts the app can see group names, member names and who wrote to whom, but not the messages.
- The host also serves the app's code, so members need to trust the host.
- All members share the group key. Only the server keeps the cards sealed until the reveal.

## License

[MIT](LICENSE). The bundled fonts have their own license: [SIL Open Font License](src/fonts/OFL.txt).
