using Hubertech.SteamFinder.Core;

namespace Hubertech.SteamFinder.Ingest;

/// <summary>Lets one process at a time request exact review counts, so that Steam's rate limit holds overall.</summary>
public static class SyncLock
{
    /// <summary>Returns null if another process holds the lock. Windows releases it even after a crash.</summary>
    public static IDisposable? TryAcquire(SteamFinderDatabase database)
    {
        try
        {
            return new FileStream(database.Path + ".lock", FileMode.OpenOrCreate, FileAccess.ReadWrite, FileShare.None);
        }
        catch (IOException)
        {
            return null;
        }
    }
}
