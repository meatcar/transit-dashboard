{
  perSystem = {
    self',
    inputs',
    pkgs,
    ...
  }: let
    inherit (inputs'.nix2container.packages) nix2container;
    inherit (pkgs) lib;
    app = self'.packages.default;
    inherit (app) name;

    yaml = pkgs.formats.yaml {};

    resolver = "ts";
    traefikStaticConfig = yaml.generate "traefik_static_conf.yaml" {
      certificatesResolvers.${resolver}.tailscale = {};
      entryPoints.web.address = ":80";
      entryPoints.web.http.redirections.entryPoint.to = "websecure";
      entryPoints.web.http.redirections.entryPoint.scheme = "https";
      entryPoints.web.http.redirections.entrypoint.permanent = true;
      entryPoints.websecure.address = ":443";
      providers.file.filename = traefikDynamicConfig;
    };

    traefikDynamicConfig = let
      service = name;
      router = {
        inherit service;
        rule = "Host(`{{ env \"TS_DOMAIN_NAME\" }}`)";
      };
    in
      yaml.generate "traefik_dynamic_conf.yaml" {
        http.routers."http" = router;
        http.routers."https" = router // {tls.certResolver = resolver;};
        http.services.${service}.loadBalancer.servers = [{url = "http://127.0.0.1:8000";}];
      };

    initDirs = pkgs.writeShellScriptBin "initDirs" ''
      mkdir -p "$TS_STATE_DIR"
      mkdir -p $(dirname "$TS_SOCKET")
      mkdir -p /data/cache
    '';

    dockerEntrypoint = pkgs.writeShellScriptBin "entrypoint" ''
      ensure() { "$@" || { echo "failed: $1" >&2; exit 1; }; }

      ensure initDirs
      authkey="$(cat "$TS_AUTHKEY__FILE" 2>/dev/null || echo "$TS_AUTHKEY")"

      if [ -z "$authkey" ] || [ "$authkey" = "CHANGEME" ]; then
        echo "entrypoint: no TS_AUTHKEY set -> app-only mode on :8000 (tailscale/traefik disabled)" >&2
        exec ${app}/bin/${name}
      fi

      tailscaled --statedir "$TS_STATE_DIR" &
      # TS_LOGIN_SERVER points tailscale at a self-hosted control plane
      # (e.g. headscale for integration tests); empty = real tailscale.
      up_args="--authkey=$authkey"
      if [ -n "$TS_LOGIN_SERVER" ]; then
        up_args="$up_args --login-server=$TS_LOGIN_SERVER"
      fi
      ensure tailscale up $up_args
      export TS_DOMAIN_NAME=$(tailscale status --json | jq -r '.Self.DNSName[:-1]')
      ${app}/bin/${name} &
      PID=$!
      ensure traefik --configFile=${traefikStaticConfig} &
      wait $PID
    '';

    deps = [pkgs.traefik] ++ (with pkgs; [tailscale jq busybox]);

    runtimeDeps = with pkgs.dockerTools; [
      caCertificates
      binSh
    ];

    appDeps = [initDirs dockerEntrypoint];

    contents = deps ++ runtimeDeps ++ appDeps ++ [app];

    layeredOpts = {
      inherit contents;
      name = "meatcar/${name}";
      tag = "latest";
      config = {
        Env = [
          "PATH=${lib.strings.makeSearchPath "bin" (["/"] ++ deps)}"
          "TS_AUTHKEY=CHANGEME"
          "TS_STATE_DIR=/var/lib/tailscale"
          "SSL_CERT_FILE=${pkgs.cacert}/etc/ssl/certs/ca-bundle.crt"
          "CACHE_DIRECTORY=/data/cache"
        ];
        WorkingDir = "${app}/app";
        Entrypoint = ["sh" "-c"];
        Cmd = ["/bin/entrypoint"];
      };
    };
  in {
    packages = {
      inherit traefikStaticConfig;
      dockerLayeredImage = pkgs.dockerTools.buildLayeredImage (
        layeredOpts // {maxLayers = 125;}
      );

      streamLayeredImage = pkgs.dockerTools.streamLayeredImage (
        layeredOpts // {maxLayers = 125;}
      );

      nix2containerImage = nix2container.buildImage {
        inherit (layeredOpts) name tag config;
        copyToRoot = appDeps;
        layers = [
          (nix2container.buildLayer {inherit deps;})
          (nix2container.buildLayer {copyToRoot = runtimeDeps;})
          (nix2container.buildLayer {copyToRoot = [app];})
        ];
      };
      dockerImage = pkgs.dockerTools.buildImage {
        inherit (layeredOpts) name tag config;
        copyToRoot = pkgs.buildEnv {
          name = "image-root";
          paths = layeredOpts.contents;
        };
      };
    };
  };
}
