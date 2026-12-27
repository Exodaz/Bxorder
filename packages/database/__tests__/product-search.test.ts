import { db, relationsFilterToSQL } from "@chatbotx.io/database/client"
import { productModel } from "@chatbotx.io/database/schema"
import { describe, expect, test } from "vitest"
import { searchByNameOrCode } from "../src/repositories/product/repository"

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
