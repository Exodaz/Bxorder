"use client"

import type { BillStrings } from "@chatbotx.io/business"
import type {
  ParsedThaiAddress,
  ThaiAddress,
} from "@chatbotx.io/business/thai-address"
import { Button } from "@chatbotx.io/ui/components/ui/button"
import { Input } from "@chatbotx.io/ui/components/ui/input"
import { Label } from "@chatbotx.io/ui/components/ui/label"
import { Textarea } from "@chatbotx.io/ui/components/ui/textarea"
import { useId, useState, useTransition } from "react"

export type BillAddress = Required<
  Pick<
    ParsedThaiAddress,
    "name" | "phone" | "line1" | "subdistrict" | "district" | "province" | "zip"
  >
>

const FIELDS = [
  "name",
  "phone",
  "line1",
  "subdistrict",
  "district",
  "province",
  "zip",
] as const

/**
 * Paste everything, check the fields, confirm. Choosing a suggestion fills the
 * four place fields together, which the server checks as one.
 */
export function AddressForm({
  strings,
  initial,
  parse,
  search,
  save,
}: {
  strings: BillStrings
  initial: BillAddress
  parse: (text: string) => Promise<ParsedThaiAddress | null>
  search: (query: string) => Promise<ThaiAddress[]>
  save: (form: FormData) => Promise<void>
}) {
  const id = useId()
  const [values, setValues] = useState(initial)
  const [pasted, setPasted] = useState("")
  const [suggestions, setSuggestions] = useState<ThaiAddress[]>([])
  const [parsing, startParsing] = useTransition()

  const fill = () =>
    startParsing(async () => {
      const parsed = await parse(pasted)
      if (parsed) {
        setValues((current) => ({ ...current, ...parsed }))
      }
    })
  const change = async (field: keyof BillAddress, value: string) => {
    setValues((current) => ({ ...current, [field]: value }))
    if (field === "subdistrict" || field === "zip") {
      setSuggestions(await search(value))
    }
  }

  return (
    <form action={save} className="space-y-3 rounded-md border p-3">
      <h2 className="font-semibold">{strings.addressTitle}</h2>
      <Textarea
        aria-label={strings.paste}
        onChange={(event) => setPasted(event.target.value)}
        placeholder={strings.paste}
        rows={3}
        value={pasted}
      />
      <Button
        className="w-full"
        disabled={parsing || !pasted.trim()}
        onClick={fill}
        type="button"
        variant="secondary"
      >
        {strings.fill}
      </Button>
      {FIELDS.map((field) => (
        <div className="grid gap-1" key={field}>
          <Label htmlFor={`${id}-${field}`}>{strings[field]}</Label>
          <Input
            autoComplete="off"
            id={`${id}-${field}`}
            name={field}
            onChange={(event) => change(field, event.target.value)}
            required
            value={values[field]}
          />
          {(field === "subdistrict" || field === "zip") &&
          suggestions.length > 0 ? (
            <ul className="max-h-40 overflow-y-auto rounded-md border">
              {suggestions.map((place) => (
                <li key={Object.values(place).join("|")}>
                  <button
                    className="w-full px-2 py-1 text-start hover:bg-muted"
                    onClick={() => {
                      setValues((current) => ({ ...current, ...place }))
                      setSuggestions([])
                    }}
                    type="button"
                  >
                    {place.subdistrict} · {place.district} · {place.province}{" "}
                    {place.zip}
                  </button>
                </li>
              ))}
            </ul>
          ) : null}
        </div>
      ))}
      <p className="text-muted-foreground">{strings.checkAddress}</p>
      <Button className="w-full" type="submit">
        {strings.confirmAddress}
      </Button>
    </form>
  )
}
