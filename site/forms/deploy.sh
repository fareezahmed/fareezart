#!/usr/bin/env bash
# Deploys the fareez.art form service and records its address for the site build.
#
#   TO_ADDRESS=you@example.com ./forms/deploy.sh
#
# Optional: AWS_PROFILE, REGION (default ap-southeast-2), STACK (default fareez-art-forms),
# ORIGINS (default https://fareez.art,https://www.fareez.art).
# Afterwards run `npm run build` and upload dist/ so the pages use the new address.
set -euo pipefail
cd "$(dirname "$0")"

: "${TO_ADDRESS:?Set TO_ADDRESS to the inbox that should receive form messages}"
REGION="${REGION:-ap-southeast-2}"
STACK="${STACK:-fareez-art-forms}"
ORIGINS="${ORIGINS:-https://fareez.art,https://www.fareez.art}"

echo "Deploying stack $STACK in $REGION…"
aws cloudformation deploy \
  --region "$REGION" \
  --stack-name "$STACK" \
  --template-file template.yaml \
  --capabilities CAPABILITY_IAM \
  --parameter-overrides "ToAddress=$TO_ADDRESS" "AllowedOrigins=$ORIGINS" \
  --no-fail-on-empty-changeset

output() {
  aws cloudformation describe-stacks --region "$REGION" --stack-name "$STACK" \
    --query "Stacks[0].Outputs[?OutputKey=='$1'].OutputValue" --output text
}
FN="$(output FunctionName)"
URL="$(output FormEndpoint)"

echo "Uploading the function code…"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
cp index.mjs "$TMP/"
(cd "$TMP" && zip -q function.zip index.mjs)
aws lambda update-function-code --region "$REGION" --function-name "$FN" \
  --zip-file "fileb://$TMP/function.zip" >/dev/null
aws lambda wait function-updated --region "$REGION" --function-name "$FN"

printf '%s\n' "$URL" > endpoint.txt
echo "Form endpoint: $URL (saved to forms/endpoint.txt)"
echo "SES checks the domain's DKIM records within a few minutes; until then sending fails."
