# Quiet Wish, self-hosted

Private New Year cards for your family and friends. Everyone writes to everyone, and the cards open at midnight on January 1st.

- **Only a link to join.** No account and no password.
- **Sealed until midnight,** in each reader's own time zone, and only once they have written a card to themselves.
- **Encrypted in the browser.** The server never receives the key, so it cannot read the cards. See [docs/ENCRYPTION.md](docs/ENCRYPTION.md) for what this does and does not protect.
- **Room for a real message.** A card holds up to 500 characters.
- **Mistakes can be fixed.** Whoever created the group can remove someone, along with the cards that person wrote and received.
- **A lost link can be replaced.** Whoever created the group can send someone a new one.
- **Something to keep.** Members can save a PDF yearbook or a backup file.
- **Then it disappears.** A group is deleted 30 days after the reveal.
- In English, French, Japanese and Korean.

## Put it online

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fleopaul29%2Fquiet-wish-selfhost&project-name=quiet-wish&repository-name=quiet-wish&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22upstash%22%2C%22productSlug%22%3A%22upstash-kv%22%2C%22protocol%22%3A%22storage%22%7D%5D)

You need a free [Vercel](https://vercel.com) account and a GitHub, GitLab or Bitbucket account.

1. Click the button and sign in. Vercel copies this repository to your account.
2. When Vercel offers to add **Upstash**, accept its terms, choose the free plan and leave *Eviction* off. This is where the encrypted cards are stored. Any region works; *Washington, D.C. (iad1)* is the closest to the app.
3. When the deployment is ready, open your site, create a group and send the invite link.

**Or ask a coding agent.** Give it the address of this repository and say "deploy this for me". It follows [AGENTS.md](AGENTS.md). You only sign in to Vercel and accept Upstash's terms.

> These steps follow the Vercel documentation, but have not been tried on a new account yet. If one of them fails, please open an issue.

Upstash can delete a free database after about 30 days without use, and sends warning emails first. Create your group in December rather than months ahead.

## Lost links

**A member lost their private link.** The creator opens that person's card in the group, taps "Send ... a new private link" and sends it to them. It works once, for 7 days. Their name and cards stay, and their old link stops working.

**The creator lost theirs.** The host can make the same link for anyone, from a copy of this repository after `pnpm install`. You need the invite link of the group, and the REST URL and token of the database, from the Upstash console:

```bash
UPSTASH_REDIS_REST_URL="<url>" UPSTASH_REDIS_REST_TOKEN="<token>" pnpm recover "<invite link>" "<member name>"
```

If two members have the same name, the command lists the ids to use instead.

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

- Only the creator of the group can replace a lost private link. If the creator loses theirs, the host has to help. See [Lost links](#lost-links).
- A recovery link opens the seat for whoever uses it first, the creator included. If that is not the member, their old link stops working and the recovery link says it was used, so they can tell.
- A device remembers one member per group. The browser inside a chat app (LINE, Messenger, Instagram) counts as another device, so people should open the invite link in their usual browser.
- Removing someone is not a ban: with the invite link, they can join again.
- Whoever hosts the app can see group names, member names and who wrote to whom, but not the messages.
- The host also serves the app's code, so members need to trust the host.
- All members share the group key. Only the server keeps the cards sealed until the reveal.

## License

[MIT](LICENSE). The bundled fonts have their own license: [SIL Open Font License](src/fonts/OFL.txt).
