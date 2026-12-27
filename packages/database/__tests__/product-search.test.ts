import { db, relationsFilterToSQL } from "@chatbotx.io/database/client"
import { productModel } from "@chatbotx.io/database/schema"
import { describe, expect, test } from "vitest"
import {
  hasPrice,
  searchByNameOrCode,
  stockStatusCondition,
} from "../src/repositories/product/repository"

/** Both queries of `productRepository.list`, rendered without a database. */
const where = {
  workspaceId: "1",
  OR: [{ categoryId: "2" }, { subcategoryId: "2" }],
  RAW: (table: Parameters<typeof searchByNameOrCode>[0]) =>
    searchByNameOrCode(table, "A01"),
}

describe("product search", () => {
  test("renders for the rows and for the count, keeping the category", () => {
    const rows = db.query.productModel.findMany({ where }).toSQL().sql
    const count = db
      .select()
      .from(productModel)
      .where(relationsFilterToSQL(productModel, where))
      .toSQL().sql

    for (const query of [rows, count]) {
      expect(query).toContain('"ProductVariant"."cfCode" ILIKE')
      expect(query).toContain('"subcategoryId"')
    }
  })
})

describe("warehouse filters", () => {
  test("render for the rows and for the count", () => {
    const filter = {
      workspaceId: "1",
      RAW: (table: Parameters<typeof stockStatusCondition>[0]) =>
        stockStatusCondition(table, "available"),
    }
    for (const query of [
      db.query.productModel.findMany({ where: filter }).toSQL().sql,
      db
        .select()
        .from(productModel)
        .where(relationsFilterToSQL(productModel, filter))
        .toSQL().sql,
    ]) {
      expect(query).toContain('NOT (coalesce("')
      expect(query).toContain('"StockroomProduct"."productId" = ')
    }
  })

  test("the webshop condition looks at variant prices too", () => {
    const query = db
      .select()
      .from(productModel)
      .where(hasPrice(productModel))
      .toSQL().sql

    expect(query).toContain('"ProductVariant"."isEnabled"')
  })
})
