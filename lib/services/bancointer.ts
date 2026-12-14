
import axios, { AxiosInstance } from 'axios'
import https from 'https'
import fs from 'fs'
import path from 'path'
import { logger } from '@/lib/logger'

interface InterConfig {
    clientId: string
    clientSecret: string
    certPath: string
    keyPath: string
}

interface BoletoData {
    seuNumero: string // ID único do cliente (ex: subscription_id)
    cnpjCPFBeneficiario?: string
    valorNominal: number
    dataVencimento: string // YYYY-MM-DD
    numDiasAgenda: number // 0 (pagamento no mesmo dia) a 60
    pagador: {
        cpfCnpj: string
        tipoPessoa: 'FISICA' | 'JURIDICA'
        nome: string
        endereco: string
        numero: string
        complemento?: string
        bairro: string
        cidade: string
        uf: string
        cep: string
        email: string
        ddd: string
        telefone: string
    }
    mensagem?: {
        linha1?: string
        linha2?: string
        linha3?: string
        linha4?: string
        linha5?: string
    }
}

interface PixData {
    cpfCnpj: string // CPF/CNPJ do pagador (opcional, mas recomendado para conciliação)
    nome: string // Nome do pagador
    originalValor: number
    solicitacaoPagador?: string
    chave: string // Chave Pix (EVP) cadastrada
}


/**
 * Normaliza certificados/chaves PEM vindos de variáveis de ambiente (Coolify/Docker/Vercel):
 * - Remove aspas envolventes eventuais
 * - Converte \\r\\n e \\n literais em quebras de linha reais
 * - Suporta tanto PEM direto quanto Base64
 */
export function normalizePemEnv(raw: string): Buffer | string {
    let cleaned = String(raw || '').trim()
    if (
        (cleaned.startsWith('"') && cleaned.endsWith('"')) ||
        (cleaned.startsWith("'") && cleaned.endsWith("'"))
    ) {
        cleaned = cleaned.slice(1, -1).trim()
    }
    cleaned = cleaned.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\r\n/g, '\n')
    if (cleaned.startsWith('-----BEGIN')) {
        return cleaned
    }
    const decoded = Buffer.from(cleaned, 'base64')
    const decodedStr = decoded.toString('utf8').trim()
    if (decodedStr.startsWith('-----BEGIN')) {
        return decodedStr.replace(/\\r\\n/g, '\n').replace(/\\n/g, '\n').replace(/\r\n/g, '\n')
    }
    return decoded
}

export class BancoInterService {
    private api: AxiosInstance
    private config: InterConfig
    private token: string | null = null
    private tokenExpiresAt: number = 0

    constructor() {
        this.config = {
            clientId: process.env.INTER_CLIENT_ID!,
            clientSecret: process.env.INTER_CLIENT_SECRET!,
            certPath: process.env.INTER_CERT_PATH || path.join(process.cwd(), 'certs', 'Inter API_Certificado.crt'),
            keyPath: process.env.INTER_KEY_PATH || path.join(process.cwd(), 'certs', 'Inter API_Chave.key'),
        }
    }

    private getHttpsAgent() {
        try {
            let cert: Buffer | string
            let key: Buffer | string
            let strategy = 'unknown'

            // Strategy 1: Load from environment variables (raw PEM with real or escaped \n, or base64)
            if (process.env.INTER_CERT_CONTENT && process.env.INTER_KEY_CONTENT) {
                cert = normalizePemEnv(process.env.INTER_CERT_CONTENT)
                key = normalizePemEnv(process.env.INTER_KEY_CONTENT)
                strategy = 'env_vars'
            }
            // Strategy 2: Load from filesystem (local development)
            else if (fs.existsSync(this.config.certPath) && fs.existsSync(this.config.keyPath)) {
                cert = fs.readFileSync(this.config.certPath)
                key = fs.readFileSync(this.config.keyPath)
                strategy = 'filesystem'
            }
            // Strategy 3: Try legacy filenames as final fallback
            else {
                const legacyCert = path.join(process.cwd(), 'certs', 'inter.crt')
                const legacyKey = path.join(process.cwd(), 'certs', 'inter.key')
                if (fs.existsSync(legacyCert) && fs.existsSync(legacyKey)) {
                    cert = fs.readFileSync(legacyCert)
                    key = fs.readFileSync(legacyKey)
                    strategy = 'legacy_files'
                } else {
                    throw new Error(
                        `Certificates not found. Tried: ` +
                        `env vars (INTER_CERT_CONTENT/INTER_KEY_CONTENT), ` +
                        `files (${this.config.certPath}), ` +
                        `legacy (${legacyCert})`
                    )
                }
            }

            const certStr = cert.toString()
            const keyStr = key.toString()
            logger.info({
                strategy,
                certSize: certStr.length,
                keySize: keyStr.length,
                certStartsWith: certStr.substring(0, 30),
                keyStartsWith: keyStr.substring(0, 30),
            }, 'Banco Inter certificates loaded')

            return new https.Agent({
                cert,
                key,
                passphrase: process.env.INTER_CERT_PASSWORD
            })
        } catch (error) {
            logger.error({ error }, 'Failed to load Banco Inter certificates')
            throw error
        }
    }

    /**
     * Authenticate and get Access Token (OAuth 2.0 Client Credentials with mTLS)
     */
    private async getAccessToken(): Promise<string> {
        const now = Date.now()
        // Return cached token if valid (with 5 min buffer)
        if (this.token && now < this.tokenExpiresAt - 300000) {
            return this.token
        }

        try {
            const agent = this.getHttpsAgent()

            const params = new URLSearchParams()
            params.append('client_id', this.config.clientId)
            params.append('client_secret', this.config.clientSecret)
            params.append('grant_type', 'client_credentials')
            params.append('scope', 'boleto-cobranca.read boleto-cobranca.write pix.read pix.write webhook.read webhook.write')

            logger.info({
                clientIdLength: this.config.clientId?.length || 0,
                clientIdPrefix: this.config.clientId?.substring(0, 8) || 'MISSING',
                hasSecret: !!this.config.clientSecret,
                secretLength: this.config.clientSecret?.length || 0,
            }, 'Banco Inter Auth - attempting token request')

            const response = await axios.post(
                'https://cdpj.partners.bancointer.com.br/oauth/v2/token',
                params.toString(),
                {
                    headers: {
                        'Content-Type': 'application/x-www-form-urlencoded'
                    },
                    httpsAgent: agent
                }
            )

            this.token = response.data.access_token
            // Default expiration is 3600s (1h)
            this.tokenExpiresAt = now + (response.data.expires_in * 1000)

            return this.token!
        } catch (error: any) {
            logger.error({
                errorData: error.response?.data,
                errorStatus: error.response?.status,
                errorMessage: error.message,
            }, 'Banco Inter Auth Failed')
            throw new Error('Falha na autenticação com Banco Inter')
        }
    }

    /**
     * Create HTTP Client with valid token
     */
    private async getClient() {
        const token = await this.getAccessToken()
        const agent = this.getHttpsAgent()

        return axios.create({
            baseURL: 'https://cdpj.partners.bancointer.com.br/cobranca/v3', // V3 for Boleto/Pix endpoints
            httpsAgent: agent,
            headers: {
                'Authorization': `Bearer ${token}`,
                'Content-Type': 'application/json'
            }
        })
    }

    /**
     * Issue a Boleto (Cobranca)
     * Note: Inter V3 API unifies Boleto and Pix in some endpoints, 
     * but usually "Cobranca" generates a Boleto which can have a Pix QR Code attached.
     */
    async createBoleto(data: BoletoData) {
        try {
            const client = await this.getClient()

            const payload = {
                seuNumero: data.seuNumero,
                valorNominal: data.valorNominal,
                dataVencimento: data.dataVencimento,
                numDiasAgenda: data.numDiasAgenda,
                pagador: data.pagador,
                mensagem: data.mensagem
                // Note: desconto, multa, mora are optional - using API defaults
            }

            // Step 1: Create the cobranca - V3 API returns only codigoSolicitacao
            const createResponse = await client.post('/cobrancas', payload)
            const codigoSolicitacao = createResponse.data?.codigoSolicitacao

            if (!codigoSolicitacao) {
                throw new Error('Banco Inter não retornou codigoSolicitacao')
            }

            // Step 2: Wait a bit for the boleto to be processed
            await new Promise(resolve => setTimeout(resolve, 2000))

            // Step 3: Fetch the boleto details using codigoSolicitacao
            // Na API V3 do Banco Inter, linhaDigitavel e codigoBarras ficam aninhados em data.boleto
            let detailsResponse = await client.get(`/cobrancas/${codigoSolicitacao}`)
            let boletoDetails = detailsResponse.data

            let linhaDigitavel =
                boletoDetails?.boleto?.linhaDigitavel ||
                boletoDetails?.cobranca?.linhaDigitavel ||
                boletoDetails?.linhaDigitavel ||
                ''
            let codigoBarras =
                boletoDetails?.boleto?.codigoBarras ||
                boletoDetails?.cobranca?.codigoBarras ||
                boletoDetails?.codigoBarras ||
                ''

            // Caso o processamento assíncrono do Inter ainda não tenha populado a linha digitável, faz 1 nova tentativa
            if (!linhaDigitavel) {
                await new Promise(resolve => setTimeout(resolve, 1500))
                detailsResponse = await client.get(`/cobrancas/${codigoSolicitacao}`)
                boletoDetails = detailsResponse.data
                linhaDigitavel =
                    boletoDetails?.boleto?.linhaDigitavel ||
                    boletoDetails?.cobranca?.linhaDigitavel ||
                    boletoDetails?.linhaDigitavel ||
                    ''
                codigoBarras =
                    boletoDetails?.boleto?.codigoBarras ||
                    boletoDetails?.cobranca?.codigoBarras ||
                    boletoDetails?.codigoBarras ||
                    ''
            }

            // Na API V3 do Banco Inter, GET /cobrancas/{id}/pdf exige o codigoSolicitacao (UUID).
            // Mantemos nossoNumero = codigoSolicitacao para compatibilidade com payment_requests e boleto-pdf.
            return {
                nossoNumero: codigoSolicitacao,
                nossoNumeroBoleto: boletoDetails?.boleto?.nossoNumero || boletoDetails?.nossoNumero || '',
                codigoBarras,
                linhaDigitavel,
                pixCopiaECola: boletoDetails?.pix?.pixCopiaECola || '',
                codigoSolicitacao: codigoSolicitacao
            }
        } catch (error: any) {
            logger.error({ error: error.response?.data || error.message }, 'Banco Inter Create Boleto Failed')
            throw error
        }
    }

    /**
     * Create an Immediate PIX Cobranca (Dynamic QR Code)
     */
    async createPixImmediate(data: PixData) {
        try {
            const token = await this.getAccessToken()
            const agent = this.getHttpsAgent()

            // Pix API Base URL is different
            const client = axios.create({
                baseURL: 'https://cdpj.partners.bancointer.com.br/pix/v2',
                httpsAgent: agent,
                headers: {
                    'Authorization': `Bearer ${token}`,
                    'Content-Type': 'application/json'
                }
            })

            const payload = {
                calendario: {
                    expiracao: 86400 // 24 hours
                },
                devedor: {
                    cpf: data.cpfCnpj.replace(/\D/g, '').length === 11 ? data.cpfCnpj.replace(/\D/g, '') : undefined,
                    cnpj: data.cpfCnpj.replace(/\D/g, '').length === 14 ? data.cpfCnpj.replace(/\D/g, '') : undefined,
                    nome: data.nome
                },
                valor: {
                    original: data.originalValor.toFixed(2)
                },
                chave: data.chave, // Your Pix Key
                solicitacaoPagador: data.solicitacaoPagador
            }

            const response = await client.post('/cob', payload)

            // Returns { txid, pixCopiaECola, location }
            return response.data
        } catch (error: any) {
            logger.error({ error: error.response?.data || error.message }, 'Banco Inter Create Pix Failed')
            throw error
        }
    }

    /**
     * Get Cobranca Status (Boleto)
     */
    async getBoletoStatus(nossoNumero: string) {
        try {
            const client = await this.getClient()
            const response = await client.get(`/cobrancas/${nossoNumero}`)
            return response.data
        } catch (error: any) {
            logger.error({ error: error.response?.data || error.message, nossoNumero }, 'Banco Inter Get Boleto Status Failed')
            throw error
        }
    }

    /**
     * Get Boleto PDF (Base64)
     */
    async getBoletoPdf(nossoNumero: string) {
        try {
            const client = await this.getClient()
            try {
                const response = await client.get(`/cobrancas/${nossoNumero}/pdf`)
                if (response.data?.pdf) {
                    return response.data.pdf
                }
            } catch (firstErr) {
                // Se o boleto acabou de ser emitido, o PDF no Banco Inter pode levar 1-2s adicionais para ficar disponível
                await new Promise(resolve => setTimeout(resolve, 1500))
            }
            const retryResponse = await client.get(`/cobrancas/${nossoNumero}/pdf`)
            return retryResponse.data?.pdf
        } catch (error: any) {
            logger.error({ error: error.response?.data || error.message, nossoNumero }, 'Banco Inter Get Boleto PDF Failed')
            throw error
        }
    }
}

export const bancoInterService = new BancoInterService()
