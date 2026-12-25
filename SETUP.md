# C-Chat setup

Start with [abcdboz2/C-Chat_Project](https://github.com/abcdboz2/C-Chat_Project). The repository already has a README on `main`. The ZIP keeps that file intact by putting this guide in `SETUP.md`.

C-Chat runs on a Cloudflare Worker. It serves the website, handles live chat over WebSockets and stores messages in a SQLite-backed Durable Object. Cloudflare creates the storage on the first deployment. There are no database IDs or API keys to paste into the project.

**Fastest route** • Upload the files in step 1, then go straight to step 3. Step 2 is optional.

## 1. Add the site to your GitHub repository

### With the GitHub website

1. Extract `C-Chat_Project.zip`. Open the extracted folder until you see `package.json`, `wrangler.jsonc`, `public`, `src` and `tests` together.
2. Open [your repository](https://github.com/abcdboz2/C-Chat_Project), select the **main** branch and click **Add file → Upload files**.
3. Drag the **contents** of the extracted folder into GitHub. Include the three folders with their contents, both package files, `wrangler.jsonc` and `SETUP.md`. Leave your original README alone. Do not upload the ZIP, the enclosing folder, `node_modules` or `.wrangler`.
4. Check that paths look like `public/index.html` and `src/worker.js`. If they start with `C-Chat_Project/public/`, cancel and drag from one folder deeper.
5. Enter “Build C-Chat”, choose **Commit directly to the main branch** if available and click **Commit changes**. If GitHub requires a pull request, review it and merge it into `main`.
6. Check [the repository root](https://github.com/abcdboz2/C-Chat_Project) again. You should see `package.json` and `wrangler.jsonc` alongside your README. Some uploaders skip hidden files. The ZIP includes `.gitignore` and `.nvmrc`. The terminal method below keeps both. If `.nvmrc` was skipped, set the build variable `NODE_VERSION` to `24` in step 3.

### With Git in Windows PowerShell

Use this path **instead of** the browser upload if you want to use Git locally. Install [Git](https://git-scm.com/downloads) first. Put the ZIP in a fresh folder, open that folder in File Explorer, type `powershell` in the address bar and press Enter.

```powershell
git clone https://github.com/abcdboz2/C-Chat_Project.git
Expand-Archive -LiteralPath .\C-Chat_Project.zip -DestinationPath . -ErrorAction Stop
Set-Location .\C-Chat_Project
git status --short
```

The archive has one top-level folder, `C-Chat_Project`, so it extracts into the clone. If Git or extraction fails, stop and check the error. Do not force an overwrite. Once you see the project files directly inside the clone, run the following commands.

```powershell
git add .gitignore .nvmrc SETUP.md package.json package-lock.json wrangler.jsonc public src tests
git diff --cached --stat
```

Review the files. The ZIP contains 27 project files. There should be no local database, credentials or dependency folders. When ready, commit and push.

```powershell
git commit -m "Build C-Chat"
git push origin main
```

Complete the GitHub sign-in prompt if needed. This repository is public. Only commit files you are comfortable sharing.

## 2. Try C-Chat locally (optional)

Install [Node.js](https://nodejs.org/) 24. Open a terminal in the folder containing `package.json` and `wrangler.jsonc`. Run these commands in order.

```sh
npm ci
npm test
npm run dev
```

Open the localhost URL printed by Wrangler, usually [http://localhost:8787](http://localhost:8787). Keep the terminal open. Press Ctrl+C when finished. On Windows, if PowerShell blocks `npm.ps1`, run `npm.cmd` in place of `npm`.

The web interface needs the Worker running. Double-clicking `index.html` or using a static server skips the WebSocket backend. Local data lives under `.wrangler` and stays out of Git. A deployment starts with a separate database.

## 3. Deploy through Cloudflare

1. Sign in to the [Cloudflare dashboard](https://dash.cloudflare.com/) and open **Workers & Pages → Create application**.
2. Choose **GitHub** or **Import a repository** in the **Workers** flow. Authorize access to `C-Chat_Project`, select that repo and continue. A static Pages upload cannot run this project's Durable Object.
3. Set the production configuration below. Leave any optional output directory unset. If asked to create a workers.dev subdomain for your account, choose an available name.

| Setting | Value |
| --- | --- |
| Worker name | `c-chat`, matching the name in `wrangler.jsonc` |
| Production branch | `main` |
| Root directory | Repository root, usually the default `/` |
| Build command | Leave blank |
| Deploy command | `npx wrangler deploy` |
| Node version | 24 via `.nvmrc`. Set `NODE_VERSION` to `24` in build variables if an older version is used. |
| API keys or database setup | None |

4. Select **Save and Deploy** when you're ready for the site to be reachable. The first deployment creates the `ChatHub` Durable Object with SQLite storage. A successful deploy shows a URL such as `https://c-chat.YOUR-SUBDOMAIN.workers.dev`.
5. Open that URL and try the checks below. The site is public even if the GitHub repository is private. Future pushes to the connected production branch deploy automatically.

**Alternative direct deploy** if you prefer running the first deployment from your own terminal after `npm ci`.

```sh
npx wrangler login
npm run check
npm run deploy
```

Use **Workers & Pages → c-chat → Settings → Builds → Connect** to link GitHub afterward. Leave the deployment name unchanged. The first method already sets up automatic deployments.

## 4. Check it with a friend

1. Open the live link in a normal browser and a private window. Click the avatar to give each session a different nickname.
2. Choose **New room → Public**. Open the same room in the second window. A message sent in either window should appear in both without refreshing.
3. Star the room, choose **Favorites**, and refresh. Stars are saved in the same browser profile.
4. Create a **Private** room with a fresh passphrase of at least 10 characters. The room title and description are public. Use **Copy room link** and share the password separately. Check that a wrong password in the second window reveals no history. After joining, leaving or reloading requires entering the password again.
5. In **Videos**, paste a video URL and select **Play here**. For a keyword search, choose **Search Invidious** or **Search YouTube**. If a video blocks embedding, try the provider link. Playback depends on the service and the network.
6. In **Books**, check the date alongside **Weekly top 10**. A saved chart is explicitly labeled. **Full chart** opens the source.

## What is stored

- Each browser creates a random profile token. It stays in local storage along with your nickname, avatar and stars. Clearing site data loses room ownership controls. The short tag next to each name helps distinguish visitors with similar names. This is guest access, with no verified identities or account recovery.
- Every room has a public title, description, icon, privacy flag and online count. A private room has one shared password. The server stores a unique salt and a scrypt verifier. Membership belongs to the current WebSocket session. C-Chat does not store room passwords in browser storage or include them in links.
- The last 200 messages per room are kept in Cloudflare storage. Messages are readable by the service operator. This is **not end-to-end encryption**. Avoid personal information and use a fresh room password. A sender can remove their own messages. A room creator can remove messages and delete the whole room from the original browser.
- Connection, creation, message and password-attempt limits use a daily hash of the connecting IP. People on a shared network can hit these limits together. Rate-limit records are cleaned during subsequent requests.
- Six starter rooms are public. This version is meant for a small community, with one shared chat hub and a limit of 250 rooms. Before advertising an open community, plan for moderation, reporting, spam protection and operator access. There is no automated content moderation. Monitor [Cloudflare usage limits](https://developers.cloudflare.com/durable-objects/platform/pricing/).

## Data sources and maintenance

- **Books** checks the [Goodreads U.S. most-read list](https://www.goodreads.com/book/most_read?category=all&country=US&duration=w) on the first Books request of each UTC day. Goodreads generates that chart weekly. The first ten entries are shown with the chart date. If the public page blocks access or changes markup, the last successful chart remains available. A first-run fallback contains the December 20, 2026 chart. Update the fallback or parser in `src/books.js` if needed. [Goodreads no longer issues new public API keys](https://www.goodreads.com/group/show/8095-goodreads-developers).
- **Videos** uses the [YouTube privacy-enhanced player](https://support.google.com/youtube/answer/171780) after a viewer submits a video link. Choose a public [Invidious server](https://docs.invidious.io/instances/) for external playback. Switching servers preserves your query. Use Open Invidious again after switching. C-Chat links out for searches and alternative playback. It does not proxy videos or guarantee access on restricted networks.
- **Customization** lives in `public/styles.css` and `public/assets/`. For new installations, edit `initialRooms` in `src/worker.js` to set starter rooms. Data is seeded only once. Avoid changing the Durable Object class, migration tag or hub name on an existing deployment unless you plan a data migration.
- **Tests** run against Cloudflare's local runtime with simulated external book responses. `npm run check` validates Worker packaging without publishing. Tests and the dry run require no credentials.
- **Credits** include locally bundled DM Sans and Nunito fonts and Lucide icons. Their licenses are in `public/assets/`.

## Troubleshooting

| Symptom | What to check |
| --- | --- |
| Cloudflare can't find `package.json` | Check for an extra nested folder. Set the root to the directory containing both `package.json` and `wrangler.jsonc`. |
| The site loads but chat keeps reconnecting | Use the Worker's URL. Ensure WebSockets are allowed on the network. Confirm `HUB` appears under Worker bindings. |
| The Worker name doesn't match | Change the dashboard name to `c-chat`. For a new deployment with a name conflict, choose a fresh name in both the config and dashboard before deploying. |
| A site with that name already exists | Confirm that it belongs to this project before deploying. A deployment can replace an existing Worker. |
| Books shows a saved chart | Use **Full chart** for the current list. The Worker checks again on the next UTC day when someone opens Books. |
| Video unavailable | The owner may disallow embeds, the network may block a provider, or a public instance may be down. Use an available provider link. |

[GitHub upload help](https://docs.github.com/en/repositories/working-with-files/managing-files/adding-a-file-to-a-repository) · [Cloudflare Git setup](https://developers.cloudflare.com/workers/ci-cd/builds/) · [Build configuration](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/) · [WebSocket hibernation](https://developers.cloudflare.com/durable-objects/best-practices/websockets/)
