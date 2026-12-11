#!/bin/sh
# Keep the studio running on this Mac: started at login, restarted if it stops (launchd).
#   ops/studio-service.sh install | uninstall | restart | status
# Logs: ~/Library/Logs/artifact-studio.log. Tailscale serves it at https://<this mac>:4593/ (tailscale serve --bg
# --https=4593 http://127.0.0.1:4592 once; that setting survives reboots).
set -e
LABEL=com.erictweng.artifact-studio
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
REPO="$(cd "$(dirname "$0")/.." && pwd)"
NODE="$(command -v node)"
case "$1" in
  install)
    mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
    cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array><string>$NODE</string><string>$REPO/bin/ar.mjs</string><string>studio</string><string>--port</string><string>4592</string></array>
  <key>WorkingDirectory</key><string>$REPO</string>
  <key>EnvironmentVariables</key>
  <dict>
    <key>PATH</key><string>$HOME/.local/bin:$(dirname "$NODE"):/usr/local/bin:/usr/bin:/bin:/usr/sbin:/sbin</string>
    <key>HOME</key><string>$HOME</string>
  </dict>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>ThrottleInterval</key><integer>10</integer>
  <key>StandardOutPath</key><string>$HOME/Library/Logs/artifact-studio.log</string>
  <key>StandardErrorPath</key><string>$HOME/Library/Logs/artifact-studio.log</string>
</dict>
</plist>
EOF
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
    lsof -ti :4592 | xargs kill 2>/dev/null || true   # a studio started by hand would hold the port
    sleep 1
    launchctl bootstrap "gui/$(id -u)" "$PLIST"
    echo "installed: $PLIST" ;;
  uninstall)
    launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
    rm -f "$PLIST"; echo "removed" ;;
  restart)
    launchctl kickstart -k "gui/$(id -u)/$LABEL"; echo "restarted" ;;
  status)
    launchctl print "gui/$(id -u)/$LABEL" 2>/dev/null | grep -E "state =|pid =|last exit" || echo "not installed" ;;
  *) echo "usage: $0 install | uninstall | restart | status"; exit 1 ;;
esac
