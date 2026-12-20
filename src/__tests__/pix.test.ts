import { describe, expect, it } from 'vitest'
import { crc16, pixPayload, PIX_KEY } from '../model/pix'

describe('Pix copia e cola', () => {
  it('CRC16-CCITT confere com o valor de referência', () => expect(crc16('123456789')).toBe('29B1'))
  it('monta o BR Code com a chave e um CRC válido', () => {
    const p = pixPayload()
    expect(p.startsWith('000201')).toBe(true)
    expect(p).toContain('br.gov.bcb.pix')
    expect(p).toContain(PIX_KEY)
    expect(p).toContain('5303986')
    expect(p.slice(-4)).toBe(crc16(p.slice(0, -4)))
  })
})
