/**
 * Shared authorization policy for world event discovery, hosting and RSVP.
 * Database access checks remain in the API routes; this function evaluates the
 * resulting world, membership and mutual-block record consistently.
 */
export function isWorldEventAccessAllowed(world, userId) {
  if (!world || world.status !== "published" || world.blocked ||
      world.membershipStatus === "banned" || world.membershipStatus === "suspended") {
    return false;
  }
  return world.visibility === "public" ||
    world.membershipStatus === "active" ||
    world.ownerUserId === userId;
}
