import { SidebarProvider } from "@chatbotx.io/ui/components/ui/sidebar"
import { setViewportWidth } from "@chatbotx.io/vitest-config/setup-dom"
import type { ComponentProps } from "react"
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"

const path = vi.hoisted(() => ({ current: "/space/w1/inbox" }))

vi.mock("next/navigation", () => ({ usePathname: () => path.current }))
vi.mock("next/link", () => ({
  default: ({ children, href, ...rest }: ComponentProps<"a">) => (
    <a href={href} {...rest}>
      {children}
    </a>
  ),
}))

const { NavGroup } = await import("@/components/nav-group")

const item = {
  title: "Ecommerce",
  items: [
    { title: "Orders", url: "/space/w1/orders" },
    { title: "Products", url: "/space/w1/products" },
  ],
}

describe("NavGroup", () => {
  let container: HTMLDivElement
  let root: Root

  const render = (open = true) =>
    act(() => {
      root.render(
        <SidebarProvider open={open}>
          <ul>
            <NavGroup item={item} />
          </ul>
        </SidebarProvider>,
      )
    })

  beforeEach(() => {
    setViewportWidth(1280)
    container = document.createElement("div")
    document.body.append(container)
    root = createRoot(container)
  })

  afterEach(() => {
    act(() => root.unmount())
    container.remove()
  })

  test("is folded away elsewhere", () => {
    path.current = "/space/w1/inbox"
    render()

    expect(container.textContent).toContain("Ecommerce")
    expect(container.textContent).not.toContain("Products")
  })

  test("opens on one of its pages and marks that page", () => {
    path.current = "/space/w1/orders/12"
    render()

    expect(container.querySelector('[aria-current="page"]')?.textContent).toBe(
      "Orders",
    )
  })

  test("is a single button on the icon rail", () => {
    path.current = "/space/w1/orders"
    render(false)

    expect(container.querySelector('[aria-haspopup="menu"]')).not.toBeNull()
    expect(container.textContent).not.toContain("Products")
  })
})
