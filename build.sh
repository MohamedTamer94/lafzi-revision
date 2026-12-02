#!/usr/bin/env bash
# Builds dist/firefox, dist/chrome and the zip files for each.
set -e
cd "$(dirname "$0")"
cp src/privacy.html docs/privacy.html
rm -rf dist
for t in firefox chrome; do
  mkdir -p "dist/$t"
  cp -r src/. "dist/$t/"
  cp "manifests/$t.json" "dist/$t/manifest.json"
  (cd "dist/$t" && zip -qr "../lafzi-revision-$t.zip" .)
done
echo "built: dist/firefox  dist/chrome  (+ .zip files)"
