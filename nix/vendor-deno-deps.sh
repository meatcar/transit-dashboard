#!/usr/bin/env bash
# Vendor all Deno deps into ./vendor and ./node_modules for an offline build.
# Usage: vendor-deno-deps.sh <npm os> <npm arch>
set -euo pipefail

deno_install() { deno install --frozen --vendor --os "$1" --arch "$2" --entrypoint "${@:3}"; }

mapfile -t sources < <(find . -path ./transit-api-client/schema -prune -o -name '*.ts*' -print)
deno_install "$1" "$2" "${sources[@]}"

# NOTE: the Fresh Vite plugin injects @fresh imports at build time. Vendor all their exports.
mapfile -t fresh_exports < <(
  jq -r '.specifiers | to_entries[] | select(.key | startswith("jsr:@fresh/")) | "\(.key) \(.value)"' deno.lock |
    while read -r specifier version; do
      pkg=${specifier#jsr:}
      jq -r --arg specifier "$specifier" '.exports | keys[] | $specifier + ltrimstr(".")' \
        "vendor/jsr.io/${pkg%@*}/${version}_meta.json"
    done
)
deno_install "$1" "$2" "${fresh_exports[@]}"

# NOTE: drop or trim files that change without a lockfile change.
rm node_modules/.deno/.deno.lock node_modules/.deno/.setup-cache.bin
for meta in vendor/jsr.io/*/*/meta.json; do
  locked=$(find "$(dirname "$meta")" -maxdepth 1 -name '*_meta.json' -printf '%f\n' | sed 's/_meta\.json$//' | jq -R | jq -s)
  jq -S --argjson locked "$locked" \
    '{scope, name, versions: (.versions | with_entries(select(.key | IN($locked[]))))}' \
    "$meta" >"$meta.tmp"
  mv "$meta.tmp" "$meta"
done
