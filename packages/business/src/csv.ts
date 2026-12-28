const CSV_FORMULA_START = /^[=+\-@]/
const CSV_NEEDS_QUOTES = /[",\r\n]/

/** A cell a spreadsheet reads as text: never run as a formula. */
export const toCsvCell = (value: string) => {
  const safe = CSV_FORMULA_START.test(value) ? `'${value}` : value
  return CSV_NEEDS_QUOTES.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe
}
