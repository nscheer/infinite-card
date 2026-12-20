#!/usr/bin/env bash
# Uploads the pages (*.html) in a folder to the website over SFTP, then checks the live pages.
# Usage: deploy.sh <folder>, which must hold index.html. Needs SFTP_USERNAME, SFTP_PASSWORD and SFTP_DIR.
set -euo pipefail

folder=$1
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
mkdir "$tmp/pages" "$tmp/live"
cp "$folder"/*.html "$tmp/pages/"
test -f "$tmp/pages/index.html"
# index.html goes online last, so it never links to a page that is not there yet.
pages=()
for page in "$tmp"/pages/*.html; do
  name=$(basename "$page")
  [ "$name" = index.html ] || pages+=("$name")
done
pages+=(index.html)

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
{
  echo "cd \"$SFTP_DIR\""
  echo "ls index.html"
  for name in "${pages[@]}"; do echo "put \"$tmp/pages/$name\" $name.new"; done
} | run_sftp

for name in "${pages[@]}"; do
  if ! run_sftp <<CMD
cd "$SFTP_DIR"
rename $name.new $name
CMD
  then
    echo "The server does not replace files by renaming; overwriting $name directly."
    run_sftp <<CMD
cd "$SFTP_DIR"
put "$tmp/pages/$name" $name
-rm $name.new
CMD
  fi
done

# The start page is checked at the address visitors use.
is_live() { # name
  local path=$1
  [ "$path" = index.html ] && path=
  curl -fsS --max-time 20 "$url$path?check=$(date +%s)" -o "$tmp/live/$1" && cmp -s "$tmp/pages/$1" "$tmp/live/$1"
}
for name in "${pages[@]}"; do
  for attempt in 1 2 3 4 5 6; do
    if is_live "$name"; then
      echo "Live: $name"
      continue 2
    fi
    [ "$attempt" = 6 ] || sleep "${RETRY_DELAY:-5}"
  done
  echo "Uploaded, but $url does not show the new $name." >&2
  exit 1
done
echo "Live at $url"
