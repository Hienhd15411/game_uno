#!/usr/bin/env bash
# Deploy NoU lên Netlify qua API (không cần build). Ghi src/config.js từ biến môi trường.
#   NETLIFY_SITE_ID, NETLIFY_AUTH_TOKEN, SUPABASE_URL, SUPABASE_ANON_KEY (anon/publishable key — công khai)
set -euo pipefail
cd "$(dirname "$0")/.."
: "${NETLIFY_SITE_ID:?thiếu NETLIFY_SITE_ID}"
out=$(mktemp -d)
cp -r index.html styles.css src assets "$out/"
node -e '
const u = process.env.SUPABASE_URL || "", k = process.env.SUPABASE_ANON_KEY || "";
if (k && /service_role|sb_secret_/.test(k + Buffer.from((k.split(".")[1] || ""), "base64").toString())) { console.error("SUPABASE_ANON_KEY đang là service key!"); process.exit(1); }
require("fs").writeFileSync(process.argv[1], "window.NOU_CONFIG = " + JSON.stringify({ supabaseUrl: u, supabaseKey: k }) + ";\n");
' "$out/src/config.js"
cat > "$out/_headers" <<'H'
/*
  X-Content-Type-Options: nosniff
  Referrer-Policy: strict-origin-when-cross-origin
/assets/*
  Cache-Control: public, max-age=604800
H
(cd "$out" && zip -qr ../nou-deploy.zip .)
res=$(curl -sS --fail-with-body -X POST "https://api.netlify.com/api/v1/sites/$NETLIFY_SITE_ID/deploys" \
  -H "Authorization: Bearer ${NETLIFY_AUTH_TOKEN:-proxy-injected}" -H "Content-Type: application/zip" \
  --data-binary "@$out/../nou-deploy.zip")
echo "$res" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{const d=JSON.parse(s);console.log("deploy",d.id,d.state,d.ssl_url||d.url)})'
