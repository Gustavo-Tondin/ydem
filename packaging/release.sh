#!/usr/bin/env bash
# A release in two steps:
#   packaging/release.sh             checks, then pushes main and the tag v<version of package.json>;
#                                    the workflow leaves a draft release with the AppImage
#   packaging/release.sh --publish   publishes that draft and makes it Latest: every installed app
#                                    offers it within a day
# AUDIT: a command run on the repo before anything is pushed (it stops the release if it fails).
set -euo pipefail
cd "$(dirname "$0")/.."

die() { echo "release: $*" >&2; exit 1; }
ask() { read -rp "$1 [y/N] " answer && [ "$answer" = y ] || die "stopped"; }

version=$(node -p 'require("./package.json").version')
tag="v$version"

if [ "${1:-}" = --publish ]; then
  ok=$(gh run list --workflow release.yml --branch "$tag" --limit 1 --json conclusion --jq '.[0].conclusion')
  [ "$ok" = success ] || die "the workflow of $tag is not green (${ok:-no run, or still going})"
  files=$(gh release view "$tag" --json isDraft,assets --jq 'select(.isDraft) | [.assets[].name] | sort | join(" ")')
  [ "$files" = "latest-linux.yml ydem-linux.AppImage" ] || die "no draft of $tag with its two files (found: ${files:-none})"
  ask "Publish $tag as Latest?"
  exec gh release edit "$tag" --draft=false --latest
fi

[ "$(git branch --show-current)" = main ] || die "not on main"
[ -z "$(git status --porcelain)" ] || die "there are changes not committed"
grep -q "^## $version " CHANGELOG.md || die "CHANGELOG.md has no section $version"
[ -z "$(git ls-remote --tags origin "$tag")" ] || die "$tag is on GitHub already; bump the version"
npm test --silent > /dev/null || die "npm test failed"
[ -z "${AUDIT:-}" ] || $AUDIT || die "the audit found something"
ask "Push main ($(git rev-list --count origin/main..main) commits) and $tag to $(git remote get-url origin)?"
git tag -f "$tag"
git push --atomic origin main "$tag"
echo "Watch it: gh run watch · then: packaging/release.sh --publish"
