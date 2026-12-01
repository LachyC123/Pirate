# Setting up Project 100: the simple version

Pick **one**:

- **A. On your Windows PC.** About 2 minutes. Free apart from AI usage. The PC must stay on while it runs.
- **B. On a cloud server, watched from your phone.** About 15 minutes, once. A few dollars a month plus AI usage. No PC needed afterwards.

You need an **AI key** for either, unless you just want to try the free **Offline demo**.

---

## Get an AI key (do this first)

1. Open **console.anthropic.com** and sign in or create an account.
2. Add a payment method, then put a **spending limit** on it (for example $10).
3. Go to **API Keys → Create Key**.
4. Copy the key. It starts with `sk-ant-`.

Keep it private, like a password.

---

## A. On your Windows PC

1. Download **Project100.exe** and double-click it.
2. If Windows shows a blue **"Windows protected your PC"** box: click **More info**, then **Run anyway**.
   This appears because the app isn't signed with a paid certificate.
3. A black window opens, then your browser opens Project 100.
   **Leave the black window open.** Closing it saves and stops the world.
4. Under **1 · Connect an AI**, paste your key next to **Anthropic** and press **Save**.
   Then, in the list of AI groups below, press **Test** next to the model. You should see **✓ … responded**.
5. Pick a preset. **Wasteland** is a good first choice.
6. *Optional:* set **Endgame** to **On** for a finale where the zone closes in.
7. Press **Begin**.

**Watch on your phone (same Wi-Fi):** open the **Experiments** page and click **Allow phones on my Wi-Fi to watch**. Type the address it shows into your phone's browser.

**Only run while you're watching:** on the same page, switch on **Only run while someone is watching**.

**Next time:** double-click Project100.exe again. Your world reopens where you left off. Press **▶ Resume**.

---

## B. On a cloud server (watch from your phone)

You'll create a free GitHub-linked account on **Render**, point it at this project, and give it a password.

### 1. Make the account
1. Go to **render.com** and click **Get Started**.
2. Choose **Sign up with GitHub** and allow access to the **Pirate** repository.

### 2. Create the server
1. Click **+ New**, then **Web Service**.
2. Pick the **Pirate** repository and click **Connect**.
3. Fill in these boxes. Leave everything else as it is.

| Box | What to type or pick |
|---|---|
| **Name** | `project100` (anything you like) |
| **Branch** | `claude/lucid-brown-0yvt97` |
| **Root Directory** | `project100` |
| **Language / Runtime** | **Docker** (it may pick this by itself) |
| **Instance Type** | **Starter: $7/month (0.5 CPU, 512 MB)**. That's enough even for 100 agents. *Not* Free: free servers can't keep your saves. |

### 3. Add your password
Scroll to **Environment Variables** and click **+ Add**:

| Key | Value |
|---|---|
| `P100_PASSWORD` | a password you make up, at least 8 characters |

*Optional:* add a second one, `ANTHROPIC_API_KEY`, with your key as the value. Otherwise you can paste the key in later on the website.

### 4. Add a disk (this keeps your worlds)
Find **Disk**, sometimes under **Advanced**, and click **Add Disk**:

| Box | Value |
|---|---|
| **Name** | `data` |
| **Mount Path** | `/data` |
| **Size** | `1` GB |

### 5. Health check
Under **Advanced**, set **Health Check Path** to `/healthz`.

### 6. Start it
1. Click **Create Web Service**.
2. Wait for the log to say **Live**. The first time takes about 5 minutes.
3. At the top you'll see an address like `https://project100-xxxx.onrender.com`. That's your world.

### 7. Use it on your phone
1. Open the address on your phone and enter your password.
2. *Tip:* use your browser's share menu → **Add to Home Screen**, so it opens like an app.
3. If you didn't add the key in step 3, paste it under **1 · Connect an AI** and press **Save**, then press **Test** next to the model below. You should see **✓ … responded**.
4. Pick a preset, optionally switch **Endgame** on, and press **Begin**.

**That's it:**
- The world runs while the page is open on your screen.
- Close it or lock your phone, and within a few seconds it pauses and saves.
- Open it again, and it carries on.

---

## If something goes wrong

| What you see | What to do |
|---|---|
| Render says **Build failed** | Check that **Root Directory** is `project100` and **Branch** is `claude/lucid-brown-0yvt97`, then click **Manual Deploy → Deploy latest commit**. |
| Render says it **won't start** and mentions a password | Add the `P100_PASSWORD` variable (step 3). |
| Your world was **gone after a restart** | The **Disk** at `/data` is missing (step 4). |
| **Test** shows ✗ | Check that the key was copied fully and that your Anthropic account has credit. |
| "Paused: nobody is watching" | Normal. It resumes by itself while the page is on screen. |
| Anything else | Send a screenshot of the screen and ask for help. |
