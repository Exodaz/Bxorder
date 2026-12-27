import { z } from "zod"

export const ISHIP_URL = "https://app.iship.cloud"
const TIMEOUT_MS = 20_000

/** iShip answered and said no: nothing was booked or changed. */
export class IshipRefusal extends Error {}

const text = z.string().nullish()

const failure = (body: unknown) => {
  const parsed = z.object({ message: text, msg: text }).safeParse(body)
  return (
    (parsed.success && (parsed.data.message || parsed.data.msg)) ||
    "iShip refused the request"
  ).slice(0, 300)
}

const saysFailure = (body: unknown) => {
  const parsed = z
    .object({
      status: z.union([z.boolean(), z.number(), z.string()]).nullish(),
      code: z.union([z.number(), z.string()]).nullish(),
    })
    .safeParse(body)
  if (!parsed.success) {
    return false
  }
  const { status, code } = parsed.data
  return (
    status === false ||
    status === 0 ||
    status === "error" ||
    (code !== null &&
      code !== undefined &&
      !["0000", "200"].includes(`${code}`))
  )
}

type Call = {
  path: string
  token?: string
  body?: unknown
  fetcher?: typeof fetch
}

const send = async ({ path, token, body, fetcher = fetch }: Call) =>
  await fetcher(`${ISHIP_URL}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      Accept: "application/json",
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "error",
    signal: AbortSignal.timeout(TIMEOUT_MS),
  })

/**
 * The parsed answer. A client error is an {@link IshipRefusal}; a timeout, a
 * server error or an unreadable body is any other error, because iShip may
 * already have acted.
 */
const json = async (call: Call): Promise<unknown> => {
  const response = await send(call)
  if (response.status >= 500) {
    throw new Error(`iShip answered ${response.status}`)
  }
  const body: unknown = await response.json()
  if (!response.ok) {
    throw new IshipRefusal(failure(body))
  }
  return body
}

export async function requestIshipToken(
  input: { phone: string; password: string },
  fetcher?: typeof fetch,
) {
  const body = await json({
    path: "/api/auth/requestToken",
    body: input,
    fetcher,
  })
  const parsed = z
    .object({
      data: z.object({
        accessToken: z.string().min(1),
        expireIn: z.number().nullish(),
      }),
    })
    .safeParse(body)
  if (!parsed.success) {
    throw new IshipRefusal(failure(body))
  }
  return parsed.data.data
}

export async function fetchIshipCouriers(
  token: string,
  fetcher?: typeof fetch,
) {
  const body = await json({ path: "/api/courier_code", token, fetcher })
  return z
    .object({ data: z.array(z.object({ code: z.string(), name: z.string() })) })
    .parse(body).data
}

export type IshipOrderRequest = Record<string, unknown> & {
  custom_order_id: string
}

export async function createIshipOrder(
  token: string,
  request: IshipOrderRequest,
  fetcher?: typeof fetch,
) {
  const body = await json({
    path: "/api/create_order",
    token,
    body: request,
    fetcher,
  })
  const parsed = z
    .object({
      data: z.object({ tracking_number: z.string().min(1), ref: text }),
    })
    .safeParse(body)
  if (!parsed.success) {
    // Only a clear "no" means nothing was booked. Anything else is unsure.
    if (saysFailure(body)) {
      throw new IshipRefusal(failure(body))
    }
    throw new Error("iShip answered without a tracking number")
  }
  return {
    trackingNumber: parsed.data.data.tracking_number,
    refCode: parsed.data.data.ref ?? null,
  }
}

export async function cancelIshipOrder(
  token: string,
  input: { courierCode: string; refCode: string },
  fetcher?: typeof fetch,
) {
  const body = await json({
    path: "/api/cancel_order",
    token,
    body: {
      courier_code: input.courierCode,
      ref_code: input.refCode,
      reason: "Cancelled by the shop",
    },
    fetcher,
  })
  const parsed = z
    .object({ status: z.union([z.boolean(), z.number()]) })
    .safeParse(body)
  if (!(parsed.success && parsed.data.status)) {
    throw new IshipRefusal(failure(body))
  }
}

/** The booking iShip holds under our own id, if it made one. */
export async function findIshipOrder(
  token: string,
  input: { customOrderId: string; from: string; to: string },
  fetcher?: typeof fetch,
) {
  const query = new URLSearchParams({
    start_date: input.from,
    end_date: input.to,
  })
  const body = await json({
    path: `/api/query_orders?${query}`,
    token,
    fetcher,
  })
  const rows = z
    .object({
      data: z.array(
        z.object({
          custom_order_id: text,
          ref_code: text,
          track_no: text,
        }),
      ),
    })
    .parse(body).data
  const found = rows.find((row) => row.custom_order_id === input.customOrderId)
  return found?.track_no
    ? { trackingNumber: found.track_no, refCode: found.ref_code ?? null }
    : null
}

/** The parcel's latest scan; null while the courier has none. */
export async function traceIshipParcel(
  token: string,
  trackingNumber: string,
  fetcher?: typeof fetch,
) {
  const body = await json({
    path: "/api/traces",
    token,
    body: { track_no: trackingNumber },
    fetcher,
  }).catch((error: unknown) => {
    // A parcel the courier has not scanned yet is not an error.
    if (error instanceof IshipRefusal) {
      return null
    }
    throw error
  })
  const parsed = z
    .object({
      data: z.object({
        trace_routes: z.array(
          z.object({ status: z.string(), status_text: text, timestamp: text }),
        ),
      }),
    })
    .safeParse(body)
  if (!parsed.success) {
    return null
  }
  return (
    parsed.data.data.trace_routes
      .toSorted((a, b) => (a.timestamp ?? "").localeCompare(b.timestamp ?? ""))
      .at(-1) ?? null
  )
}

/** The A6 label as a PDF. */
export async function fetchIshipLabel(
  token: string,
  trackingNumber: string,
  fetcher?: typeof fetch,
) {
  const response = await send({
    path: `/api/download/pdf?${new URLSearchParams({ tracks: trackingNumber })}`,
    token,
    fetcher,
  })
  const bytes = new Uint8Array(await response.arrayBuffer())
  if (
    !(response.ok && String.fromCharCode(...bytes.subarray(0, 4)) === "%PDF")
  ) {
    throw new IshipRefusal("iShip did not return a label")
  }
  return bytes
}
