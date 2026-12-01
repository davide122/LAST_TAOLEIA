/** Quote cells and neutralize spreadsheet formulas, including after leading whitespace. */
export function csvCell(value: unknown): string {
  const text = String(value ?? "");
  return `"${(/^[\t\r\n]|^\s*[=+\-@]/.test(text) ? `'${text}` : text).replaceAll('"', '""')}"`;
}

export function csvDownload(filename: string, rows: unknown[][]): Response {
  return new Response(`\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}`, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
