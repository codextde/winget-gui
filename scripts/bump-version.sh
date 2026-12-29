#!/usr/bin/env bash
# Sets the version everywhere it is written: scripts/bump-version.sh 1.0.1
# With --check it only fails when a file has another version.
set -euo pipefail
cd "$(dirname "$0")/.."

check=false
if [ "${1:-}" = --check ]; then check=true; shift; fi
version="${1:-}"
[[ "$version" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "usage: $0 [--check] 1.0.1" >&2; exit 2; }

if [ "$check" = false ]; then
  perl -pi -e 's/^  "version": "[^"]+"/  "version": "'"$version"'"/' package.json src-tauri/tauri.conf.json
  perl -0pi -e 's/^version = "[^"]+"/version = "'"$version"'"/m' src-tauri/Cargo.toml
  perl -0pi -e 's/(name = "winget-gui"\nversion = )"[^"]+"/$1"'"$version"'"/' src-tauri/Cargo.lock
fi

for file in package.json src-tauri/tauri.conf.json; do
  [ "$(jq -r .version "$file")" = "$version" ] || { echo "::error::$file is not at $version" >&2; exit 1; }
done
grep -qx "version = \"$version\"" src-tauri/Cargo.toml || { echo "::error::src-tauri/Cargo.toml is not at $version" >&2; exit 1; }
grep -qE "^## $version( |$)" CHANGELOG.md || { echo "::error::CHANGELOG.md has no entry for $version" >&2; exit 1; }
echo "Version $version"
