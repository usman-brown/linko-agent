# Linko AI — self-hosted ChatGPT-style workspace

A Next.js App Router web app, a SQLite account/chat database, and a dependency-free Node.js gateway for native Termux. Uses your existing Ollama server and `https://ai.linko.it.com`. No paid AI SDK or database required. This is a functional MVP, not a feature-complete ChatGPT replacement or independently audited production service.

## 1. Before deployment: rotate the two exposed credentials

In your Cloudflare dashboard rotate the `phone-ai` tunnel token and remove any unknown connectors. Stop any manually running tunnel (`Ctrl+C` in its own terminal). On the phone, save the *new* token privately:

```bash
mkdir -p ~/.cloudflared
umask 077
read -rs -p 'New tunnel token: ' TOKEN; echo
printf '%s' "$TOKEN" > ~/.cloudflared/phone-ai.token
unset TOKEN
chmod 600 ~/.cloudflared/phone-ai.token
openssl rand -hex 32 > ~/.ollama-api-key
chmod 600 ~/.ollama-api-key
```

The new key takes effect when the gateway restarts. Replace old keys in Draftly and other clients. Do not commit `.env.local`, keys, token files, or database backups. Keep the Cloudflare route `ai.linko.it.com` -> **HTTP** `127.0.0.1:2672`, not HTTPS on the origin. Ollama must stay loopback-only on 2671.

## 2. Install the phone gateway and supervisor

Unzip the project on your Mac. From the folder containing `linko-ai/`:

```bash
scp -P 8022 -r linko-ai u0_a338@192.168.18.88:~/
ssh -p 8022 u0_a338@192.168.18.88
cd ~/linko-ai
bash phone/install-services.sh
```

Before running installer, close any manually started Ollama, Node gateway or Cloudflare tunnel; installer stops the old `ai-*` tmux sessions but deliberately does not kill unrelated processes. It backs up the old startup script and replaces it with runit startup, and uses bounded logs. No npm install needed on the phone for the gateway. `termux-services` package and its profile script must be available; if service startup fails, reopen Termux and run `bash ~/ai-server/start.sh`.

Check status and logs:

```bash
export SVDIR="$PREFIX/var/service"
sv status linko-ollama linko-gateway linko-tunnel
tail -n 30 ~/linko-phone/logs/linko-tunnel/current
curl -i https://ai.linko.it.com/v1/models -H "Authorization: Bearer $(cat ~/.ollama-api-key)"
```

Restart tunnel only: `sv restart linko-tunnel`. Restart gateway after API key rotation: `sv restart linko-gateway`. Use `sv down linko-tunnel` to intentionally stop it. Service supervisor restarts processes that exit, not hung processes. It cannot recover if Android kills the whole Termux app. Existing Termux:Boot configuration calling `~/ai-server/start.sh` works with the replacement. Otherwise install Termux:Boot from same signing source as Termux, open it once, then create a boot script:

```bash
mkdir -p ~/.termux/boot
cat > ~/.termux/boot/linko-start <<'BOOT'
#!/data/data/com.termux/files/usr/bin/bash
termux-wake-lock
sshd
bash "$HOME/ai-server/start.sh"
BOOT
chmod 700 ~/.termux/boot/linko-start
```

Do not create a second boot script if one already runs these commands. Enable no battery restrictions and background autostart for Termux and Termux:Boot. Reboot and test. A wake lock uses battery and Android can still terminate apps.

## 3. Run the web workspace on a supported computer

Use a supported macOS/Linux/Windows machine with Node.js 22.13+ (22 or 24 LTS recommended; on older macOS use a supported OS/host). `node:sqlite` is used and needs no native database addon. Next.js native build binaries may not support Android directly, so the phone is the inference server, not the required web host. The UI runs on your Mac or a separate persistent Linux host.

From the unzipped `linko-ai` folder on Mac:

```bash
npm install
cp .env.example .env.local
chmod 600 .env.local
nano .env.local
```

Set `OLLAMA_API_KEY` to the freshly rotated gateway key (retrieve with `cat ~/.ollama-api-key` in the phone terminal). Keep `OLLAMA_BASE_URL=https://ai.linko.it.com` and `APP_ORIGIN=http://localhost:3000` for local development. Never use a `NEXT_PUBLIC_` variable for secrets. To avoid a Cloudflare round trip while on the same network, you can forward a private SSH port and configure `OLLAMA_BASE_URL=http://127.0.0.1:2672`:

```bash
ssh -N -L 2672:127.0.0.1:2672 -p 8022 u0_a338@192.168.18.88
```

In another terminal, from the project root:

```bash
npm run admin
npm test
npm run dev
```

Create your own email/password (minimum 12 characters); no default account. Open exactly http://localhost:3000 and sign in. For production run `npm run build` then `npm start`. First install generates a lockfile; commit it after reviewing dependencies and run `npm audit`. Dependency installation/build was not possible in the packaging environment, so verify locally before deployment.

## 4. Worldwide web access

The existing `ai.linko.it.com` is the inference API, not the chat UI. For a public UI, use either a persistent host or Vercel with clear limitations.

### Option A: persistent host (recommended for this SQLite design)

Deploy the Next.js app to a persistent Linux host with a writable durable volume, or keep your Mac running and create a *separate* Cloudflare tunnel on the Mac. Route a separate hostname such as `chat.linko.it.com` -> HTTP `127.0.0.1:3000` on the machine hosting Next.js. Do not alter `ai.linko.it.com` or the main website records. Set `APP_ORIGIN=https://chat.linko.it.com` **before** restarting the web app. Auth cookies become Secure. Use a Cloudflare named tunnel and restrict access if desired. The Mac must stay online if hosting the UI there.

### Option B: Vercel (demo/limited)

This repo includes `vercel.json` and a Vercel `/tmp` SQLite fallback (`DATABASE_PATH` defaults to `/tmp/linko.sqlite` when `VERCEL` is set). This is **not durable production storage**: serverless filesystem data can be lost on cold starts, redeploys, or instance changes. Use it only for demos/testing unless you migrate to managed persistent storage.

1. Import the GitHub repo in Vercel.
2. Set environment variables:
   - `APP_ORIGIN=https://<your-vercel-domain>`
   - `OLLAMA_BASE_URL=https://ai.linko.it.com` (or your gateway URL reachable from Vercel)
   - `OLLAMA_API_KEY=<rotated gateway key>`
   - `ALLOWED_MODELS=qwen2.5:0.5b,qwen2.5-coder:1.5b,draftly-fast`
   - `DATABASE_PATH=/tmp/linko.sqlite` (optional; default on Vercel)
3. Deploy. After deployment, register the first user via `/api/auth/register` or create an admin through a controlled process; `/tmp` data is ephemeral.

For durable deployment, migrate SQLite/users/sessions/chats/rate limits to managed infrastructure (e.g., Postgres/Redis/object storage) and run with persistent concurrency controls. No claims of free always-on hosting.

## Features

- Responsive light/dark interface, private login, and user self-registration; administrator can also provision accounts and disable user sessions.
- Chat history persisted by user, search, rename, delete, model selection, general/code/email/study modes, markdown and code blocks, copy, text file attachments, cancel streaming, browser voice dictation and read-aloud.
- `/calc (45+27)*3` runs a bounded arithmetic parser, not arbitrary JavaScript. AI assistant modes do not execute arbitrary commands, browse the web, or autonomously act on external accounts.
- Admin dashboard: counts, user management, allowed models, context size, output token cap, keep-alive and recent account activity. `ALLOWED_MODELS` in `.env.local` and the phone gateway allowlist must both include new models (gateway service env can be edited). Download models locally, not from public HTTP.
- Browser voice uses Web Speech API; availability depends on browser and permission. Speech recognition may send audio to browser provider; no private offline speech guarantee or realtime duplex voice. Text attachments are plain text up to 12KB; no PDFs/images/audio parsing. Chat memory is recent messages, not cross-chat semantic memory.

## AI agent

The chat assistant is a server-mediated LLM agent: the browser sends user input to the Next.js API, the API builds a prompt, forwards it to the configured Ollama/gateway endpoint, and streams the model output back as NDJSON.

### Behavior

- **Modes**: The UI selects a mode; the API maps it to a system prompt:
  - `chat` — general helpful assistant, accurate and concise.
  - `code` — coding assistant with practical, safe code and brief explanation.
  - `email` — Draftly email assistant (subject, greeting, body, sign-off; placeholders for missing info).
  - `study` — patient tutor with simple explanations and examples.
- **Context**: Recent chat messages are included in a bounded context window (`contextWindow(..., floor(context*2.5))`). Memory is per-chat recent messages only; no cross-chat semantic memory or external retrieval.
- **Streaming**: `/api/chat` streams NDJSON deltas and persists the completed assistant reply only after a finished response. User messages are persisted before inference.
- **Tool-like command**: Messages starting with `/calc ` are evaluated by a bounded arithmetic parser (`+ - * / ()`, numbers). No arbitrary JavaScript/eval.
- **Safety limits**: No shell execution, web browsing, file system access, or autonomous external actions. Requests are authenticated, origin-checked, rate-limited, model-allowlisted, and size/time bounded (4000s generation timeout, 16KB input, 200000-character streamed answer cap, one active generation globally).

### API contract

`POST /api/chat` (authenticated, same-origin)

```json
{
  "chatId": "string",
  "text": "string",
  "model": "allowed-model-id",
  "mode": "chat|code|email|study"
}
```

Response: `application/x-ndjson` lines like:

```json
{"delta":"..."}
{"done":true}
```

or

```json
{"error":"..."}
```

### Configuration

- `OLLAMA_BASE_URL` / `OLLAMA_API_KEY` — upstream model gateway.
- `ALLOWED_MODELS` — server-side model allowlist.
- Admin settings — allowed models exposed to users, context size (`1024/2048/4096`), max output tokens (`32-512`), keep-alive (`2m/5m/10m/30m`).

## Security and limits

Passwords use salted scrypt; sessions use random tokens stored as hashes and HttpOnly SameSite cookies. Mutating requests check exact origin. Per-user chat ownership and admin checks happen on the server. Gateway key is timing-safe compared, endpoints/model allowlisted, body sizes bounded, no arbitrary tool execution, one inference at a time, 4000s timeout, model context capped at 4096 and output at 512 tokens, no automatic retry of generation. Use a single web process and a single gateway; limits are process-local. Public AI key holders can call the gateway independently, so do not share the key broadly. Login limit is global, so add Cloudflare WAF/rate limiting or Access for public internet use. No MFA, password reset email, OAuth, encryption at rest, distributed rate limits, full audit or compliance review. Chats are stored on disk in plaintext; restrict filesystem and backups. No user-facing request for arbitrary shell access.

## Performance tuning

Start with `qwen2.5:0.5b` or `draftly-fast`; use `qwen2.5-coder:1.5b` for coding. Admin default context 2048 and output 256; lower to 1024/150 if needed. Gateway limits apply to native chat and generate; OpenAI-compatible chat uses server global context and bounded output. The phone keeps only one model loaded to minimize memory pressure. Streaming improves time to first visible text, not actual token throughput. Keep phone cool and powered safely; no latency guarantee.

## API contract

Web app (cookie authentication, exact Origin for mutations):
- POST `/api/auth/login` {email,password}; POST `/api/auth/register` {email,password}; POST `/api/auth/logout`; GET `/api/auth/me`.
- GET `/api/models` returns {models,online}; GET/POST `/api/chats` lists up to 200 / creates {model}; GET/PATCH/DELETE `/api/chats/:id` gets messages / renames {title} / deletes.
- POST `/api/chat` {chatId,text,model,mode} returns NDJSON `{delta}` chunks then `{done:true}`; `{error}` for interrupted streams. User prompt is persisted before inference; incomplete assistant replies are not stored. Do not automatically retry mutations (can duplicate messages).
- GET `/api/admin`, POST `/api/admin/users` {email,password}, PATCH `/api/admin/users/:id` {active}, PATCH `/api/admin/settings` {models,context,maxTokens,keepAlive}. Admin only.
- JSON errors `{error: string}` with HTTP 400/401/403/404/409/429/502/503.

Phone gateway (Bearer key): GET `/api/tags`, GET `/v1/models`, POST `/api/chat`, POST `/api/generate`, POST `/v1/chat/completions`. Native NDJSON and OpenAI SSE forwarded; optional tools/images/structured response options are not passed through; text messages only. Request schema is intentionally restricted. Test gateway using authenticated curls. Never expose raw port 2671 to the public internet.

## Verification

`npm test` uses Node's test runner with real in-memory SQLite and fake upstream model responses. Backend/gateway tests can run without npm dependencies. Full Next.js build, real browser flows, microphone, and actual Android deployment remain to be tested. No credentials are bundled.
