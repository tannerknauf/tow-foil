#!/usr/bin/env bash
# Puts the game on its website, the gh-pages branch. Usage: publish.sh live | publish.sh preview <number> | publish.sh remove <number>
set -euo pipefail
what=$1; num=${2:-}; [[ -z "$num" || "$num" =~ ^[0-9]+$ ]] || { echo "bad number"; exit 1; }
here=$(git rev-parse --show-toplevel); site=$(mktemp -d); remote=$(git -C "$here" remote get-url origin)
for try in 1 2 3 4; do
  rm -rf "$site"; git worktree prune
  if git ls-remote --exit-code --heads origin gh-pages >/dev/null; then git fetch -q --depth 1 origin gh-pages; git worktree add -q --detach "$site" FETCH_HEAD
  else git worktree add -q --detach "$site" HEAD; git -C "$site" checkout -q --orphan site-start; git -C "$site" rm -rqf . ; fi
  case $what in
    live) find "$site" -mindepth 1 -maxdepth 1 ! -name .git ! -name preview -exec rm -rf {} +; to=$site;;
    preview) to=$site/preview/$num; rm -rf "$to"; mkdir -p "$to";;
    remove) rm -rf "$site/preview/$num"; to=;;
    *) echo "live, preview or remove"; exit 1;;
  esac
  if [[ -n "$to" ]]; then cp "$here"/index.html "$here"/*.js "$to"/; cp -r "$here"/mod "$to"/mod; fi
  touch "$site/.nojekyll"; git -C "$site" add -A
  if git -C "$site" diff --cached --quiet; then echo "nothing to change"; git worktree remove -f "$site"; exit 0; fi
  git -C "$site" -c user.name=site -c user.email=site@users.noreply.github.com commit -qm "$what $num"
  if git -C "$site" push -q "$remote" HEAD:gh-pages; then git worktree remove -f "$site"; echo "done: $what $num"; exit 0; fi
  git worktree remove -f "$site"; sleep $((try * 3))              # someone else got in first: start again from theirs
done
exit 1
