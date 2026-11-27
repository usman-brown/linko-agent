#!/data/data/com.termux/files/usr/bin/bash
set -euo pipefail
umask 077
: "${PREFIX:?Run this script in native Termux, not Ubuntu}"
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
DEST="$HOME/linko-phone"
KEY="$HOME/.ollama-api-key"
TOKEN="$HOME/.cloudflared/phone-ai.token"
for bin in node ollama cloudflared; do command -v "$bin" >/dev/null || { echo "Install $bin first"; exit 1; }; done
mkdir -p "$HOME/.cloudflared"
if [ ! -s "$TOKEN" ]; then
  read -rs -p 'Paste your current Cloudflare tunnel token: ' t; echo
  [[ "$t" == eyJ* ]] || { echo 'Expected a token beginning eyJ'; exit 1; }
  printf '%s' "$t" > "$TOKEN"; unset t
fi
if [ ! -s "$KEY" ]; then openssl rand -hex 32 > "$KEY"; fi
chmod 600 "$TOKEN" "$KEY"
pkg install -y termux-services
mkdir -p "$DEST/phone" "$DEST/lib" "$DEST/logs"
cp "$ROOT/phone/gateway.mjs" "$DEST/phone/"
cp "$ROOT/lib/security.mjs" "$DEST/lib/"
export SVDIR="$PREFIX/var/service"
mkdir -p "$SVDIR"
for s in linko-ollama linko-gateway linko-tunnel; do
  mkdir -p "$SVDIR/$s/log" "$DEST/logs/$s"
  touch "$SVDIR/$s/down"
  if command -v sv >/dev/null; then sv down "$s" >/dev/null 2>&1 || true; fi
  cat > "$SVDIR/$s/log/run" <<RUN
#!$PREFIX/bin/sh
exec $PREFIX/bin/svlogd -tt "$DEST/logs/$s"
RUN
  chmod 700 "$SVDIR/$s/log/run"
  printf 's1000000\nn4\n' > "$DEST/logs/$s/config"
done
cat > "$SVDIR/linko-ollama/run" <<RUN
#!$PREFIX/bin/sh
exec 2>&1
export OLLAMA_HOST=127.0.0.1:2671 OLLAMA_NUM_PARALLEL=1 OLLAMA_MAX_LOADED_MODELS=1 OLLAMA_CONTEXT_LENGTH=2048 OLLAMA_KEEP_ALIVE=10m
exec $PREFIX/bin/ollama serve
RUN
cat > "$SVDIR/linko-gateway/run" <<RUN
#!$PREFIX/bin/sh
exec 2>&1
exec $PREFIX/bin/node "$DEST/phone/gateway.mjs"
RUN
cat > "$SVDIR/linko-tunnel/run" <<RUN
#!$PREFIX/bin/sh
exec 2>&1
exec $PREFIX/bin/cloudflared tunnel --no-autoupdate run --token-file "$TOKEN"
RUN
chmod 700 "$SVDIR"/linko-{ollama,gateway,tunnel}/run
# Stop old project-specific tmux sessions. Also close any manually started foreground
# Ollama/gateway/cloudflared on these ports before running this installer.
if command -v tmux >/dev/null; then for s in ai-ollama ai-gateway ai-tunnel; do tmux kill-session -t "=$s" 2>/dev/null || true; done; fi
# Replace old startup entry point so Termux:Boot does not create duplicate processes.
mkdir -p "$HOME/ai-server"
if [ -f "$HOME/ai-server/start.sh" ]; then cp "$HOME/ai-server/start.sh" "$HOME/ai-server/start.sh.backup-$(date +%s)"; fi
cat > "$HOME/ai-server/start.sh" <<RUN
#!$PREFIX/bin/bash
export SVDIR="$SVDIR"
termux-wake-lock
. "$PREFIX/etc/profile.d/start-services.sh"
for service in linko-ollama linko-gateway linko-tunnel; do sv up "\$service" || true; done
RUN
chmod 700 "$HOME/ai-server/start.sh"
# Existing Termux:Boot scripts may call this same start.sh. Avoid adding a second one
# if you already configured it. See README to configure reboot startup.
termux-wake-lock
set +u
. "$PREFIX/etc/profile.d/start-services.sh"
set -u
for s in linko-ollama linko-gateway linko-tunnel; do rm -f "$SVDIR/$s/down"; done
sleep 3
for s in linko-ollama linko-gateway linko-tunnel; do sv up "$s" || true; sv status "$s" || true; done
echo 'Service logs: ~/linko-phone/logs/{linko-ollama,linko-gateway,linko-tunnel}/current'
echo 'Test: curl -i https://ai.linko.it.com/v1/models -H "Authorization: Bearer $(cat ~/.ollama-api-key)"'
