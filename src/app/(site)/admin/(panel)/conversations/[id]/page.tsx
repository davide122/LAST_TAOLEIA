import { requireAdminPage } from "@/server/auth/guard";
import Link from "next/link";
import { notFound } from "next/navigation";
import { getConversation } from "@/server/admin/insights";
import { formatDate, PageHeader } from "@/features/admin/ui";

export default async function ConversationPage({ params }: PageProps<"/admin/conversations/[id]">) {
  await requireAdminPage();
  const id = Number((await params).id);
  if (!Number.isInteger(id) || id <= 0) notFound();
  const data = await getConversation(id);
  if (!data) notFound();
  const { conversation, messages } = data;

  return (
    <>
      <Link href="/admin/conversations" className="text-sm text-lagoon-700 hover:underline">← Conversazioni</Link>
      <PageHeader
        title={`Conversazione #${conversation.id}`}
        subtitle={`${formatDate(conversation.start_time)} · ${conversation.language.toUpperCase()} · ${deviceLabel(conversation.user_agent)}`}
      />
      <ol className="mx-auto max-w-2xl space-y-3">
        {messages.map((m) => (
          <li key={m.id} className={m.role === "user" ? "flex justify-end" : ""}>
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-3 text-sm ${
                m.role === "user" ? "bg-terracotta-500 text-white" : m.role === "error" ? "bg-red-50 text-red-800" : "bg-white shadow-sm ring-1 ring-lagoon-900/5"
              }`}
            >
              <p className="whitespace-pre-wrap">{m.content || <em className="opacity-60">(vuoto)</em>}</p>
              {m.metadata?.cards?.map((c) => (
                <Link key={c.id} href={`/admin/activities/${c.id}`} className="mt-2 inline-block rounded-full bg-sand-100 px-3 py-1 text-xs text-lagoon-900 hover:underline">
                  Scheda aperta: {c.name}
                </Link>
              ))}
              <p className={`mt-1 text-[11px] ${m.role === "user" ? "text-white/70" : "text-lagoon-700/50"}`}>{formatDate(m.timestamp)}</p>
            </div>
          </li>
        ))}
      </ol>
    </>
  );
}

function deviceLabel(ua: string | null): string {
  if (!ua) return "dispositivo sconosciuto";
  if (/iPhone|Android.+Mobile/i.test(ua)) return "smartphone";
  if (/iPad|Tablet|Android/i.test(ua)) return "tablet";
  return "computer";
}
