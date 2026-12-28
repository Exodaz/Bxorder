import { type OrderCard, orderCardsSchema } from "@chatbotx.io/utils/order-card"
import type { LineMessage } from "./dispatch"
import { LINE_LIMITS, truncate } from "./limits"

/** The store theme: navy header on white. */
const NAVY = "#14284B"
const NAVY_SOFT = "#B9C6DD"
const INK = "#1F2933"
const MUTED = "#6B7280"
const LINE_GREY = "#E5E7EB"

const text = (value: string, style: Record<string, unknown> = {}) => ({
  type: "text",
  text: value,
  wrap: true,
  size: "sm",
  color: INK,
  ...style,
})

const box = (
  layout: "vertical" | "horizontal",
  contents: unknown[],
  style: Record<string, unknown> = {},
) => ({ type: "box", layout, contents, ...style })

const itemRow = (item: NonNullable<OrderCard["items"]>[number]) =>
  box(
    "horizontal",
    [
      ...(item.imageUrl
        ? [
            {
              type: "image",
              url: item.imageUrl,
              size: "xxs",
              aspectMode: "cover",
              aspectRatio: "1:1",
              flex: 0,
            },
          ]
        : []),
      box("vertical", [
        text(item.name),
        text(item.amount, { color: MUTED, size: "xs" }),
      ]),
    ],
    { spacing: "md", alignItems: "center" },
  )

const infoRow = (row: NonNullable<OrderCard["rows"]>[number]) =>
  box("vertical", [
    text(row.label, { color: MUTED, size: "xs" }),
    text(
      row.value,
      row.strong ? { weight: "bold", size: "lg", color: NAVY } : {},
    ),
  ])

const stepRow = (step: NonNullable<OrderCard["steps"]>[number]) =>
  text(
    `${step.done ? "●" : "○"}  ${step.label}`,
    step.done ? { weight: "bold", color: NAVY } : { color: MUTED },
  )

const separator = { type: "separator", color: LINE_GREY }

const button = (
  entry: NonNullable<OrderCard["buttons"]>[number],
  index: number,
) => ({
  type: "button",
  height: "sm",
  // One main action; the rest stay quiet.
  style: index === 0 ? "primary" : "secondary",
  ...(index === 0 ? { color: NAVY } : {}),
  action:
    "url" in entry
      ? {
          type: "uri",
          label: truncate(entry.label, LINE_LIMITS.actionLabel),
          uri: entry.url,
        }
      : {
          type: "clipboard",
          label: truncate(entry.label, LINE_LIMITS.actionLabel),
          clipboardText: entry.copy,
        },
})

const bubble = (card: OrderCard) => {
  const sections = [
    card.note ? [text(card.note)] : undefined,
    card.steps?.map(stepRow),
    card.items?.map(itemRow),
    card.rows?.map(infoRow),
  ].filter((section) => section !== undefined && section.length > 0)
  const body = sections.flatMap((section, index) => [
    ...(index > 0 ? [separator] : []),
    box("vertical", section ?? [], { spacing: "sm" }),
  ])
  return {
    type: "bubble",
    header: box(
      "vertical",
      [
        text(card.title, { color: "#FFFFFF", weight: "bold", size: "lg" }),
        ...(card.subtitle
          ? [text(card.subtitle, { color: NAVY_SOFT, size: "xs" })]
          : []),
      ],
      { backgroundColor: NAVY, paddingAll: "lg" },
    ),
    ...(body.length > 0
      ? { body: box("vertical", body, { spacing: "md" }) }
      : {}),
    ...(card.buttons?.length
      ? {
          footer: box("vertical", card.buttons.map(button), { spacing: "sm" }),
        }
      : {}),
  }
}

/**
 * The flex message of an order's cards, or null when the message carries none.
 * `altText` is what the chat list and a notification show.
 */
export const orderCardMessage = (
  attributes: Record<string, unknown> | null | undefined,
  altText: string,
): LineMessage | null => {
  const parsed = orderCardsSchema.safeParse(attributes?.orderCard)
  if (!parsed.success) {
    return null
  }
  const bubbles = parsed.data.map(bubble)
  return {
    type: "flex",
    altText: truncate(altText, LINE_LIMITS.altText),
    contents:
      bubbles.length === 1
        ? bubbles[0]
        : { type: "carousel", contents: bubbles },
  }
}
