import { render, screen } from '@testing-library/react'
import { encode } from 'uqr'
import { describe, expect, it } from 'vitest'
import QrPix from '../QrPix'

const PIX = '00020101021226580014br.gov.bcb.pix0136123e4567-e89b-12d3-a456-4266141740005204000053039865406100.005802BR5915EMPRESA DE TESTE6009SAO PAULO62070503***6304ABCD'

const pontos = () => screen.getByRole('img', { name: 'QR Code do Pix' }).querySelector('path')!.getAttribute('d')!

describe('QrPix', () => {
  it('a patinha tira menos de 5% dos pontos, longe do limite da correção', () => {
    render(<QrPix texto={PIX} />)
    const { data, size } = encode(PIX, { ecc: 'M', border: 0 })
    const doOlho = (x: number, y: number) => (y < 7 && (x < 7 || x >= size - 7)) || (y >= size - 7 && x < 7)
    const total = data.flatMap((linha, y) => linha.filter((v, x) => v && !doOlho(x, y))).length
    const desenhados = pontos().split('M').length - 1
    expect(desenhados).toBeLessThan(total)
    expect(desenhados).toBeGreaterThan(total * 0.95)
  })

  it('outro código, outro desenho', () => {
    const { unmount } = render(<QrPix texto={PIX} />)
    const antes = pontos()
    unmount()
    render(<QrPix texto={`${PIX}X`} />)
    expect(pontos()).not.toBe(antes)
  })
})
