import jsQR from "jsqr"
import sharp from "sharp"

// Native image code: import this by its subpath only, from actions, the public
// API or workers, never through the package index (AGENTS.md invariant 25).

const DECODE_MAX_SIDE = 1600
const MAX_INPUT_PIXELS = 40_000_000

/** The text of the QR on an image; null when there is none to read. */
export const readSlipQr = async (bytes: Uint8Array): Promise<string | null> => {
  try {
    const { data, info } = await sharp(bytes, {
      limitInputPixels: MAX_INPUT_PIXELS,
    })
      .rotate()
      .resize(DECODE_MAX_SIDE, DECODE_MAX_SIDE, {
        fit: "inside",
        withoutEnlargement: true,
      })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true })
    return (
      jsQR(new Uint8ClampedArray(data), info.width, info.height)?.data ?? null
    )
  } catch {
    // An image we cannot open is still kept; it just has no QR to compare.
    return null
  }
}
