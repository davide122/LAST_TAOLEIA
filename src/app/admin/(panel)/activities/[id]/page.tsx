import Link from "next/link";
import { notFound } from "next/navigation";
import { getActivity, getTranslations, listCategories } from "@/server/admin/activities";
import { ActionButton } from "@/features/admin/forms";
import { Notice, PageHeader } from "@/features/admin/ui";
import { ActivityForm } from "../ActivityForm";
import { TranslationsPanel } from "../TranslationsPanel";
import { deleteActivityAction, saveActivityAction } from "../actions";

export default async function EditActivityPage({ params, searchParams }: PageProps<"/admin/activities/[id]">) {
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const [activity, translations, categories, sp] = await Promise.all([
    getActivity(id),
    getTranslations(id),
    listCategories(),
    searchParams,
  ]);
  if (!activity) notFound();

  return (
    <>
      <Link href="/admin/activities" className="text-sm text-lagoon-700 hover:underline">← Attività</Link>
      <PageHeader
        title={activity.name}
        subtitle={activity.category ?? "Senza categoria"}
        actions={
          <ActionButton
            action={deleteActivityAction.bind(null, id)}
            confirm={`Eliminare definitivamente "${activity.name}" con immagini e traduzioni?`}
            variant="danger"
            size="md"
            pendingLabel="Eliminazione…"
          >
            Elimina
          </ActionButton>
        }
      />
      {sp.created && (
        <div className="mb-4">
          <Notice tone="success">Attività creata. Ora puoi generare le traduzioni qui sotto.</Notice>
        </div>
      )}
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <ActivityForm key={JSON.stringify(activity)} initial={activity} categories={categories} action={saveActivityAction.bind(null, id)} />
        <div className="xl:sticky xl:top-8 xl:self-start">
          <TranslationsPanel activityId={id} translations={translations} />
        </div>
      </div>
    </>
  );
}
