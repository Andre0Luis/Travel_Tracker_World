/**
 * Pix "copia e cola" estático (BR Code, padrão EMV do Banco Central), sem valor fixo:
 * quem doa escolhe o valor no app do banco.
 */
export const PIX_KEY = 'andre_luis.t@hotmail.com'
export const PIX_NAME = 'Andre Luis Teixeira'
export const PIX_CITY = 'BRASIL'

const field = (id: string, value: string) => id + String(value.length).padStart(2, '0') + value

/** CRC16-CCITT (polinômio 0x1021, início 0xFFFF), como pede o BR Code. */
export function crc16(s: string): string {
  let crc = 0xffff
  for (const ch of new TextEncoder().encode(s)) {
    crc ^= ch << 8
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff
  }
  return crc.toString(16).toUpperCase().padStart(4, '0')
}

const ascii = (s: string, max: number) =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9 .-]/g, '')
    .slice(0, max)

export function pixPayload(key = PIX_KEY, name = PIX_NAME, city = PIX_CITY, txid = 'TRAVELTRACKER'): string {
  const account = field('00', 'br.gov.bcb.pix') + field('01', key)
  const body =
    field('00', '01') +
    field('26', account) +
    field('52', '0000') +
    field('53', '986') +
    field('58', 'BR') +
    field('59', ascii(name, 25)) +
    field('60', ascii(city, 15)) +
    field('62', field('05', txid)) +
    '6304'
  return body + crc16(body)
}
