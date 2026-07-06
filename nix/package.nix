{inputs, ...}: {
  perSystem = {
    pkgs,
    system,
    ...
  }: let
    name = "transit-dashboard";
    bun2nix = inputs.bun2nix.packages.${system}.default;
  in {
    packages.${name} = pkgs.stdenv.mkDerivation {
      # Explicit `name` (rather than relying on pname+version) so downstream
      # consumers (docker.nix, devShell) can keep using `${app}/bin/${name}`.
      inherit name;
      pname = name;
      version = "0.1.0";

      src = ./..;

      nativeBuildInputs = [bun2nix.hook];

      bunDeps = bun2nix.fetchBunDeps {
        bunNix = ../bun.nix;
      };

      # vite build -> dist/client (with manifest.json), read by server.tsx at runtime.
      buildPhase = ''
        runHook preBuild
        bun run build
        runHook postBuild
      '';

      installPhase = ''
        runHook preInstall

        mkdir -p $out/app $out/bin

        # tsconfig.json is required at runtime too: Bun reads jsxImportSource
        # (preact) from it when transpiling .tsx, else it defaults to React.
        cp -r server.tsx app.tsx render.tsx manifest.ts client.tsx tsconfig.json \
          pages islands components util lib transit-api-client static \
          node_modules \
          $out/app/

        mkdir -p $out/app/dist
        cp -r dist/client $out/app/dist/

        # Wrapper: run the server with bun, with cwd set to the app dir so
        # relative paths (static/, dist/client, cache/) resolve correctly.
        cat > $out/bin/${name} <<EOF
        #!/bin/sh
        cd $out/app
        export NODE_ENV=production
        exec ${pkgs.bun}/bin/bun run server.tsx "\$@"
        EOF
        chmod +x $out/bin/${name}

        runHook postInstall
      '';
    };
  };
}
