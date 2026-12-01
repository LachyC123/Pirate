# Running Project 100 on a cloud server

Put Project 100 on a small always-on server and watch it from your phone (or any browser) at a web address. No computer of yours has to stay on.

In cloud mode:

- **A password protects everything.** The page, the controls and the live view all need it. Your API keys stay on the server and are never shown on any page.
- **It only runs while someone is watching.** A few seconds after the last viewer closes the tab, switches app or locks the phone, the world pauses and saves. It resumes when someone opens the page again. While paused, no in-world time passes and no AI calls are made.
- **It always continues where you left off.** If the host restarts the server (updates, maintenance), the most recent world is reopened automatically, paused at the moment it was saved.

You need **a persistent disk** (also called a volume) mounted at `/data`. That is where your worlds, saves and API keys are stored. Hosts that wipe the disk on restart would lose your worlds, so do not skip it.

---

## Option A: Render (point-and-click, no command line)

1. Sign in at [render.com](https://render.com) with your GitHub account.
2. **New → Web Service**, then pick the repository that contains Project 100.
3. Settings:
   - **Root Directory:** `project100`
   - **Runtime / Language:** Docker (Render finds the `Dockerfile`)
   - **Instance type:** the smallest paid one. Free instances cannot have a disk and go to sleep.
4. **Environment variables:**
   - `P100_PASSWORD` = a password of your choice, at least 8 characters. Do not reuse an important password.
   - Optionally put your AI keys here instead of entering them in the browser later: `ANTHROPIC_API_KEY`, `OPENAI_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`.
5. **Disk:** add a disk, **Mount Path** `/data`, size 1 GB, which is plenty for many worlds.
6. **Health Check Path:** `/healthz`
7. **Create Web Service.** The first build takes a few minutes. When it says *Live*, open the `https://…onrender.com` address it shows, on your phone, and enter your password.
8. Add an AI key under **1 · Connect an AI** (or use the offline demo), choose a preset and press **Begin**.

To update later: push to the repository, and Render rebuilds. Your worlds on the disk are kept, and the running world is saved before the old server stops.

## Option B: Railway

1. Sign in at [railway.app](https://railway.app) with GitHub → **New Project → Deploy from GitHub repo**.
2. In the service **Settings**:
   - **Root Directory:** `project100`
   - Railway detects the `Dockerfile`.
3. **Variables:** `P100_PASSWORD` (and optionally your API keys, as above).
4. **Volumes:** add a volume mounted at `/data`.
5. **Networking → Generate Domain**, then open that address on your phone.

## Option C: any other Docker host

```bash
docker build -t project100 .
docker run -d --name project100 -p 8100:8100 -v project100-data:/data \
  -e P100_PASSWORD='choose-a-good-password' project100
```

Put it behind HTTPS (most hosts do this for you). The server reads `PORT` if the host sets one.

---

## Costs

- **Hosting:** a small instance plus a 1 GB disk on Render or Railway is typically a few dollars a month. Check the host's current prices.
- **AI usage:** paid to your AI provider, and only while someone is watching. The in-app spending limit still applies.
- **Offline demo:** uses no AI at all.

## Settings

| Variable | Default in the Docker image | Meaning |
|---|---|---|
| `P100_PASSWORD` | — (required) | Password for the page. Sign out at `/logout`. |
| `P100_WATCH_ONLY` | `1` | `1` = only run while someone is watching. Can also be switched in the app under Experiments. |
| `P100_RESUME_LAST` | `1` | Reopen the most recent unfinished world on startup. |
| `P100_HOME` | `/data` | Where worlds, saves and keys are stored. |
| `P100_CLOUD` | `1` | Cloud mode: refuses to start without a password, and never treats a connection as "local" (hosting proxies can look local). |

## Notes

- **Watching with others:** everyone who knows the password can watch and use the controls, including changing keys. Keep it to people you trust.
- **"Watching" means visible on screen.** A tab left open in the background, or a phone with its screen locked, counts as not watching. Several viewers keep it running if any one of them is looking.
- **What you can lose:** if the host crashes abruptly (not a normal restart), you lose at most the time since the last save. Saves happen whenever the last viewer leaves, and every 4 in-world hours while running.
- **The same features work locally.** On your own computer you can switch on **Only run while someone is watching** under Experiments. Setting `P100_PASSWORD` in the settings file protects the page on your Wi-Fi too.
