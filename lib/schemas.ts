import { z } from 'zod'

/**
 * Schemas de validação do lado do cliente.
 *
 * São um espelho de `viu-backend/src/schemas/validation.ts` — mesmas regras,
 * mesmas mensagens. O backend continua sendo a autoridade: isto existe para
 * que a pessoa descubra o problema antes de enviar o formulário, não para
 * substituir a validação do servidor.
 *
 * Ao mudar uma regra lá, mude aqui também.
 */

/** Senhas triviais recusadas pelo backend. */
const senhasComuns = [
  '123456', 'password', '12345678', 'qwerty', '123456789', '12345',
  '1234', '111111', '1234567', 'dragon', '123123', 'baseball',
  'iloveyou', 'trustno1', '1234567890', 'sunshine', 'master',
  'welcome', 'shadow', 'ashley', 'football', 'jesus', 'michael',
  'ninja', 'mustang', 'password1', 'senha123', 'senha',
]

export const senhaForteSchema = z
  .string()
  .min(12, 'Senha deve ter pelo menos 12 caracteres')
  .max(128, 'Senha deve ter no máximo 128 caracteres')
  .refine((senha) => /[a-z]/.test(senha), {
    message: 'Senha deve conter pelo menos uma letra minúscula',
  })
  .refine((senha) => /[A-Z]/.test(senha), {
    message: 'Senha deve conter pelo menos uma letra maiúscula',
  })
  .refine((senha) => /[0-9]/.test(senha), {
    message: 'Senha deve conter pelo menos um número',
  })
  .refine((senha) => /[^a-zA-Z0-9]/.test(senha), {
    message: 'Senha deve conter pelo menos um caractere especial (!@#$%^&*)',
  })
  .refine((senha) => !senhasComuns.includes(senha.toLowerCase()), {
    message: 'Esta senha é muito comum e insegura. Escolha uma senha mais forte.',
  })
  .refine((senha) => !/(.)\1{2,}/.test(senha), {
    message: 'Senha não deve conter mais de 2 caracteres repetidos consecutivos',
  })

export const loginSchema = z.object({
  email: z.string().min(1, 'Informe seu e-mail').email('Email inválido'),
  // No login a senha não passa pelas regras de força: quem tem senha antiga
  // precisa conseguir entrar para poder trocá-la.
  senha: z.string().min(1, 'Senha é obrigatória'),
})

export const cadastroSchema = z.object({
  nome: z.string().min(2, 'Nome deve ter pelo menos 2 caracteres'),
  email: z.string().min(1, 'Informe seu e-mail').email('Email inválido'),
  senha: senhaForteSchema,
  tipo: z.enum(['DESIGNER', 'CLIENTE'], {
    required_error: 'Escolha se você é designer ou cliente',
  }),
})

// Os ids do banco são CUIDs ('c' + 24 hex), não UUIDs.
const cuid = z.string().regex(/^c[a-z0-9]{24}$/i, 'Selecione uma opção válida')

export const projetoSchema = z.object({
  nome: z.string().trim().min(2, 'Nome do projeto deve ter pelo menos 2 caracteres'),
  // Sem teto aqui: o backend não impõe máximo à descrição do projeto.
  descricao: z.string().optional(),
  // Em reais na interface; o backend recebe centavos.
  orcamento: z
    .number({ invalid_type_error: 'Informe um valor numérico' })
    .nonnegative('Orçamento não pode ser negativo'),
  clienteId: cuid.nullable().refine((v) => v !== null, { message: 'Selecione o cliente' }),
  equipeId: cuid.nullable().optional(),
  prazo: z
    .string()
    .optional()
    .refine((v) => !v || !Number.isNaN(Date.parse(v)), { message: 'Prazo inválido' }),
})

export type ErrosDeCampo<T> = Partial<Record<keyof T, string>>

/**
 * Roda um schema e devolve o primeiro erro de cada campo, na forma que os
 * formulários usam para preencher `aria-describedby`.
 */
export function validarCampos<T extends z.ZodTypeAny>(
  schema: T,
  valores: unknown,
): { ok: true; dados: z.infer<T> } | { ok: false; erros: Record<string, string> } {
  const resultado = schema.safeParse(valores)
  if (resultado.success) return { ok: true, dados: resultado.data }

  const erros: Record<string, string> = {}
  for (const issue of resultado.error.issues) {
    const campo = String(issue.path[0] ?? '_')
    if (!erros[campo]) erros[campo] = issue.message
  }
  return { ok: false, erros }
}

/*
 * Respostas críticas de autenticação, validadas em runtime.
 *
 * O tipo genérico de `api.post<{ data: { usuario: UserProfile } }>` é uma
 * promessa do programador, não uma conferência: se a API mudar de formato,
 * responder outra coisa (proxy, deploy errado, versão velha) ou devolver
 * 200 sem usuário, o front gravava `undefined` como perfil e navegava para
 * o dashboard — onde tudo tomava 401 e a pessoa voltava ao login sem
 * nenhuma mensagem que apontasse a causa. "Login não funciona" era o
 * sintoma; o contrato quebrado não aparecia em lugar nenhum.
 *
 * `.passthrough()` de propósito: campo novo no backend não pode derrubar o
 * login de quem já está no ar com o front antigo. O que se exige é o
 * mínimo que a interface usa para decidir quem está logado.
 */
export const perfilUsuarioSchema = z
  .object({
    id: z.string().min(1),
    nome: z.string().min(1),
    email: z.string().email(),
    avatar: z.string().nullable().optional(),
    tipo: z.enum(['DESIGNER', 'CLIENTE', 'ADMIN']),
    emailVerificado: z.boolean().optional(),
    // Estado do piloto financeiro no servidor (FINANCEIRO_APENAS_ADMIN).
    // Opcional: back antigo não manda, e aí o front assume só-ADM.
    financeiroApenasAdmin: z.boolean().optional(),
    tourDispensadoEm: z.string().nullable().optional(),
    impersonacao: z
      .object({
        adminId: z.string().min(1),
        adminNome: z.string(),
        adminEmail: z.string(),
      })
      .nullable()
      .optional(),
  })
  .passthrough()

export type PerfilUsuarioValidado = z.infer<typeof perfilUsuarioSchema>

/** `{ data: <perfil> }` — o formato de GET /auth/me. */
export const respostaMeSchema = z.object({ data: perfilUsuarioSchema }).passthrough()

/**
 * `{ data: { usuario } }` ou `{ data: { requires2FA, userId, desafio2FA } }`
 * — login e 2FA. União discriminada pelo campo que decide o próximo passo
 * da tela.
 *
 * `desafio2FA` é exigido, e não opcional: é o token assinado (5 min) que
 * prova que a senha já foi conferida, e `POST /auth/2fa/login` recusa sem
 * ele — userId + código sozinhos não entram mais. Uma resposta de login com
 * 2FA e sem desafio é contrato quebrado; aceitá-la aqui só empurraria a
 * falha para a tela do código, onde ela pareceria código errado.
 */
export const respostaLoginSchema = z.object({
  data: z.union([
    z
      .object({
        requires2FA: z.literal(true),
        userId: z.string().min(1),
        desafio2FA: z.string().min(1),
      })
      .passthrough(),
    z.object({ usuario: perfilUsuarioSchema }).passthrough(),
  ]),
})

/** `{ data: { usuario } }` — refresh e conclusão do 2FA. */
export const respostaSessaoSchema = z.object({
  data: z.object({ usuario: perfilUsuarioSchema }).passthrough(),
})

/**
 * Lista paginada genérica (`getAll`): `data` precisa ser lista e a
 * paginação, quando vem, precisa ter os números que o laço usa para saber
 * quando parar. Sem isso, `pagination.total` como string fazia o laço
 * parar na primeira página em silêncio — lista truncada sem erro.
 */
export const respostaPaginadaSchema = z
  .object({
    data: z.array(z.unknown()),
    pagination: z
      .object({
        page: z.number().int().positive(),
        limit: z.number().int().positive(),
        total: z.number().int().nonnegative(),
      })
      .passthrough()
      .optional(),
  })
  .passthrough()
