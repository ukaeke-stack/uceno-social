import type { getDb } from "./db";
type Database = ReturnType<typeof getDb>;
export declare function canAccessWorld(sql: Database, worldId: string, userId: string): Promise<boolean>;
