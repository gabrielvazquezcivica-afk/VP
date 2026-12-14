
import makeWASocket, {
    useMultiFileAuthState,
    DisconnectReason,
    fetchLatestBaileysVersion,
    makeCacheableSignalKeyStore,
    Browsers
} from '@whiskeysockets/baileys'

import pino from 'pino'
import fs from 'node:fs'
import path from 'node:path'

const logger = pino({ level: 'silent' })
const SESSION_DIR = path.resolve('./sessions/subs')

export const subBots = new Map()
const pendingBots = new Map()

const normalizePhone = phone =>
    String(phone || '').replace(/\D/g, '')

export async function connectSubBot(phone, onSocket = () => {}) {
    const id = normalizePhone(phone)

    if (id.length < 8 || id.length > 15) {
        throw new Error('Número de teléfono inválido.')
    }

    if (subBots.has(id) || pendingBots.has(id)) {
        throw new Error('Este número ya está conectado o tiene una vinculación pendiente.')
    }

    fs.mkdirSync(SESSION_DIR, { recursive: true })

    const sessionPath = path.join(SESSION_DIR, id)

    const bot = {
        id,
        status: 'connecting',
        socket: null,
        code: null,
        createdAt: Date.now()
    }

    pendingBots.set(id, bot)

    let socket = null
    let connected = false
    let finished = false
    let reconnecting = false
    let reconnectTimer = null
    let timeout = null
    let codeRequested = false

    let resolveResult
    let rejectResult

    const resultPromise = new Promise((resolve, reject) => {
        resolveResult = resolve
        rejectResult = reject
    })

    const finish = (error, result) => {
        if (finished) return

        finished = true
        clearTimeout(timeout)

        if (error) rejectResult(error)
        else resolveResult(result)
    }

    const cleanup = async (removeSession = false) => {
        clearTimeout(timeout)
        clearTimeout(reconnectTimer)

        pendingBots.delete(id)
        subBots.delete(id)

        bot.socket = null

        if (socket) {
            try {
                socket.end()
            } catch {}
        }

        if (removeSession) {
            fs.rmSync(sessionPath, {
                recursive: true,
                force: true
            })

            console.log(`[VIP BOT] Sesión eliminada: ${id}`)
        }
    }

    async function createSocket() {
        const { state, saveCreds } = await useMultiFileAuthState(sessionPath)
        const { version } = await fetchLatestBaileysVersion()

        if (finished && !connected) return

        if (state.creds.registered && !connected) {
            throw new Error('La sesión ya aparece registrada. Se eliminará para iniciar una vinculación nueva.')
        }

        const newSocket = makeWASocket({
            version,
            logger,
            auth: {
                creds: state.creds,
                keys: makeCacheableSignalKeyStore(state.keys, logger)
            },
            browser: Browsers.windows('Chrome'),
            printQRInTerminal: false,
            markOnlineOnConnect: true,
            syncFullHistory: false,
            keepAliveIntervalMs: 30000
        })

        socket = newSocket
        bot.socket = newSocket
        bot.status = connected ? 'reconnecting' : 'connecting'

        onSocket(newSocket, id)

        newSocket.ev.on('creds.update', saveCreds)

        newSocket.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
            if (connection === 'open') {
                connected = true
                reconnecting = false

                clearTimeout(timeout)

                bot.status = 'connected'
                bot.socket = newSocket
                bot.code = null

                pendingBots.delete(id)
                subBots.set(id, bot)

                finish(null, {
                    id,
                    code: null,
                    status: 'connected',
                    socket: newSocket
                })

                console.log(`[VIP BOT] Sub bot conectado: ${id}`)
            }

            if (qr && !state.creds.registered && !codeRequested && !connected) {
                codeRequested = true

                try {
                    await new Promise(resolve => setTimeout(resolve, 1500))

                    if (socket !== newSocket || connected) return

                    const code = await newSocket.requestPairingCode(id)

                    bot.code = code

                    finish(null, {
                        id,
                        code,
                        status: 'waiting',
                        socket: newSocket
                    })

                    console.log(`[VIP BOT] Código generado para: ${id}`)
                } catch (error) {
                    finish(error)
                    await cleanup(true)
                }
            }

            if (connection === 'close') {
                const reason = lastDisconnect?.error?.output?.statusCode

                if (reason === DisconnectReason.loggedOut) {
                    await cleanup(true)
                    finish(new Error('La sesión fue desvinculada.'))
                    return
                }

                if (!connected) {
                    finish(new Error(`No se pudo vincular. Código: ${reason || 'desconocido'}`))
                    await cleanup(true)
                    return
                }

                bot.status = 'reconnecting'
                bot.socket = null

                if (!reconnecting) {
                    reconnecting = true

                    reconnectTimer = setTimeout(async () => {
                        try {
                            await createSocket()
                        } catch (error) {
                            console.error(`[VIP BOT] Error reconectando ${id}:`, error)
                            reconnecting = false
                        }
                    }, 3000)
                }
            }
        })

        return newSocket
    }

    timeout = setTimeout(async () => {
        if (!connected) {
            finish(new Error('Tiempo agotado. La sesión no fue vinculada.'))
            await cleanup(true)
        }
    }, 60000)

    try {
        await createSocket()
        return await resultPromise

    } catch (error) {
        if (!connected) {
            finish(error)
            await cleanup(true)
        }

        throw error
    }
}

export function getSubBots() {
    return [...subBots.values()].map(bot => ({
        id: bot.id,
        status: bot.status,
        createdAt: bot.createdAt
    }))
}

export function getSubBot(phone) {
    return subBots.get(normalizePhone(phone)) || null
}
