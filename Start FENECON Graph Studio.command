#!/bin/bash
cd "$(dirname "$0")"
if [ -f "dist/index.html" ] && command -v node >/dev/null 2>&1; then
  node server.mjs --open
elif [ -f "dist/index.html" ] && command -v python3 >/dev/null 2>&1; then
  PORT=4173
  echo "Starte FENECON Graph Studio auf http://127.0.0.1:$PORT ..."
  (sleep 1 && open "http://127.0.0.1:$PORT") &
  python3 -c "
import http.server, socketserver
class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory='dist', **kwargs)
Handler.extensions_map.update({'.mjs': 'application/javascript', '.js': 'application/javascript'})
with socketserver.TCPServer(('127.0.0.1', $PORT), Handler) as httpd:
    httpd.serve_forever()
"
elif command -v npm >/dev/null 2>&1; then
  if [ ! -d "node_modules" ]; then
    echo "Installiere Pakete..."
    npm install
  fi
  echo "Baue FENECON Graph Studio..."
  npm run build
  node server.mjs --open
else
  echo "Bitte Node.js oder Python 3 installieren, um FENECON Graph Studio zu starten."
  read -r -p "Enter druecken zum Beenden..."
fi
