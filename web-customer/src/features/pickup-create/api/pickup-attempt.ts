import type { PickupDraft } from "../types/pickup.types.ts";

export interface PendingPickupAttempt {
  key: string;
  draft: PickupDraft;
}

export function getOrCreatePickupAttempt(
  current: PendingPickupAttempt | null,
  draft: PickupDraft,
  keyFactory: () => string = () => crypto.randomUUID(),
): PendingPickupAttempt {
  return current ?? { key: keyFactory(), draft: { ...draft } };
}
