import Link from "next/link";
import { PageHeader } from "@/features/admin/ui";
import { listActivityChoices } from "@/server/admin/activities";
import { requireAdminPage } from "@/server/auth/guard";
import { EventForm } from "../EventForm";

export default async function NewEventPage() {
  await requireAdminPage();
  const activities = await listActivityChoices();
  return <>
    <Link href="/admin/events" className="text-sm underline">← Agenda eventi</Link>
    <PageHeader title="Nuovo evento" />
    <EventForm activities={activities} />
  </>;
}
