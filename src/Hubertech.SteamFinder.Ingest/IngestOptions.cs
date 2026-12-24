namespace Hubertech.SteamFinder.Ingest;

public sealed record IngestOptions(int SteamSpyPages, bool All, int? Limit, IReadOnlyList<int> AppIds, bool Restart, string? DatabasePath)
{
    public const string Usage = """
        Usage: Hubertech.SteamFinder.Ingest [options]
          --steamspy-pages <N>  Sweep the top N SteamSpy pages of 1,000 games each (default 1).
          --all                 Sweep every SteamSpy page, skipping failing pages and retrying them later.
          --limit <N>           Examine at most N app IDs, then stop. The next run continues from there.
          --appids <a,b,c>      Sync only these app IDs. Leaves the sweep position alone.
          --restart             Start the sweep again from the first page.
          --db <path>           Use another database file.
          --help                Show this help.
        """;

    /// <exception cref="ArgumentException">An option is unknown, incomplete or contradictory.</exception>
    public static IngestOptions Parse(string[] args)
    {
        int? pages = null;
        bool all = false;
        int? limit = null;
        int[] appIds = [];
        bool restart = false;
        string? path = null;

        for (int i = 0; i < args.Length; i++)
        {
            string name = args[i];
            string Value() => ++i < args.Length ? args[i] : throw new ArgumentException($"{name} needs a value.");
            switch (name)
            {
                case "--steamspy-pages": pages = Positive(name, Value()); break;
                case "--all": all = true; break;
                case "--limit": limit = Positive(name, Value()); break;
                case "--appids": appIds = [.. Value().Split(',').Select(v => Positive(name, v)).Distinct()]; break;
                case "--restart": restart = true; break;
                case "--db": path = Value(); break;
                default: throw new ArgumentException($"Unknown option: {name}");
            }
        }

        if (all && pages is not null)
            throw new ArgumentException("--all cannot be combined with --steamspy-pages.");
        if (appIds.Length > 0 && (all || pages is not null || limit is not null || restart))
            throw new ArgumentException("--appids cannot be combined with --all, --steamspy-pages, --limit or --restart.");
        return new IngestOptions(all ? int.MaxValue : pages ?? 1, all, limit, appIds, restart, path);
    }

    private static int Positive(string name, string value) =>
        int.TryParse(value, out int n) && n > 0
            ? n
            : throw new ArgumentException($"{name}: '{value}' is not a positive whole number.");
}
