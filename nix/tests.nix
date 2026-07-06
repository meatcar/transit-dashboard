{
  perSystem =
    {
      self',
      pkgs,
      ...
    }:
    {
      checks.tailnet-integration = pkgs.testers.runNixOSTest (
        import ./tests/tailnet.nix { dockerImage = self'.packages.dockerImage; }
      );
    };
}
