#!/usr/bin/env bash
# Publishes site/dist to fareez.art: uploads to the S3 bucket behind CloudFront, removes files that
# are no longer in the build, and refreshes the CloudFront cache. Run `npm run build` first.
# GitHub Actions runs this on every push to main (.github/workflows/deploy-site.yml).
set -euo pipefail
cd "$(dirname "$0")/../dist"

BUCKET="${BUCKET:-fareezart}"
DISTRIBUTION_ID="${DISTRIBUTION_ID:-E1WZ1XAA7GB7UA}"

# Pages are re-checked every 5 minutes; images and scripts are kept for a day.
aws s3 sync . "s3://$BUCKET" --delete --only-show-errors \
  --exclude "*.html" --cache-control "public, max-age=86400"
aws s3 sync . "s3://$BUCKET" --delete --only-show-errors \
  --exclude "*" --include "*.html" --cache-control "public, max-age=300" \
  --content-type "text/html; charset=utf-8"

aws cloudfront create-invalidation --distribution-id "$DISTRIBUTION_ID" --paths "/*" \
  --query 'Invalidation.Id' --output text
echo "Published to https://fareez.art"
