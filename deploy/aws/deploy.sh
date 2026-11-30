#!/usr/bin/env bash
# Deploy Dubash web + call API to AWS (always-free tier). Run from anywhere:
#   bash deploy/aws/deploy.sh            # region defaults to ap-south-1 (Mumbai)
#   BUDGET_EMAIL=you@example.com bash deploy/aws/deploy.sh   # adds a $1 cost alert
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
ROOT="$(cd "$HERE/../.." && pwd)"
export DUBASH_REGION="${DUBASH_REGION:-ap-south-1}"
PARAM=/dubash/firebase-service-account

# LiveKit Cloud credentials: same project the translator uses.
set -a; source "$ROOT/backend/translator/.env.local"; set +a
: "${LIVEKIT_URL:?missing in backend/translator/.env.local}"

echo "→ Firebase service account -> SSM SecureString $PARAM"
SA="$ROOT/backend/api/firebase-service-account.json"
if [[ -f "$SA" ]]; then
  aws ssm put-parameter --region "$DUBASH_REGION" --name "$PARAM" --type SecureString \
    --value "file://$SA" --overwrite >/dev/null
else
  echo "  (no $SA — sign-in and ringing will report 'firebase not configured')"
fi

echo "→ Building call API bundle"
(cd "$ROOT/backend/api" && pnpm install --frozen-lockfile >/dev/null && pnpm -s build:lambda)

echo "→ Building static web (tokens via same-origin /api/web-token)"
(cd "$ROOT/frontend/web" && pnpm install --frozen-lockfile >/dev/null && \
  DUBASH_STATIC=1 NEXT_PUBLIC_TOKEN_URL=/api/web-token NEXT_PUBLIC_APK_URL="${APK_URL:-https://github.com/VirusHacks/dubash/releases/latest/download/Dubash.apk}" pnpm exec next build >/dev/null)

cd "$HERE"
pnpm install --frozen-lockfile >/dev/null
ACCOUNT="$(aws sts get-caller-identity --query Account --output text)"
export CDK_DEFAULT_ACCOUNT="$ACCOUNT"

echo "→ CDK bootstrap (once per account/region)"
npx cdk bootstrap "aws://$ACCOUNT/$DUBASH_REGION" >/dev/null

echo "→ Changes"
npx cdk diff Dubash || true

echo "→ Deploying"
npx cdk deploy Dubash --require-approval never --outputs-file "$HERE/outputs.json"
echo
echo "Done. Web: $(node -p "require('$HERE/outputs.json').Dubash.WebUrl")"
echo "      API: $(node -p "require('$HERE/outputs.json').Dubash.ApiUrl")  (EXPO_PUBLIC_API_URL)"
