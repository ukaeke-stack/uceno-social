export type WorldEventAccessRecord = {
  status?: string;
  worldStatus?: string;
  visibility?: string;
  ownerUserId?: string | null;
  membershipStatus?: string;
  blocked?: boolean;
};

export declare function isWorldEventAccessAllowed(
  world: WorldEventAccessRecord | null | undefined,
  userId: string
): boolean;
