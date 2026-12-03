# 🚇 Transit Dashboard

![](./static/transit-api-badge.svg)

**Disclaimer:** This is an unofficial hobby project developed by me using the
Transit API. It is in no way affiliated with the Transit App/team.

## Features

- [x] Pick some nearby stations
- [x] Display next three departures at a station in a tabular format
- [x] Cache and debounce API queries to stay within API quota
- [x] Bookmark the final URL for easy access

## Development

1. [Install Nix](https://github.com/DeterminateSystems/nix-installer)
2. Obtain access to the [Transit App API](https://transitapp.com/apis).
3. Obtain a
   [Google Maps API key](https://developers.google.com/maps/documentation/javascript/place-autocomplete)
4. Copy `.env.example` to `.env` and edit it. Fill in your API keys.
5. Start the project:

   ```
   nix develop
   bun install
   bun dev
   ```

   This will watch the project directory and restart as necessary. Other
   available tasks: `bun test` (run tests), `bun run build` (build the client
   bundle), `bun start` (run the server).

## Testing

Testing is layered, from fast/hermetic to full end-to-end:

| Layer                                 | Checks                                                                | Command                                                                     |
| ------------------------------------- | --------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| 1. Static                             | Type errors, lint/format issues                                       | `bunx tsc --noEmit`, `biome check .`                                        |
| 2. Unit                               | Cache and board logic                                                 | `bun test`                                                                  |
| 3. HTTP integration                   | Server routes, hermetic via Hono `app.request()` (`NO_CACHE=1`)       | `bun test` (`server_test.ts`)                                               |
| 4. Package build+run                  | Nix-built binary starts and serves                                    | `just pkg`                                                                  |
| 5. Image build                        | Docker image builds via Nix                                           | `just image`                                                                |
| 6. Container boot smoke               | Image boots in Docker and responds                                    | `just smoke` (`scripts/container-smoke.sh`)                                 |
| 7. Tailnet integration                | Container joins a real tailnet control plane and is reachable over it | `just tailnet-test` (`nix build .#checks.x86_64-linux.tailnet-integration`) |
| 8. Full stack (tailscale+traefik+TLS) | End-to-end through the deployed tunnel, real certs                    | not run in CI; verified post-deploy                                         |

`just check` runs layers 1-3 (typecheck, lint, test). `just test` runs `bun test`
(layers 2-3) directly. CI runs layers 1-7 on every push and pull request. Layer
8 isn't reproducible in CI (it needs a real Tailscale identity and Let's
Encrypt), so it's verified after deploy with `scripts/healthcheck.sh <tailnet-url>`.

### Layer 7: tailnet integration test

`nix/tests/tailnet.nix` is a [NixOS VM test](https://nix.dev/tutorials/nixos/integration-testing-using-virtual-machines.html)
(exposed as the flake check `checks.<system>.tailnet-integration`), run with
`just tailnet-test` or `nix build .#checks.x86_64-linux.tailnet-integration -L`.
It boots two real NixOS VM nodes — a `server` running a throwaway
[headscale](https://headscale.net/) (self-hosted Tailscale control plane)
that also joins its own tailnet as a peer, and an `app` node running the
built app container under `podman` — with no real Tailscale account needed.
It proves:

- `tailscaled` starts in the container and `tailscale up --login-server=...`
  joins the headscale control plane
- the node receives a MagicDNS name and the entrypoint's `TS_DOMAIN_NAME`
  extraction (used to configure Traefik's routing rule) picks it up correctly
- the app is reachable on port 8000 from the independent peer node, over the
  tailnet, by its tailnet IP

It also asserts Traefik is up and issues an HTTP→HTTPS redirect on `:80`. It
does **not** attempt to validate a real TLS certificate: headscale only
partially implements the endpoints `tailscaled` needs for genuine `*.ts.net`
certificate issuance, so that piece (layer 8) stays a post-deploy concern
covered by `scripts/healthcheck.sh`.

## Deployment

A Docker image can be built that bundles the application with a
[Tailscale client](https://tailscale.com$). A
[Traefik proxy](https://traefik.io/) is configured to proxy all
Tailscale-authenticated traffic through a tunnel to the application.

```mermaid
sequenceDiagram
    participant User
    participant Tailscale
    box Docker Container
        participant Tailscale Client
        participant Traefik Proxy
        participant Transit Dashboard
    end
    Traefik Proxy->>Tailscale Client: Listen on HTTPS
    User--xTailscale Client: Request Failed, DNS Error
    User->>Tailscale: Log In
    Tailscale-->>User: Authenticated
    User->>+Transit Dashboard: Request
    Transit Dashboard-->>-User: Response
```

You can build and deploy the image yourself with:

```sh
nix build .#nix2containerImage.copyToDockerDaemon && ./result/bin/copy-to-docker-daemon
docker run \
    --rm \
    --env-file .env \
    -v /dev/net/tun:/dev/net/tun \
    -v ./tailscale:/var/lib/tailscale \
    -v ./cache:/data/cache \
    --cap-add NET_ADMIN \
    --cap-add SYS_MODULE \
    --hostname transit-dashboard \
    --name transit-dashboard \
    transit-dashboard:latest
```

After deploying, confirm the tunnel is up end-to-end with:

```sh
scripts/healthcheck.sh https://<tailnet-host>/
```
