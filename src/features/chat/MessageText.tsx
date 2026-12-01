"use client";

/**
 * Renders assistant text, turning _keywords_ into tappable chips that ask
 * Taoleia about that topic.
 */
export function MessageText({ text, onKeyword }: { text: string; onKeyword?: (k: string) => void }) {
  const parts = text.split(/(_[^_\n]{1,60}_)/g);
  return (
    <>
      {parts.map((part, i) => {
        const m = part.match(/^_([^_\n]{1,60})_$/);
        if (!m) return <span key={i}>{part}</span>;
        const word = m[1]!;
        return onKeyword ? (
          <button
            key={i}
            type="button"
            onClick={() => onKeyword(word)}
            className="mx-0.5 inline rounded-full bg-terracotta-500/15 px-2 py-0.5 font-medium text-terracotta-600 underline-offset-2 transition hover:bg-terracotta-500/25 hover:underline"
          >
            {word}
          </button>
        ) : (
          <strong key={i} className="font-medium">
            {word}
          </strong>
        );
      })}
    </>
  );
}
