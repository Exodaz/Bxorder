declare module "thai-address-database" {
  export function searchAddressByZipcode(
    query: string,
    maxResult?: number,
  ): Array<{
    district: string
    amphoe: string
    province: string
    zipcode: number | string
  }>
}
