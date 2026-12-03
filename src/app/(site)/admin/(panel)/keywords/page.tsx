import { requireAdminPage } from "@/server/auth/guard";
import { listKeywordGroups } from "@/server/admin/keywords";
import { ActionButton } from "@/features/admin/forms";
import { Badge, EmptyState, PageHeader, Panel } from "@/features/admin/ui";
import { AddKeywordsForm, RenameCategory } from "./forms";
import { deleteKeywordAction, translateCategoryAction } from "./actions";

const TARGETS = ["en", "fr", "es", "de"] as const;

export default async function KeywordsPage() {
  const { role } = await requireAdminPage();
  const groups = await listKeywordGroups();

  return (
    <>
      <PageHeader
        title="Categorie e parole chiave"
        subtitle="Insegnano all'assistente a riconoscere i temi: «musei», «beaches», «Strände» portano tutti alla stessa categoria."
      />
      <Panel title="Aggiungi parole chiave" className="mb-6">
        <AddKeywordsForm categories={groups.map((g) => g.category)} />
      </Panel>

      {groups.length === 0 ? (
        <EmptyState title="Nessuna parola chiave" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {groups.map((g) => {
            const missing = TARGETS.filter(
              (l) => !g.categoryTranslations[l] || g.keywords.some((k) => !k.translations[l]),
            );
            return (
              <Panel key={g.category}>
                <div className="mb-3 flex flex-wrap items-start justify-between gap-2">
                  <RenameCategory category={g.category} />
                  <div className="flex items-center gap-2">
                    {missing.length ? <Badge tone="warn">manca {missing.join(", ")}</Badge> : <Badge tone="good">tradotta</Badge>}
                    {missing.length > 0 && (
                      <ActionButton action={translateCategoryAction.bind(null, g.category)} pendingLabel="Traduco…">
                        Traduci
                      </ActionButton>
                    )}
                  </div>
                </div>
                {Object.keys(g.categoryTranslations).length > 0 && (
                  <p className="mb-3 text-xs text-lagoon-700/60">
                    {TARGETS.map((l) => g.categoryTranslations[l] && `${l.toUpperCase()}: ${g.categoryTranslations[l]}`).filter(Boolean).join(" · ")}
                  </p>
                )}
                <ul className="flex flex-wrap gap-2">
                  {g.keywords.map((k) => (
                    <li
                      key={k.id}
                      className="group flex items-center gap-1 rounded-full bg-sand-100 py-1 pl-3 pr-1 text-sm"
                      title={TARGETS.map((l) => `${l.toUpperCase()}: ${k.translations[l] ?? "—"}`).join("\n")}
                    >
                      {k.keyword}
                      {role === "admin" && <ActionButton action={deleteKeywordAction.bind(null, k.id)} confirm={`Eliminare "${k.keyword}"?`} variant="ghost" size="sm">
                        <span aria-label={`Elimina ${k.keyword}`}>×</span>
                      </ActionButton>}
                    </li>
                  ))}
                </ul>
              </Panel>
            );
          })}
        </div>
      )}
    </>
  );
}
