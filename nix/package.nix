{
  perSystem = {
    pkgs,
    lib,
    ...
  }: let
    name = "transit-dashboard";
    inherit (pkgs) deno jq;
    inherit (pkgs.stdenv.hostPlatform.node) platform arch;

    denoDeps = pkgs.stdenvNoCC.mkDerivation {
      name = "${name}-deno-deps";
      src = lib.fileset.toSource {
        root = ./..;
        fileset = lib.fileset.unions [
          ../deno.json
          ../deno.lock
          (lib.fileset.fileFilter (f: f.hasExt "ts" || f.hasExt "tsx") ./..)
        ];
      };
      nativeBuildInputs = [deno jq];
      buildPhase = ''
        export DENO_DIR="$TMPDIR/deno_dir"
        bash ${./vendor-deno-deps.sh} ${platform} ${arch}
      '';
      installPhase = ''
        mkdir $out
        cp -r vendor node_modules $out/
      '';
      dontFixup = true;
      outputHashMode = "recursive";
      # NOTE: npm deps differ per platform. Update all after deno.lock or import changes.
      outputHash =
        {
          linux-x64 = "sha256-BHvp0aDSD8i05W2siyoFXC7azuxaDW3EkeQKEy4JHJc=";
          linux-arm64 = "sha256-1Bs6mxI1b4JyzlLcvb2HRaCpCEc1q6u24p9MFAUy4ZU=";
          darwin-arm64 = "sha256-HIJLRZ6+QAfyDFb6aSa9beNYvpvt6qrKrnUMV/RSPl4=";
        }
        ."${platform}-${arch}";
    };
  in {
    packages.${name} = pkgs.stdenvNoCC.mkDerivation {
      inherit name;
      version = "0.1.0";
      src = ./..;
      nativeBuildInputs = [deno jq];

      configurePhase = ''
        cp -r ${denoDeps}/{vendor,node_modules} .
        chmod -R u+w vendor node_modules
        jq '.vendor = true | .nodeModulesDir = "manual"' deno.json > deno.json.tmp
        mv deno.json.tmp deno.json
      '';

      buildPhase = ''
        export DENO_DIR="$TMPDIR/deno_dir"
        mkdir -p cache
        deno task build
      '';

      installPhase = ''
        mkdir -p $out/app $out/bin
        cp -r ./ $out/app/
        printf '#!/bin/sh\nexec ${lib.getExe deno} serve -A --cached-only %s/app/_fresh/server.js "$@"\n' \
          "$out" > $out/bin/${name}
        chmod +x $out/bin/${name}
      '';
    };
  };
}
