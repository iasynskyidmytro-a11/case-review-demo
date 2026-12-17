# Shared by pre-commit and pre-push, which read it with "."; it is not a hook.
# The settings guard.gitleaks and guard.private: README, "Getting started".
#
# Every check fails closed: a missing gitleaks, a missing rule file or a step
# that cannot be carried out refuses, as a finding does.

fail() { echo "$hook: REFUSED - $1" >&2; exit 1; }

root=$(git rev-parse --show-toplevel) || fail "the repository cannot be found"

public="$root/.gitleaks.toml"
[ -f "$public" ] || fail ".gitleaks.toml is missing, the check cannot run"

gitleaks=$(git config --get guard.gitleaks)
case $? in
  0) ;;
  1) gitleaks=$(command -v gitleaks) || fail "gitleaks is not installed, the check cannot run (README, \"Getting started\")" ;;
  *) fail "the setting guard.gitleaks cannot be read" ;;
esac
[ -x "$gitleaks" ] || fail "gitleaks at $gitleaks cannot be run"

private=$(git config --get guard.private)
case $? in
  0) [ -f "$private/gitleaks.toml" ] || fail "guard.private is set, but $private/gitleaks.toml is missing" ;;
  1) private=
     echo "$hook: no private rules on this computer (git config guard.private), the public rules only" >&2 ;;
  *) fail "the setting guard.private cannot be read" ;;
esac

# $1: the added lines, $2: where they come from. The strings are matched
# without regard to case; a quoted pattern in "case" matches them literally.
check_private_strings() {
  [ -s "$private/private-strings.txt" ] || return 0
  lines=$(printf '%s\n' "$1" | tr '[:upper:]' '[:lower:]') || fail "the added lines cannot be read"
  list=$(tr -d '\r' < "$private/private-strings.txt" | tr '[:upper:]' '[:lower:]') \
    || fail "private-strings.txt cannot be read"
  old_ifs=$IFS
  IFS='
'
  for s in $list; do
    [ -n "$s" ] || continue
    case "$lines" in
      *"$s"*) IFS=$old_ifs; fail "a string from the private list is in $2" ;;
    esac
  done
  IFS=$old_ifs
}
