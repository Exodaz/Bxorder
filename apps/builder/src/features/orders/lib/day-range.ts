import { fromZonedTime } from "date-fns-tz"

const DAY = /^\d{4}-\d{2}-\d{2}$/
const DAY_MS = 24 * 60 * 60 * 1000

/** The day after a `YYYY-MM-DD` one. */
export const shiftDay = (day: string, days: number) =>
  new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS)
    .toISOString()
    .slice(0, 10)

/**
 * Calendar days in the workspace's time zone, both included, as the
 * `from` (inclusive) and `to` (exclusive) instants `orders.list` takes.
 */
export const dayRange = (
  from: string | null,
  to: string | null,
  timeZone: string,
) => ({
  from:
    from && DAY.test(from)
      ? fromZonedTime(`${from}T00:00:00`, timeZone)
      : undefined,
  to:
    to && DAY.test(to)
      ? fromZonedTime(`${shiftDay(to, 1)}T00:00:00`, timeZone)
      : undefined,
})
