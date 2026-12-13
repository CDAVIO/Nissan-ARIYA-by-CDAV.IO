#!/bin/zsh
# Nissan ARIYA by CDAV.IO — double-click this file to start the app on your Mac.
# It runs the small local server in this folder and opens the app in its own window.
# Close this Terminal window (or press Ctrl+C) to stop the app.

export PATH="$HOME/.local/bin:/opt/homebrew/bin:/usr/local/bin:$PATH"
cd "$(dirname "$0")" || exit 1

PORT="${PORT:-4173}"
URL="http://localhost:$PORT"

print ""
print "  Nissan ARIYA by CDAV.IO"
print "  -----------------------"

if ! command -v node >/dev/null 2>&1; then
  print "  Node.js is needed to run the app (version 18 or newer)."
  print "  Install it from https://nodejs.org and double-click this file again."
  print ""
  read -k 1 "?  Press any key to close."
  exit 1
fi

open_app() {
  local app
  for app in "Google Chrome" "Microsoft Edge" "Brave Browser"; do
    if [[ -d "/Applications/$app.app" || -d "$HOME/Applications/$app.app" ]]; then
      open -na "$app" --args --app="$URL"
      print "  Opened in $app."
      return
    fi
  done
  print "  Google Chrome or Microsoft Edge is needed to talk to an OBD adapter."
  print "  Opening your default browser instead: Test Mode still works there."
  open "$URL"
}

is_up() { curl -s -o /dev/null --max-time 1 "$URL/"; }

if is_up; then
  print "  The app is already running at $URL"
  open_app
  exit 0
fi

node server.js &
SERVER=$!
trap 'kill $SERVER 2>/dev/null' EXIT INT TERM HUP

for i in {1..40}; do
  is_up && break
  kill -0 $SERVER 2>/dev/null || { print "  The server could not start."; read -k 1 "?  Press any key to close."; exit 1; }
  sleep 0.25
done

open_app
print "  Keep this window open while you use the app. Close it to stop."
print ""
wait $SERVER
