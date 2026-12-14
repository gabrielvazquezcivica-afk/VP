
import makeWASocket, {
    Browsers,
    useMultiFileAuthState,
    DisconnectReason,
    fetchLatestBaileysVersion,
    makeCacheableSignalKeyStore
} from '@whiskeysockets/baileys'

import pino from 'pino'
import fs from 'node:fs'
import path from 'node:path'

const logger = pino({ level: 'silent' })

const SESSION_DIR = path.resolve('./sessions/subs')

export const subBots = new Map()

const pendingBots = new Map()

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

export async function connectSubBot(phone, onSocket = () => {}) {
    const id = String(phone).replace(/\D/g, '')

    if (id.length < 8 || id.length > 15) {
        throw new Error('Número de teléfono inválido')
    }

    if (subBots.has(id) || pendingBots.has(id)) {
        throw new Error('Este número ya está conectado o intentando conectarse')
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
    let reconnectTimer = null
    let reconnecting = false
    let everConnected = false
    let closing = false
    let codeRequested = false
    let resolveCode
    let rejectCode

    const codePromise = new Promise((resolve, reject) => {
        resolveCode = resolve
        rejectCode = reject
    })

    const codeTimeout = setTimeout(() => {
        if (!codeRequested && !everConnected) {
            rejectCode(new Error('No se recibió el evento de vinculación'))
        }
    }, 60000)

    const finishCode = code => {
        clearTimeout(codeTimeout)
        resolveCode(code)
    }

    const failCode = error => {
        clearTimeout(codeTimeout)
        rejectCode(error)
    }

    async function createSocket() {
        const { state, saveCreds } = await useMultiFileAuthState(sessionPath)
        const { version } = await fetchLatestBaileysVersion()

        if (closing) return

        const newSocket = makeWASocket({
            version,
            logger,
            auth: {
                creds: state.creds,
                keys: makeCacheableSignalKeyStore(state.keys, logger)
            },
            printQRInTerminal: false,
            browser: Browsers.windows('Chrome'),
            markOnlineOnConnect: true,
            syncFullHistory: false,
            keepAliveIntervalMs: 30000
        })

        socket = newSocket
        bot.socket = newSocket
        bot.status = 'connecting'

        onSocket(newSocket, id)

        newSocket.ev.on('creds.update', saveCreds)

        newSocket.ev.on('connection.update', async ({ connection, lastDisconnect, qr }) => {
            if (closing) return

            if (connection === 'connecting') {
                bot.status = 'connecting'
            }

            if (connection === 'open') {
                everConnected = true
                reconnecting = false

                bot.status = 'connected'
                bot.socket = newSocket
                bot.code = null

                pendingBots.delete(id)
                subBots.set(id, bot)

                finishCode(null)

                console.log(`[VIP BOT] Sub bot conectado: ${id}`)
            }

            // Solicitar el código cuando Baileys emita el QR
            if (qr && !state.creds.registered && !codeRequested) {
                codeRequested = true

                try {
                    const code = await newSocket.requestPairingCode(id)

                    bot.code = code
                    finishCode(code)

                    console.log(`[VIP BOT] Código de vinculación generado para: ${id}`)
                } catch (error) {
                    failCode(error)
                    console.error(`[VIP BOT] Error solicitando código:`, error)
                }
            }

            if (connection === 'close') {
                const reason = lastDisconnect?.error?.output?.statusCode

                if (bot.socket === newSocket) {
                    bot.socket = null
                }

                if (socket === newSocket) {
                    socket = null
                }

                if (reason === DisconnectReason.loggedOut) {
                    closing = true
                    bot.status = 'loggedOut'

                    pendingBots.delete(id)
                    subBots.delete(id)

                    failCode(new Error('La sesión fue desvinculada'))

                    fs.rmSync(sessionPath, {
                        recursive: true,
                        force: true
                    })

                    console.log(`[VIP BOT] Sesión desvinculada: ${id}`)
                    return
                }

                // Si todavía no se vinculó, informar el error sin borrar la sesión
                if (!everConnected) {
                    bot.status = 'error'
                    pendingBots.delete(id)
                    failCode(new Error(`Conexión cerrada antes de vincular. Código: ${reason || 'desconocido'}`))
                    return
                }

                bot.status = 'reconnecting'

                if (!reconnecting) {
                    reconnecting = true

                    clearTimeout(reconnectTimer)

                    reconnectTimer = setTimeout(async () => {
                        try {
                            if (!closing) await createSocket()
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

    try {
        await createSocket()

        // Si ya tenía una sesión registrada, no necesita código
        if (socket?.user) {
            finishCode(null)
        }

        const code = await codePromise

        return {
            id,
            code,
            status: bot.status,
            socket
        }

    } catch (error) {
        closing = true
        clearTimeout(codeTimeout)
        clearTimeout(reconnectTimer)

        pendingBots.delete(id)

        if (!everConnected) {
            bot.status = 'error'
        }

        if (socket) {
            try {
                socket.end(error)
            } catch {}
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
    const id = String(phone).replace(/\D/g, '')
    return subBots.get(id) || null
}
