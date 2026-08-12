/**
 * RFC / work-in-progress interface for game-ci/orchestrator#42.
 *
 * Not yet wired up anywhere — `LocalCacheService`/`ChildWorkspaceService` still own
 * their own local-disk logic directly, and the rclone/S3 distributed backend still
 * lives entirely in `container-hook-service.ts`'s generated shell hooks. This file
 * exists to give the RFC discussion a concrete shape to react to, not as a decided
 * design. See game-ci/roadmap#11 (workstream 1) and game-ci/orchestrator#42 for the
 * full audit and open questions this is meant to resolve.
 */

/**
 * Where a cache lives. `path` is interpreted according to `protocol`:
 * - `local`: a filesystem path.
 * - `rclone`: an rclone remote path (e.g. `s3:my-bucket/game-ci-cache`), matching
 *   the existing `rcloneRemote` build parameter already used by the built-in
 *   rclone container hooks (`container-hook-service.ts`).
 * - `s3`: reserved for a possible direct (non-rclone) S3 implementation, not
 *   currently planned — rclone already covers S3 and many other backends.
 */
export interface CacheLocation {
  protocol: 'local' | 'rclone' | 's3';
  path: string;
}

/**
 * Per-subtree replication strategy — generalizes the classifier concept from the
 * now-removed canonical-overlay cache (hardlink/junction/copy/skip), which was a
 * reasonable per-subtree model even though canonical-overlay itself was removed
 * for other reasons (see #40). Not all backends will support all strategies —
 * `hardlink`/`junction` are inherently local-filesystem-only.
 */
export type CacheReplicationStrategy = 'move' | 'copy' | 'hardlink' | 'junction' | 'skip';

/**
 * A single backend implementation (local disk, rclone remote, etc). All methods
 * are async even though today's local-disk implementation would be synchronous
 * under the hood (`fs.*Sync`) — a remote backend fundamentally needs async I/O,
 * and a single interface should not need two shapes depending on backend.
 */
export interface CacheBackend {
  /** Human-readable name for logging (e.g. 'local', 'rclone'). */
  readonly name: string;

  /** Whether this backend can actually be used against the given location right now
   * (e.g. local backend checks the path exists/is writable; rclone backend checks
   * the `rclone` binary is available). Mirrors `CanonicalCacheService.isCapable`'s
   * role from the removed canonical-overlay code, generalized across backends. */
  isCapable(location: CacheLocation): Promise<boolean>;

  /** Publish `source` (a local directory) to the backend under `key`/`folder`. */
  publish(source: string, location: CacheLocation, key: string, folder: string): Promise<void>;

  /** Materialize `key`/`folder` from the backend into local directory `destination`.
   * Returns false on a cache miss (nothing published under that key). */
  materialize(
    location: CacheLocation,
    key: string,
    folder: string,
    destination: string,
  ): Promise<boolean>;
}

/**
 * Open questions this skeleton deliberately does NOT answer yet (see
 * game-ci/orchestrator#42) — listed here so implementers don't have to
 * rediscover them:
 *
 * 1. Does `CacheReplicationStrategy` actually apply to non-local backends, or is
 *    it purely a local-backend concept that `materialize`/`publish` ignore for
 *    remote backends (which always effectively "copy" over the network)?
 * 2. Should `rclone`/`s3` become first-class `localCacheMode`-equivalent values
 *    on `LocalCacheService`, or does `CacheBackend` replace that enum entirely?
 * 3. How does this relate to `remote-client/caching.ts`'s existing
 *    `PushToCache`/`PullFromCache` tar-based implementation — does that become
 *    one `CacheBackend` implementation, get superseded, or stay separate?
 */
