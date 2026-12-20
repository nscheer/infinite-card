#!/usr/bin/env bash
# Uploads a built page to the website as index.html over SFTP, then checks the live page.
# Usage: deploy.sh <file>. Needs SFTP_USERNAME, SFTP_PASSWORD and SFTP_DIR.
set -euo pipefail

file=$1
: "${SFTP_USERNAME:?variable SFTP_USERNAME is not set}"
: "${SFTP_PASSWORD:?secret SFTP_PASSWORD is not set}"
: "${SFTP_DIR:?variable SFTP_DIR is not set}"
host=${SFTP_HOST:-www.infinite-card.de}
port=${SFTP_PORT:-22}
url=${SITE_URL:-https://www.infinite-card.de/}
# The pinned host key: the password is only ever sent to this server.
known_hosts=${KNOWN_HOSTS:-$(dirname "$0")/known_hosts}

tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp "$file" "$tmp/page.html"

# ssh asks this helper for the password, so it never appears in a command line.
export SFTP_PASSWORD
printf '#!/bin/sh\nprintf "%%s\\n" "$SFTP_PASSWORD"\n' > "$tmp/askpass"
chmod 700 "$tmp/askpass"
export SSH_ASKPASS="$tmp/askpass" SSH_ASKPASS_REQUIRE=force

run_sftp() { # reads sftp commands from stdin; the first failing one ends the run
  sftp -q -o BatchMode=no -o NumberOfPasswordPrompts=1 -o PubkeyAuthentication=no \
    -o StrictHostKeyChecking=yes -o UserKnownHostsFile="$known_hosts" -o ConnectTimeout=20 \
    -P "$port" -b - "$SFTP_USERNAME@$host"
}

# The folder must already hold the website, so a wrong SFTP_DIR changes nothing.
# Upload under another name first, so visitors never get a half-written page.
run_sftp <<CMD
cd "$SFTP_DIR"
ls index.html
put "$tmp/page.html" index.html.new
CMD

if ! run_sftp <<CMD
cd "$SFTP_DIR"
rename index.html.new index.html
CMD
then
  echo "The server does not replace files by renaming; overwriting index.html directly."
  run_sftp <<CMD
cd "$SFTP_DIR"
put "$tmp/page.html" index.html
-rm index.html.new
CMD
fi

for _ in 1 2 3 4 5 6; do
  if curl -fsS --max-time 20 "$url?check=$(date +%s)" -o "$tmp/live.html" && cmp -s "$tmp/page.html" "$tmp/live.html"; then
    echo "Live at $url"
    exit 0
  fi
  sleep "${RETRY_DELAY:-5}"
done
echo "Uploaded, but $url does not show the new page." >&2
exit 1
