import postgres from "postgres";

/**
 * Dedicated PostgreSQL pool for agent authorization persistence.
 * PostgreSQL enforces statement and idle-transaction deadlines server-side.
 */
export function createAgentAuthorizationSqlPool(databaseUrl: string) {
  return postgres(databaseUrl, {
    max: 4,
    idle_timeout: 20,
    connect_timeout: 5,
    connection: {
      statement_timeout: 5000,
      idle_in_transaction_session_timeout: 5000,
    },
  });
}
