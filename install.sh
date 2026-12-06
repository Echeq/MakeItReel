#!/usr/bin/env bash
# MakeItReel installer — links every skill pack into the agent skill dirs.
#
#   ./install.sh              auto-detect ~/.claude and ~/.config/opencode/skills
#   ./install.sh --claude     only ~/.claude/skills
#   ./install.sh --opencode   only ~/.config/opencode/skills
#   ./install.sh --dry-run    print the table, touch nothing
#   ./install.sh --uninstall  remove only symlinks that point back into this repo
set -euo pipefail

REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd -P)"
SKILLS_SRC="$REPO_DIR/.opencode/skills"

CLAUDE_ROOT="${CLAUDE_CONFIG_DIR:-$HOME/.claude}"
CLAUDE_SKILLS="$CLAUDE_ROOT/skills"
OPENCODE_ROOT="${XDG_CONFIG_HOME:-$HOME/.config}/opencode"
OPENCODE_SKILLS="$OPENCODE_ROOT/skills"

MODE="auto"      # auto | claude | opencode
ACTION="install" # install | uninstall
DRY_RUN=0

usage() {
  cat <<'EOF'
Usage: ./install.sh [--claude|--opencode] [--dry-run] [--uninstall]

  (no flag)    link into every target that exists:
                 ~/.claude/skills  (if ~/.claude exists)
                 ~/.config/opencode/skills  (if that dir exists)
  --claude     force the ~/.claude/skills target
  --opencode   force the ~/.config/opencode/skills target
  --dry-run    print what would happen, change nothing
  --uninstall  remove only symlinks that point back into this repo
EOF
}

while [ "$#" -gt 0 ]; do
  case "$1" in
    --claude)   MODE="claude" ;;
    --opencode) MODE="opencode" ;;
    --dry-run)  DRY_RUN=1 ;;
    --uninstall) ACTION="uninstall" ;;
    -h|--help)  usage; exit 0 ;;
    *) printf 'install.sh: unknown option: %s\n' "$1" >&2; usage >&2; exit 2 ;;
  esac
  shift
done

[ -d "$SKILLS_SRC" ] || { printf 'install.sh: missing %s\n' "$SKILLS_SRC" >&2; exit 1; }

# Every directory under .opencode/skills that carries a SKILL.md is a pack.
PACKS=()
for d in "$SKILLS_SRC"/*/; do
  [ -f "$d/SKILL.md" ] || continue
  PACKS+=("$(basename "$d")")
done
if [ "${#PACKS[@]}" -eq 0 ]; then
  printf 'install.sh: no skill packs found under %s\n' "$SKILLS_SRC" >&2
  exit 1
fi

# Resolve the target skill dirs.
TARGETS=()
case "$MODE" in
  auto)
    if [ -d "$CLAUDE_ROOT" ]; then TARGETS+=("$CLAUDE_SKILLS"); fi
    if [ -d "$OPENCODE_SKILLS" ]; then TARGETS+=("$OPENCODE_SKILLS"); fi
    ;;
  claude)   TARGETS+=("$CLAUDE_SKILLS") ;;
  opencode) TARGETS+=("$OPENCODE_SKILLS") ;;
esac
if [ "${#TARGETS[@]}" -eq 0 ]; then
  if [ "$ACTION" = "install" ]; then
    printf 'No target found: neither %s nor %s exists.\n' "$CLAUDE_ROOT" "$OPENCODE_SKILLS" >&2
    printf 'Create one, or pass --claude / --opencode to force a target.\n' >&2
    exit 1
  fi
  printf 'Nothing to uninstall: no known skill target exists.\n'
  exit 0
fi

SRC_REAL="$(realpath -m "$SKILLS_SRC")"
REPO_REAL="$(realpath -m "$REPO_DIR")"

pretty() { printf '%s' "${1/#$HOME/~}"; }

# True when $1 is a symlink resolving somewhere inside this repo.
is_our_link() {
  local dst="$1" raw resolved
  [ -L "$dst" ] || return 1
  raw="$(readlink "$dst")"
  case "$raw" in
    /*) resolved="$(realpath -m "$raw")" ;;
    *)  resolved="$(realpath -m "$(dirname "$dst")/$raw")" ;;
  esac
  case "$resolved" in
    "$REPO_REAL"/*) return 0 ;;
    *) return 1 ;;
  esac
}

printf 'MakeItReel install — repo: %s\n' "$(pretty "$REPO_DIR")"
printf 'Mode: %s   action: %s%s\n\n' "$MODE" "$ACTION" \
  "$([ "$DRY_RUN" -eq 1 ] && printf '   (dry run)')"
printf '%-11s %-24s %s\n' "STATUS" "PACK" "TARGET"
printf '%-11s %-24s %s\n' "----------" "------------------------" "------"

for target_dir in "${TARGETS[@]}"; do
  for pack in "${PACKS[@]}"; do
    src="$SKILLS_SRC/$pack"
    dst="$target_dir/$pack"
    rel="$(realpath -m --relative-to="$target_dir" "$src")"
    dst_disp="$(pretty "$dst")"

    if [ -L "$dst" ]; then
      if is_our_link "$dst"; then
        current="$(realpath -m "$dst")"
        if [ "$ACTION" = "uninstall" ]; then
          if [ "$DRY_RUN" -eq 1 ]; then
            status="would remove"
          else
            rm -f "$dst"; status="removed"
          fi
          printf '%-11s %-24s %s\n' "$status" "$pack" "$dst_disp"
        elif [ "$current" = "$(realpath -m "$src")" ]; then
          printf '%-11s %-24s %s\n' "already" "$pack" "$dst_disp -> $(pretty "$rel")"
        elif [ "$DRY_RUN" -eq 1 ]; then
          printf '%-11s %-24s %s\n' "would relink" "$pack" "$dst_disp -> $(pretty "$rel")"
        else
          rm -f "$dst"
          ln -s "$rel" "$dst"
          printf '%-11s %-24s %s\n' "relinked" "$pack" "$dst_disp -> $(pretty "$rel")"
        fi
      else
        printf '%-11s %-24s %s\n' "skipped" "$pack" "$dst_disp (foreign symlink, left alone)"
      fi
    elif [ -e "$dst" ]; then
      printf '%-11s %-24s %s\n' "skipped" "$pack" "$dst_disp (real path, not overwritten)"
    elif [ "$ACTION" = "uninstall" ]; then
      printf '%-11s %-24s %s\n' "absent" "$pack" "$dst_disp"
    elif [ "$DRY_RUN" -eq 1 ]; then
      printf '%-11s %-24s %s\n' "would link" "$pack" "$dst_disp -> $(pretty "$rel")"
    else
      mkdir -p "$target_dir"
      ln -s "$rel" "$dst"
      printf '%-11s %-24s %s\n' "linked" "$pack" "$dst_disp -> $(pretty "$rel")"
    fi
  done
done

printf '\n'
if [ "$DRY_RUN" -eq 1 ]; then
  printf 'Dry run — nothing was changed.\n'
fi
if [ "$ACTION" = "install" ]; then
  printf 'Next: open your agent and say: make a stickman short about …\n'
fi
