import { urlPublicaDoApp } from './config'

/**
 * URL pública do app. A resolução (NEXT_PUBLIC_APP_URL canônica,
 * NEXT_PUBLIC_SITE_URL como compatibilidade, VERCEL_URL, origem do
 * navegador) mora em lib/config.ts — este módulo existia com a própria
 * leitura de variável, e era assim que duas configurações divergiam.
 */
export function getBaseUrl(): string {
  if (typeof window !== 'undefined') return window.location.origin
  return urlPublicaDoApp()
}
