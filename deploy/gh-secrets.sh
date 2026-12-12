#!/usr/bin/env bash
# gh-secrets.sh OUT: encrypts the GitHub secrets named in deploy/gh-secrets (from $SECRETS, the JSON of the
# workflow's secrets) as an env file to the server's key in deploy/gh-secrets.pub. Needs $AGE, the age binary.
set -euo pipefail
dir=$(dirname "$0")
env=""
while read -r name; do
  [[ -z $name || $name == \#* ]] && continue
  [[ $name =~ ^[A-Z][A-Z0-9_]*$ ]] || { echo "::error::deploy/gh-secrets: '$name' isn't a valid name"; exit 1; }
  value=$(jq -r --arg n "$name" '.[$n] // empty' <<< "$SECRETS")
  if [[ -z $value ]]; then
    echo "::warning::$name is listed in deploy/gh-secrets but not set in GitHub"
    continue
  fi
  [[ $value != *$'\n'* ]] || { echo "::error::$name has a line break, which an env file can't hold"; exit 1; }
  env+="$name=$value"$'\n'
done < "$dir/gh-secrets"
printf '%s' "$env" | "$AGE" -r "$(tr -d ' \n' < "$dir/gh-secrets.pub")" -o "$1"
