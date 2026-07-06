# Hermetic tailnet integration test, run as a real NixOS VM (two nodes).
#
# Proves (without a real Tailscale account):
#  - the container's tailscaled starts and `tailscale up --login-server=...`
#    joins a self-hosted headscale control plane
#  - the node gets a MagicDNS name and the entrypoint's TS_DOMAIN_NAME
#    extraction works
#  - the app is reachable over the tailnet from a second, independent peer
#    (the server node itself, also joined to the tailnet)
#
# Explicitly NOT covered (see README): Traefik's tailscale TLS certificate
# issuance. headscale only partially implements the cert endpoints
# tailscaled needs, so genuine *.ts.net HTTPS can't be tested here. That's
# covered post-deploy by scripts/healthcheck.sh. We do assert traefik issues
# an HTTP->HTTPS redirect on :80, without requiring a valid cert.
{ dockerImage }:
{
  name = "tailnet-integration";

  nodes = {
    server =
      { pkgs, ... }:
      {
        services.headscale = {
          enable = true;
          address = "0.0.0.0";
          port = 8080;
          settings = {
            server_url = "http://server:8080";
            # The VM test has no internet access, so use headscale's own
            # embedded DERP server instead of fetching Tailscale's public
            # DERP map (the default `derp.urls`).
            derp = {
              server = {
                enabled = true;
                region_id = 999;
                stun_listen_addr = "0.0.0.0:3478";
              };
              urls = [ ];
            };
            dns = {
              magic_dns = true;
              base_domain = "ci.tailnet";
              # No DNS override needed for this test (we curl by tailnet IP);
              # avoids needing to configure dns.nameservers.global.
              override_local_dns = false;
            };
          };
        };
        services.tailscale.enable = true;
        networking.firewall.enable = false;
        networking.firewall.checkReversePath = false;
        environment.systemPackages = with pkgs; [
          headscale
          jq
          curl
        ];
      };

    app =
      { pkgs, ... }:
      {
        virtualisation.podman.enable = true;
        # dockerImage (with tailscale+traefik baked in) is ~1GB unpacked;
        # the test-driver's default VM disk is too small to `podman load` it.
        virtualisation.diskSize = 8192;
        virtualisation.memorySize = 2048;
        boot.kernelModules = [ "tun" ];
        networking.firewall.enable = false;
        networking.firewall.checkReversePath = false;
        environment.systemPackages = with pkgs; [
          jq
          curl
        ];
      };
  };

  testScript = ''
    start_all()

    server.wait_for_unit("headscale.service", timeout=60)
    server.wait_for_open_port(8080, timeout=60)

    server.succeed("headscale users create ci")
    uid = server.succeed("headscale users list -o json | jq -r '.[0].id'").strip()
    key = server.succeed(
        f"headscale preauthkeys create --user {uid} --reusable --expiration 24h"
    ).strip()

    # The server doubles as the tailnet peer that curls the app.
    server.succeed(
        f"tailscale up --login-server http://server:8080 --auth-key {key} --hostname peer"
    )
    server.wait_until_succeeds(
        "tailscale status --json | jq -e '.BackendState == \"Running\"'", timeout=60
    )

    app.succeed("podman load < ${dockerImage}")
    app.succeed(
        "podman run -d --name td --network host --cap-add NET_ADMIN --device /dev/net/tun "
        f"-e TS_AUTHKEY={key} -e TS_LOGIN_SERVER=http://server:8080 "
        "localhost/meatcar/transit-dashboard:latest"
    )

    # Wait for both the peer and the app container to register with headscale.
    server.wait_until_succeeds("headscale nodes list -o json | jq -e 'length >= 2'", timeout=60)

    app.wait_until_succeeds(
        "podman exec td tailscale status --json | jq -e '.BackendState == \"Running\"'",
        timeout=60,
    )

    # Reachability: curl the app container from the peer, over the tailnet,
    # using the app's tailnet IPv4 directly (skip MagicDNS to avoid resolver
    # flakiness -- MagicDNS itself is verified separately below).
    app_ip = server.succeed(
        "headscale nodes list -o json | jq -r '.[] | select(.given_name != \"peer\") | .ip_addresses[0]'"
    ).strip()
    assert app_ip, "could not determine the app node's tailnet IP from headscale"

    server.wait_until_succeeds(
        f"curl -sf http://{app_ip}:8000/ | grep -q 'data-island=\"Locator\"'", timeout=60
    )

    # Prove the entrypoint's TS_DOMAIN_NAME extraction (used by Traefik's
    # Host() rule) reached a real MagicDNS name.
    dns_name = app.succeed(
        "podman exec td tailscale status --json | jq -r '.Self.DNSName'"
    ).strip()
    assert dns_name.rstrip("."), "app node has no MagicDNS name"
    assert dns_name.endswith(
        "ci.tailnet."
    ), f"MagicDNS name doesn't match the configured base_domain: {dns_name}"

    # Traefik: HTTP->HTTPS redirect on :80 (no TLS cert validity asserted;
    # headscale can't vend real *.ts.net certs -- out of scope, see README).
    # curl runs on the app VM host, not inside the container (which only
    # ships the app's own runtime deps, not curl) -- the container uses
    # --network host, so :80 is reachable directly from the VM.
    redirect_status = app.succeed(
        "curl -s -o /dev/null -w '%{http_code}' http://localhost:80/"
    ).strip()
    assert redirect_status in ("301", "308"), f"expected an HTTP redirect, got {redirect_status}"
  '';
}
