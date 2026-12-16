# UCENO agent authorization database role

Agent authorization must use a separate PostgreSQL login from the world gateway. This is required because the authorization pool needs strict statement and idle-transaction deadlines without changing world simulation, persistence, or relay sessions.

## Neon-safe timeout configuration

Do not rely on client startup parameters for `statement_timeout` or `idle_in_transaction_session_timeout`. Neon pooled connections may reject unsupported startup parameters, and proxy forwarding behavior must not be assumed. Configure the dedicated login's role defaults instead:

```sql
CREATE ROLE uceno_agent_authorization LOGIN;
ALTER ROLE uceno_agent_authorization SET statement_timeout = '5s';
ALTER ROLE uceno_agent_authorization SET idle_in_transaction_session_timeout = '5s';
```

Set the role password out of band in the Neon console/secret manager. Never commit a password or database URL.

Run the grants below as the database owner after migrations 040–046 have been applied. Replace `uceno_agent_authorization` only if a different dedicated role name is used.

```sql
GRANT CONNECT ON DATABASE neondb TO uceno_agent_authorization;
GRANT USAGE ON SCHEMA public TO uceno_agent_authorization;

GRANT SELECT, INSERT ON TABLE virtual_world_agent_permission_grants
  TO uceno_agent_authorization;
GRANT UPDATE (revoked_at) ON TABLE virtual_world_agent_permission_grants
  TO uceno_agent_authorization;

GRANT SELECT, INSERT ON TABLE virtual_world_agent_consents
  TO uceno_agent_authorization;
GRANT UPDATE (revoked_at) ON TABLE virtual_world_agent_consents
  TO uceno_agent_authorization;

GRANT INSERT ON TABLE virtual_world_agent_authorization_audit
  TO uceno_agent_authorization;
GRANT USAGE ON SEQUENCE virtual_world_agent_authorization_audit_id_seq
  TO uceno_agent_authorization;

GRANT INSERT ON TABLE virtual_world_agent_session_assertion_replays
  TO uceno_agent_authorization;

GRANT SELECT, INSERT, DELETE ON TABLE virtual_world_agent_authorization_rate_limits
  TO uceno_agent_authorization;
GRANT UPDATE (window_started_at, request_count, updated_at)
  ON TABLE virtual_world_agent_authorization_rate_limits
  TO uceno_agent_authorization;

GRANT SELECT, INSERT, DELETE ON TABLE virtual_world_agent_authorization_concurrency_leases
  TO uceno_agent_authorization;
GRANT UPDATE (expires_at)
  ON TABLE virtual_world_agent_authorization_concurrency_leases
  TO uceno_agent_authorization;
```

These grants intentionally do not grant table ownership, schema creation, audit update/delete, or broad table mutation. Review the exact deployed migration state and test every store operation under this role before activation.

## Runtime configuration and fail-closed behavior

- Keep `DATABASE_URL` on the existing world-gateway login.
- Set `AGENT_AUTHORIZATION_DATABASE_URL` to a separate connection URL authenticated as `uceno_agent_authorization`.
- Set `UCENO_AGENT_AUTHORIZATION_ENABLED=true` only after migrations and grants are verified.
- When enabled, the gateway refuses to start if the dedicated URL is missing or identical to `DATABASE_URL`.
- Before acquiring instance ownership or listening for traffic, the gateway checks `pg_settings` and requires both timeout settings to equal 5000 ms. A missing or incorrect role default is a startup failure.
- Keep `UCENO_AGENT_AUTHORIZATION_ENABLED` false until the exact Neon endpoint, role, grants, timeout cancellation, and recovery have passed live verification.

The gateway does not log either connection URL. The PostgreSQL integration test requires both `TEST_DATABASE_URL` (world-gateway login) and `TEST_AGENT_AUTHORIZATION_DATABASE_URL` (a distinct, pre-provisioned authorization login with the two 5-second role defaults). It verifies both server settings, statement cancellation and recovery, and that a world-pool statement longer than the authorization deadline remains unaffected. The test deliberately does not alter a shared CI or production role. If either test URL is absent, the integration test is skipped; a passing CI run therefore does not replace live Neon verification.
