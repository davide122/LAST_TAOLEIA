"use server";

import type { ActionState } from "@/features/admin/action-state";
import { deleteAvailability, saveAvailability } from "@/server/availability/actions";
import { requireAdminAction } from "@/server/auth/guard";

export async function saveActivityAvailabilityAction(activityId: number, _prev: ActionState, form: FormData): Promise<ActionState> {
  return saveAvailability(await requireAdminAction(), activityId, form);
}

export async function removeActivityAvailabilityAction(activityId: number, id: number): Promise<ActionState> {
  return deleteAvailability(await requireAdminAction(), activityId, id);
}
