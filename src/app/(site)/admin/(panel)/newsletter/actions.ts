"use server";

import { refresh } from "next/cache";
import { EntityId } from "@/server/admin/validation";
import { requireAdminAction } from "@/server/auth/guard";
import { deleteSubscriber } from "@/server/admin/people";

export async function deleteSubscriberAction(id: number): Promise<void> {
  await requireAdminAction("admin");
  await deleteSubscriber(EntityId.parse(id));
  refresh();
}
