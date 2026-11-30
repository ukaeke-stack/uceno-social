export function canAccessWorldEvent({
  worldStatus,
  visibility,
  membershipStatus,
  ownerUserId,
  userId,
  blocked = false
}) {
  if (worldStatus !== "published" || blocked ||
      membershipStatus === "banned" || membershipStatus === "suspended") {
    return false;
  }

  return visibility === "public" ||
    membershipStatus === "active" ||
    ownerUserId === userId;
}
