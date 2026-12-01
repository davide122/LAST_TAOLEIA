"use server";

import { refresh } from "next/cache";
import { requireAdminAction } from "@/server/auth/guard";
import { deleteSubscriber } from "@/server/admin/people";

export async function deleteSubscriberAction(id: number): Promise<void> {
  await requireAdminAction();
  await deleteSubscriber(id);
  refresh();
}
