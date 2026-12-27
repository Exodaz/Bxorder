// @vitest-environment jsdom
import { act } from "react"
import { createRoot, type Root } from "react-dom/client"
import { FormProvider, type UseFormReturn, useForm } from "react-hook-form"
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest"
import type { ProductFormRequest } from "../../schema/action"
import { ProductVariantsSection } from "../product-variants-section"

vi.mock("next-intl", () => ({
  useLocale: () => "en",
  useTranslations: () => (key: string) => key,
}))

const options = [
  { name: "Color", values: ["Red"], position: 0 },
  { name: "Size", values: ["M"], position: 1 },
]
/** As read back from `jsonb`: the shorter key first. */
const stored = {
  combination: { Size: "M", Color: "Red" },
  price: 590,
  isEnabled: false,
  sku: "A-RED-M",
  cfCode: "A01",
}

let container: HTMLDivElement
let root: Root
let form: UseFormReturn<ProductFormRequest>

function Harness({ lockSku }: { lockSku: boolean }) {
  form = useForm<ProductFormRequest>({
    defaultValues: { variantOptions: options, variants: [stored] },
  })
  return (
    <FormProvider {...form}>
      <ProductVariantsSection lockSku={lockSku} />
    </FormProvider>
  )
}

beforeEach(() => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {
        return
      }
      unobserve() {
        return
      }
      disconnect() {
        return
      }
    },
  )
  container = document.createElement("div")
  document.body.append(container)
  root = createRoot(container)
})

afterEach(() => {
  act(() => root.unmount())
  container.remove()
  vi.unstubAllGlobals()
})

describe("ProductVariantsSection", () => {
  test.each([
    false,
    true,
  ])("opening a saved product keeps price, state, SKU and CF code (warehouse: %s)", async (lockSku) => {
    await act(async () => root.render(<Harness lockSku={lockSku} />))

    expect(form.getValues("variants")).toHaveLength(1)
    expect(form.getValues("variants")[0]).toMatchObject({
      price: 590,
      isEnabled: false,
      sku: "A-RED-M",
      cfCode: "A01",
    })
  })
})
