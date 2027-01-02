/**
 * Helpers for migrating users from the legacy RMH deployment at rmh100.com.
 *
 * The old RMH app stored its project in the same `rmp__param` localStorage key
 * that RMT/RMP use, but with an older save schema. When the new RMT portal is
 * opened for the first time and such a save is found, we mark the migration as
 * handled and automatically open the bundled legacy RMH app. The legacy app
 * then upgrades the save in place to the current RMT-compatible schema and
 * restores the project.
 */
export const LEGACY_RMH_APP_ID = 'old-rmh';
export const LEGACY_RMH_MIGRATION_FLAG = 'rmt__legacy-rmh-migration-v1';
export const RMP_SAVE_KEY = 'rmp__param';
export const RMP_SAVE_BACKUP_KEY = 'rmp__param__backup';
/** Current RMP save schema understood by the RMT deployment (RMP 6.1.x). */
export const RMT_RMP_SAVE_VERSION = 87;

export interface LegacyRMHRecord {
    version: number;
    raw: string;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * Return the legacy save record if `raw` looks like an RMH/RMP project save
 * written by a version older than the RMT-compatible schema.
 */
export const detectLegacyRMHSave = (raw: string | null): LegacyRMHRecord | undefined => {
    if (!raw) return undefined;
    try {
        const parsed: unknown = JSON.parse(raw);
        if (!isRecord(parsed)) return undefined;

        const graph = parsed.graph;
        const hasGraph = isRecord(graph) && ('nodes' in graph || 'edges' in graph || 'graph' in graph);
        if (!hasGraph) return undefined;

        const version =
            typeof parsed.version === 'number' && Number.isFinite(parsed.version) ? parsed.version : 0;
        if (version >= RMT_RMP_SAVE_VERSION) return undefined;

        return { version, raw };
    } catch {
        return undefined;
    }
};

export const detectLegacyRMHData = (): LegacyRMHRecord | undefined =>
    detectLegacyRMHSave(localStorage.getItem(RMP_SAVE_KEY));

export const isLegacyRMHMigrationHandled = () => localStorage.getItem(LEGACY_RMH_MIGRATION_FLAG) !== null;

export const markLegacyRMHMigrationHandled = (legacyVersion: number) => {
    const metadata = {
        legacyVersion,
        targetVersion: RMT_RMP_SAVE_VERSION,
        migratedAt: new Date().toISOString(),
    };
    localStorage.setItem(LEGACY_RMH_MIGRATION_FLAG, JSON.stringify(metadata));
};
