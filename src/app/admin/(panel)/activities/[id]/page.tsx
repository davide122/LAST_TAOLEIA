import Link from "next/link";
import { notFound } from "next/navigation";
import { getActivity, getTranslations, listCategories } from "@/server/admin/activities";
import { PaymentReferenceId } from "@/server/admin/sponsorship";
import { requireAdminPage } from "@/server/auth/guard";
import { ActionButton } from "@/features/admin/forms";
import { Notice, PageHeader } from "@/features/admin/ui";
import { ActivityForm } from "../ActivityForm";
import { SponsorshipPanel } from "../SponsorshipPanel";
import { TranslationsPanel } from "../TranslationsPanel";
import { deleteActivityAction, saveActivityAction } from "../actions";

export default async function EditActivityPage({ params, searchParams }: PageProps<"/admin/activities/[id]">) {
  await requireAdminPage();
  const id = Number((await params).id);
  if (!PaymentReferenceId.safeParse(id).success) notFound();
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
            confirm={`Eliminare definitivamente "${activity.name}" con immagini, traduzioni e pagamenti?`}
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
          <Notice tone="success">Attività creata. Ora puoi registrare un pagamento e generare le traduzioni.</Notice>
        </div>
      )}
      <div className="grid gap-6 xl:grid-cols-[1fr_380px]">
        <ActivityForm key={JSON.stringify(activity)} initial={activity} categories={categories} action={saveActivityAction.bind(null, id)} />
        <div className={`min-w-0 space-y-6 xl:self-start ${sp.created ? "order-first xl:order-none" : ""}`}>
          <SponsorshipPanel activityId={id} />
          <TranslationsPanel activityId={id} translations={translations} />
        </div>
      </div>
    </>
  );
}
