const formulaAfterWhitespace = /^\s*[=+\-@]/u;
const leadingSpreadsheetControl = /^[\t\r\n]/;

/** Quote a CSV cell and prevent spreadsheet programs from evaluating user text. */
export function csvCell(value: unknown): string {
  let text = String(value ?? "");
  if (typeof value === "string" && (formulaAfterWhitespace.test(text) || leadingSpreadsheetControl.test(text))) {
    text = `'${text}`;
  }
  return `"${text.replaceAll('"', '""')}"`;
}
