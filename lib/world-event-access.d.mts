type Database = (strings: TemplateStringsArray, ...values: any[]) => Promise<any[]>;
export declare function canAccessWorld(sql: Database, worldId: string, userId: string): Promise<boolean>;
