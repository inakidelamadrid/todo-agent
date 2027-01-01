# todo-agent

*\*burp\** Okay, listen. It's a to-do app. I know. I KNOW. The multiverse has infinite to-do apps, and in most of them somebody is very proud of their checkboxes. This one's different, because it's built for exactly **one person**. No teams. No sharing. No "Karen commented on your task". One human and a pile of stuff they've been avoiding.

The pitch, Morty: you should always know what to do next without hand-sorting a list like some kind of medieval list peasant. The machine suggests. You decide. You still do the work, because nobody's built you a butler yet.

## What's in the box

- **Bills**, drawn as a transit map. Utilities, telecom, streaming and software each get a line. Your debts, *\*burp\** but make it public transport. Money is integer cents, because floats are how you lose a penny and then your mind.
- **Inbox.** Dump whatever's rattling around in your skull. It gets split into items you can accept, edit, snooze or let go.
- **Tasks**, with a size, an energy level and a context, so the app knows "do your taxes" isn't a five-minute, lying-on-the-couch activity.
- **What now?** Press `n`. It asks how much gas you've got and how much time, then hands you ONE task. One, Morty. Not forty. Forty is how we got here.
- **Focus timer.** 10, 25 or 45 minutes. When it ends you say *Done*, *Need more time* or *Stuck*, and nobody yells at you. Weird, right?
- **Telegram** webhook, for poking the thing from your phone.

## The guts

Python and FastAPI in the back. React, TypeScript, shadcn/ui and Tailwind in the front, bundled with Vite. Postgres and Redis in Docker. Clerk handles login. make.com does the AI splitting when you turn it on. It's functional style all the way down: pure logic in the middle, side effects shoved to the edges where they can't hurt anybody.

And it's locked. Everything needs credentials except the health checks and the Telegram webhook, which has its own secret. You don't leave the portal gun on the porch.

## Turn it on

You need Docker, [uv](https://docs.astral.sh/uv/), Node with npm, and a Clerk account. The infra checks also want `jq` and [`yq`](https://github.com/mikefarah/yq) (`brew install jq yq`). Follow these in order. In. Order.

```bash
cp .env.db.example .env.db            # change BOTH passwords, genius
cp api/.env.example api/.env          # fill in the keys
cp web/.env.example web/.env.local    # publishable key only, NEVER the secret one

git config --local todo-agent.release true   # main clone ONLY; it owns the databases
make db-up                            # Postgres and Redis
make api-migrate                      # build the tables
make api-dev                          # API on 127.0.0.1:8000
```

Then, in a second terminal, because apparently one wasn't enough for you:

```bash
nvm install                           # the Node version in .nvmrc
cd web && npm ci && cd ..
make web-dev                          # web on 127.0.0.1:5173
```

Want the real thing? Put `PROD_API_URL` in `web/.env.local` and run `make web-prod`. Same app, production API, **real data**. Open `localhost:5173`, not `127.0.0.1`.

The API won't start without the Clerk settings. That's not a bug, that's standards. [Go read the runbook](runbooks/clerk-setup.md).

## Prove it works

```bash
make api-test      # backend
make web-test      # frontend
make web-build     # type-check and build
make help          # everything else, for when you forget. You'll forget.
```

Want to poke it by hand without trashing your real data? `make db-test-create`, then `make api-dev db=test`. A whole disposable universe. I do it constantly. Don't ask what happened to the last one.

## Runbooks, for the humans

| When you're... | Read |
|---|---|
| setting up login | [runbooks/clerk-setup.md](runbooks/clerk-setup.md) |
| changing the database | [runbooks/migrations.md](runbooks/migrations.md) |
| hooking up Telegram | [runbooks/telegram-setup.md](runbooks/telegram-setup.md) |
| using the Telegram debug playground | [runbooks/telegram-playground.md](runbooks/telegram-playground.md) |

## Where stuff lives

```
api/            the FastAPI brain
web/            the React face
integrations/   make.com blueprints, prompts and schemas
runbooks/       instructions you'll skim and then regret skimming
Epics/          the big ideas
tickets/        the big ideas, chopped into bite size
outlines/       the map between those two
reviews/        what got checked and what's still busted
```

The rules are in [CLAUDE.md](CLAUDE.md), the look is in [DESIGN.md](DESIGN.md), the why is in [PRODUCT.md](PRODUCT.md), and the crew of robots that builds this thing is in [AGENT-DEV-PIPELINE.md](AGENT-DEV-PIPELINE.md). Yeah, robots write it and another robot grades it. Don't think about that too hard. *\*burp\** I try not to.
