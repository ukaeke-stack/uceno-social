export type WorldEventJoinAccess = {
  eventStatus: string;
  worldStatus: string;
  visibility: string;
  membershipStatus: string;
  worldOwnerId: string;
  userId: string;
  blocked: boolean;
  attending: boolean;
  startsAt: number;
  endsAt: number;
};

export function canJoinWorldEvent(event: WorldEventJoinAccess, now: number): boolean {
  return event.eventStatus === "scheduled" &&
    event.worldStatus === "published" &&
    !event.blocked &&
    event.attending &&
    event.membershipStatus !== "banned" &&
    event.membershipStatus !== "suspended" &&
    (event.visibility === "public" ||
      event.membershipStatus === "active" ||
      event.worldOwnerId === event.userId) &&
    Number.isFinite(event.startsAt) &&
    Number.isFinite(event.endsAt) &&
    event.endsAt > now &&
    event.startsAt <= now + 30 * 60 * 1000;
}
