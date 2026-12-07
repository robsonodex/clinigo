import { installCompactLogFormatter } from '@/lib/utils/compact-log-formatter'

/**
 * Hook nativo de inicialização do Next.js 16 (executado 1 vez no boot do servidor).
 * Ativa a formatação compacta de 1 linha para logs de produção no Dozzle.
 */
export function register() {
    installCompactLogFormatter()
}
