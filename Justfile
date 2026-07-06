default:
    @just --list

install:
    bun install

test:
    bun test

typecheck:
    bunx tsc --noEmit

lint:
    biome check .

check: typecheck lint test

build:
    bun run build

pkg:
    nix build .#transit-dashboard

image:
    nix build .#dockerImage

smoke:
    bash scripts/container-smoke.sh

healthcheck url:
    bash scripts/healthcheck.sh {{ url }}
