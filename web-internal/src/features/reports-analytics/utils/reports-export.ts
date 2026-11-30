export type ReportExportFormat = "xlsx" | "csv";

export async function exportReport<T extends Record<string, string | number>>(
  rows: readonly T[],
  filename: string,
  format: ReportExportFormat,
): Promise<void> {
  const XLSX = await import("xlsx");
  const worksheet = XLSX.utils.json_to_sheet([...rows]);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, "Bao cao");

  if (format === "xlsx") {
    XLSX.writeFile(workbook, `${filename}.xlsx`, { bookType: "xlsx" });
    return;
  }

  const csv = XLSX.utils.sheet_to_csv(worksheet, {
    FS: ",",
    RS: "\r\n",
  });
  const blob = new Blob([`\uFEFF${csv}`], {
    type: "text/csv;charset=utf-8",
  });
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement("a");

  try {
    anchor.href = objectUrl;
    anchor.download = `${filename}.csv`;
    document.body.append(anchor);
    anchor.click();
  } finally {
    anchor.remove();
    window.setTimeout(() => URL.revokeObjectURL(objectUrl), 0);
  }
}
