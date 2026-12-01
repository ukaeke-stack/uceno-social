/**
 * Shared authorization policy for world event discovery, hosting and RSVP.
 * Database access checks remain in the API routes; this function evaluates the
 * resulting world, membership and mutual-block record consistently.
 */
export function isWorldEventAccessAllowed(world, userId) {
  // The discovery query aliases the field as "status"; the RSVP query aliases
  // the same database column as "worldStatus". Accept both row shapes.
  const worldStatus = world?.status ?? world?.worldStatus;
  if (!world || worldStatus !== "published" || world.blocked ||
      world.membershipStatus === "banned" || world.membershipStatus === "suspended") {
    return false;
  }
  return world.visibility === "public" ||
    world.membershipStatus === "active" ||
    world.ownerUserId === userId;
}
