#!/bin/sh
set -eu

API_BASE="${API_BASE:-/api/v1}"
AUTH_URL="${AUTH_URL:-https://auth.famoacademy.ir}"
MAIN_SITE_URL="${MAIN_SITE_URL:-https://famoacademy.ir}"
TEACHER_URL="${TEACHER_URL:-https://teacher.famoacademy.ir}"
ENV_JS_PATH="${ENV_JS_PATH:-/usr/share/nginx/html/env.js}"

escape_js_string() {
  printf '%s' "$1" | tr -d '\r\n' | sed \
    -e 's/\\/\\\\/g' \
    -e 's/"/\\"/g' \
    -e 's/</\\u003c/g' \
    -e 's/>/\\u003e/g'
}

API_BASE_ESC="$(escape_js_string "$API_BASE")"
AUTH_URL_ESC="$(escape_js_string "$AUTH_URL")"
MAIN_SITE_URL_ESC="$(escape_js_string "$MAIN_SITE_URL")"
TEACHER_URL_ESC="$(escape_js_string "$TEACHER_URL")"

cat <<EOF > "$ENV_JS_PATH"
window.FAMO_ENV = {
  "API_BASE": "${API_BASE_ESC}",
  "AUTH_URL": "${AUTH_URL_ESC}",
  "MAIN_SITE_URL": "${MAIN_SITE_URL_ESC}",
  "TEACHER_URL": "${TEACHER_URL_ESC}"
};
EOF

if [ "$#" -gt 0 ]; then
  exec "$@"
fi
