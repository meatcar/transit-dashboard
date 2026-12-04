{
  description = "Accessible transit dashboard using transitapp's API";

  inputs = {
    flake-parts.url = "github:hercules-ci/flake-parts";
    nix-templates.url = "github:meatcar/nix-templates/release-26.11";
    nixpkgs.follows = "nix-templates/nixpkgs";
    bun2nix.url = "github:nix-community/bun2nix";
    bun2nix.inputs.nixpkgs.follows = "nixpkgs";
    nix2container.url = "github:nlewo/nix2container";
  };

  outputs =
    inputs@{ self, ... }:
    inputs.flake-parts.lib.mkFlake { inherit inputs; } {
      systems = [
        "x86_64-linux"
        "aarch64-linux"
        "aarch64-darwin"
      ];
      imports = [
        # flake modules
        ./nix/package.nix
        ./nix/docker.nix
        ./nix/tests.nix
      ];
      perSystem =
        {
          self',
          pkgs,
          ...
        }:
        {
          devShells.default = pkgs.mkShell {
            inherit (self'.packages.default) name;
            buildInputs = with pkgs; [
              bun
              biome
              just
              podman
            ];
          };
          packages.default = self'.packages.transit-dashboard;
        };
    };
}
