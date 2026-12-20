import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { SECURITY_HEADERS } from '../../csp.ts'

describe('cabeçalhos de segurança', () => {
  it('vercel.json está em dia com csp.ts', () => {
    const v = JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8'))
    const all = Object.fromEntries(v.headers[0].headers.map((h: { key: string; value: string }) => [h.key, h.value]))
    expect(all).toEqual(SECURITY_HEADERS)
    expect(all['Content-Security-Policy']).toContain("object-src 'none'")
    expect(all['Content-Security-Policy']).not.toContain('unsafe-eval')
  })
})
