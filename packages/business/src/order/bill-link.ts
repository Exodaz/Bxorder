import { joinAppUrl } from "@chatbotx.io/utils/web-url"
import { resolveWorkspaceAppUrl } from "../platform/settings"

// Short enough to read in a chat, about 71 bits so it cannot be guessed. Links
// sent before this were 48 hex characters and keep working.
const BILL_TOKEN_LENGTH = 12
const BILL_TOKEN_ALPHABET =
  "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz"
/** Bytes from here up would favour the first characters, so they are redrawn. */
const BILL_TOKEN_BYTE_LIMIT = 256 - (256 % BILL_TOKEN_ALPHABET.length)
export const BILL_TOKEN_PATTERN = /^(?:[0-9A-Za-z]{12}|[0-9a-f]{48})$/

export const billPath = (token: string) => `/bill/${token}`

/** Web Crypto, not `node:crypto`: the builder's router reaches this file. */
export const newBillToken = () => {
  let token = ""
  while (token.length < BILL_TOKEN_LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(16))) {
      if (byte < BILL_TOKEN_BYTE_LIMIT && token.length < BILL_TOKEN_LENGTH) {
        token += BILL_TOKEN_ALPHABET[byte % BILL_TOKEN_ALPHABET.length]
      }
    }
  }
  return token
}

export const billUrlOf = async (workspaceId: string, token: string) =>
  joinAppUrl(await resolveWorkspaceAppUrl({ workspaceId }), billPath(token))
