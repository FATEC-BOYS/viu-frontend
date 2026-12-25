import { beforeEach, describe, expect, it, vi } from 'vitest'
import { render, screen, waitFor, fireEvent } from '@testing-library/react'
import { api } from '@/lib/api'
import CheckoutMercadoPagoTeste from '../CheckoutMercadoPagoTeste'
vi.mock('@/lib/api', () => ({api: {get:vi.fn(),post:vi.fn()}}))
beforeEach(()=>vi.clearAllMocks())
describe('Checkout de teste',()=>{
  it('fica invisível se o backend não liberar staging',async()=>{
    vi.mocked(api.get).mockResolvedValue({success:true,data:{disponivel:false}})
    render(<CheckoutMercadoPagoTeste projetoId="p" />)
    await waitFor(()=>expect(api.get).toHaveBeenCalled())
    expect(screen.queryByText(/Pagamento de teste —/)).toBeNull()
  })
  it('não abre checkout de outro domínio e mantém opção de atualizar',async()=>{
    vi.mocked(api.get).mockResolvedValue({success:true,data:{disponivel:true,status:'NOVO',podePagar:true,valor:1000}})
    vi.mocked(api.post).mockResolvedValue({success:true,data:{url:'https://example.test/checkout/'}})
    render(<CheckoutMercadoPagoTeste projetoId="p" />)
    fireEvent.click(await screen.findByRole('button',{name:'Abrir checkout de teste'}))
    expect(await screen.findByRole('alert')).toBeInTheDocument()
    expect(screen.getByRole('button',{name:'Atualizar status do teste'})).toBeEnabled()
  })
  it('só confirma quando backend informa pagamento aprovado',async()=>{
    vi.mocked(api.get).mockResolvedValue({success:true,data:{disponivel:true,status:'APROVADO',podePagar:false,valor:1000}})
    render(<CheckoutMercadoPagoTeste projetoId="p" />)
    expect(await screen.findByText('Pagamento fictício confirmado')).toBeInTheDocument()
    expect(screen.queryByRole('button',{name:'Abrir checkout de teste'})).toBeNull()
  })
})
