/**
 * Banks the shop may take transfers at. An account keeps the bank's name as
 * free text, so the logo is found from that name.
 */
export type ThaiBank = {
  /** File name in `public/banks`, and the English short code. */
  code: string
  name: string
  color: string
  /** Other ways the name is written, lowercase and without spaces. */
  aliases: string[]
}

export const THAI_BANKS: ThaiBank[] = [
  {
    code: "kbank",
    name: "ธนาคารกสิกรไทย",
    color: "#138f2d",
    aliases: ["กสิกร", "kasikorn"],
  },
  {
    code: "scb",
    name: "ธนาคารไทยพาณิชย์",
    color: "#4e2e7f",
    aliases: ["ไทยพาณิชย์", "siamcommercial"],
  },
  {
    code: "bbl",
    name: "ธนาคารกรุงเทพ",
    color: "#1e4598",
    aliases: ["กรุงเทพ", "bangkokbank"],
  },
  {
    code: "ktb",
    name: "ธนาคารกรุงไทย",
    color: "#1ba5e1",
    aliases: ["กรุงไทย", "krungthai"],
  },
  {
    code: "bay",
    name: "ธนาคารกรุงศรีอยุธยา",
    color: "#fec43b",
    aliases: ["กรุงศรี", "อยุธยา", "krungsri", "ayudhya"],
  },
  {
    code: "ttb",
    name: "ธนาคารทหารไทยธนชาต",
    // The logo is white, so not the pale colour its source lists.
    color: "#1279be",
    aliases: ["ทหารไทย", "ธนชาต", "ทีทีบี", "tmbthanachart"],
  },
  {
    code: "gsb",
    name: "ธนาคารออมสิน",
    color: "#eb198d",
    aliases: ["ออมสิน", "governmentsavings"],
  },
  {
    code: "ghb",
    name: "ธนาคารอาคารสงเคราะห์",
    color: "#f57d23",
    aliases: ["อาคารสงเคราะห์", "ธอส", "governmenthousing"],
  },
  {
    code: "baac",
    name: "ธนาคารเพื่อการเกษตรและสหกรณ์การเกษตร",
    color: "#4b9b1d",
    aliases: ["เพื่อการเกษตร", "ธกส", "ธ.ก.ส"],
  },
  {
    code: "uob",
    name: "ธนาคารยูโอบี",
    color: "#0b3979",
    aliases: ["ยูโอบี", "unitedoverseas"],
  },
  {
    code: "cimb",
    name: "ธนาคารซีไอเอ็มบี ไทย",
    color: "#7e2f36",
    aliases: ["ซีไอเอ็มบี", "cimbthai"],
  },
  {
    code: "kk",
    name: "ธนาคารเกียรตินาคินภัทร",
    color: "#199cc5",
    aliases: ["เกียรตินาคิน", "kiatnakin"],
  },
  {
    code: "tisco",
    name: "ธนาคารทิสโก้",
    color: "#12549f",
    aliases: ["ทิสโก้"],
  },
  {
    code: "lhb",
    name: "ธนาคารแลนด์ แอนด์ เฮ้าส์",
    color: "#6d6e71",
    aliases: ["แลนด์แอนด์", "landandhouses", "lhbank"],
  },
  {
    code: "tcrb",
    name: "ธนาคารไทยเครดิต",
    color: "#0a4ab3",
    aliases: ["ไทยเครดิต", "thaicredit"],
  },
  {
    code: "ibank",
    name: "ธนาคารอิสลามแห่งประเทศไทย",
    color: "#184615",
    aliases: ["อิสลาม", "islamicbank"],
  },
  {
    code: "icbc",
    name: "ธนาคารไอซีบีซี (ไทย)",
    color: "#c50f1c",
    aliases: ["ไอซีบีซี"],
  },
]

const SPACES = /\s+/g

/** The bank a typed name means; a short code counts only on its own. */
export function findThaiBank(bankName: string): ThaiBank | undefined {
  const typed = bankName.toLowerCase().replace(SPACES, "")
  return THAI_BANKS.find(
    (bank) =>
      typed === bank.code ||
      bank.aliases.some((alias) => typed.includes(alias)),
  )
}
