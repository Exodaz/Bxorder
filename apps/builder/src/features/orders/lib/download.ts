const CSV_BYTE_ORDER_MARK = "﻿"

const save = (blob: Blob, fileName: string) => {
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = fileName
  link.click()
  URL.revokeObjectURL(url)
}

export const downloadCsv = (csv: string, fileName = "orders.csv") =>
  save(
    new Blob([CSV_BYTE_ORDER_MARK, csv], { type: "text/csv;charset=utf-8" }),
    fileName,
  )

export const downloadBase64Pdf = (file: { fileName: string; base64: string }) =>
  save(
    new Blob(
      [Uint8Array.from(atob(file.base64), (char) => char.charCodeAt(0))],
      { type: "application/pdf" },
    ),
    file.fileName,
  )
