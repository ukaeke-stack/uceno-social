export interface AgentAuthorizationDatabaseIdentity {
  session_user: string;
  current_user: string;
}

/** Enforce a distinct authenticated login, not merely a different URL. */
export function assertDistinctAgentAuthorizationLogin(
  world: AgentAuthorizationDatabaseIdentity,
  authorization: AgentAuthorizationDatabaseIdentity,
): void {
  const valid = (identity: AgentAuthorizationDatabaseIdentity) =>
    identity && typeof identity.session_user === "string" && identity.session_user.trim() &&
    typeof identity.current_user === "string" && identity.current_user.trim();
  if (!valid(world) || !valid(authorization))
    throw new Error("Could not verify PostgreSQL login identities");
  if (authorization.session_user === world.session_user)
    throw new Error("Agent authorization must authenticate with a distinct PostgreSQL login");
  if (authorization.current_user !== authorization.session_user)
    throw new Error("Agent authorization login must not switch PostgreSQL roles");
}