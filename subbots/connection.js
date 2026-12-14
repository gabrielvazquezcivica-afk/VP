
import makeWASocket, {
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

const normalizePhone = phone =>
    String(phone || '').replace(/\D/g, '')

const sleep = ms =>
    new Promise(resolve => setTimeout(resolve, ms))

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
    let reconnecting = false
    let reconnectTimer = null
    let timeout = null
    let stopped = false
    let codeRequested = false

    let resolveResult
    let rejectResult
    let settled = false

    const resultPromise = new Promise((resolve, reject) => {
        resolveResult = resolve
        rejectResult = reject
    })

    function resolveOnce(result) {
        if (settled) return
        settled = true
        resolveResult(result)
    }

    function rejectOnce(error) {
        if (settled) return
        settled = true
        rejectResult(error)
    }

    async function cleanup(removeSession = false) {
        if (stopped) return

        stopped = true

        clearTimeout(timeout)
        clearTimeout(reconnectTimer)

        pendingBots.delete(id)
        subBots.delete(id)

        bot.socket = null
        bot.status = 'disconnected'

        const oldSocket = socket
        socket = null

        if (oldSocket) {
            try {
                oldSocket.end()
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
        if (stopped) return null

        const { state, saveCreds } =
            await useMultiFileAuthState(sessionPath)

        const { version } =
            await fetchLatestBaileysVersion()

        if (stopped) return null

        socket = makeWASocket({
            version,
            logger,
            auth: {
                creds: state.creds,
                keys: makeCacheableSignalKeyStore(
                    state.keys,
                    logger
                )
            },
            printQRInTerminal: false,
            markOnlineOnConnect: true,
            syncFullHistory: false
        })

        const currentSocket = socket

        bot.socket = currentSocket
        bot.status = connected ? 'reconnecting' : 'connecting'

        onSocket(currentSocket, id)

        currentSocket.ev.on('creds.update', saveCreds)

        currentSocket.ev.on('connection.update', async ({
            connection,
            lastDisconnect
        }) => {
            if (stopped || socket !== currentSocket) return

            if (connection) {
                console.log(
                    `[VIP BOT SUB ${id}] Estado: ${connection}`
                )
            }

            // CONECTADO
            if (connection === 'open') {
                connected = true
                reconnecting = false

                clearTimeout(timeout)

                bot.status = 'connected'
                bot.socket = currentSocket
                bot.code = null

                pendingBots.delete(id)
                subBots.set(id, bot)

                resolveOnce({
                    id,
                    code: null,
                    status: 'connected',
                    socket: currentSocket
                })

                console.log(`[VIP BOT] Sub bot conectado: ${id}`)
            }

            // DESCONECTADO
            if (connection === 'close') {
                const reason =
                    lastDisconnect?.error?.output?.statusCode

                console.log(
                    `[VIP BOT SUB ${id}] Conexión cerrada. Código: ${reason ?? 'desconocido'}`
                )

                bot.socket = null

                // Sesión cerrada desde WhatsApp
                if (reason === DisconnectReason.loggedOut) {
                    rejectOnce(
                        new Error('La sesión fue cerrada desde WhatsApp.')
                    )

                    await cleanup(true)
                    return
                }

                // Si ya estaba conectado, reconectar.
                if (connected) {
                    bot.status = 'reconnecting'

                    if (!reconnecting) {
                        reconnecting = true

                        reconnectTimer = setTimeout(async () => {
                            reconnectTimer = null
                            reconnecting = false

                            try {
                                await createSocket()
                            } catch (error) {
                                console.error(
                                    `[VIP BOT] Error reconectando ${id}:`,
                                    error
                                )
                            }
                        }, 3000)
                    }

                    return
                }

                // Durante la vinculación no eliminar inmediatamente
                // la sesión por un cierre temporal.
                bot.status = 'waiting'

                console.log(
                    `[VIP BOT] Esperando reconexión de vinculación: ${id}`
                )

                if (!reconnecting) {
                    reconnecting = true

                    reconnectTimer = setTimeout(async () => {
                        reconnectTimer = null
                        reconnecting = false

                        try {
                            await createSocket()
                        } catch (error) {
                            console.error(
                                `[VIP BOT] Error reconectando vinculación ${id}:`,
                                error
                            )
                        }
                    }, 3000)
                }
            }
        })

        return currentSocket
    }

    // Tiempo máximo para completar la vinculación.
    timeout = setTimeout(async () => {
        if (connected || stopped) return

        rejectOnce(
            new Error('Tiempo agotado. La cuenta no fue vinculada.')
        )

        await cleanup(true)
    }, 180000)

    try {
        // MISMO PROCEDIMIENTO QUE EL PRINCIPAL
        const currentSocket = await createSocket()

        if (!currentSocket || stopped) {
            throw new Error('No se pudo iniciar el sub bot.')
        }

        const { state } = await useMultiFileAuthState(sessionPath)

        if (state.creds.registered) {
            throw new Error(
                'Esta sesión ya está registrada. No se solicitará otro código.'
            )
        }

        console.log(
            `[VIP BOT] Solicitando código para: ${id}`
        )

        await sleep(3000)

        if (stopped || socket !== currentSocket) {
            throw new Error('La conexión cambió antes de solicitar el código.')
        }

        const code = await currentSocket.requestPairingCode(id)

        bot.code = code
        bot.status = 'waiting'

        console.log(
            `[VIP BOT] Código generado para: ${id}`
        )

        resolveOnce({
            id,
            code,
            status: 'waiting',
            socket: currentSocket
        })

        return await resultPromise

    } catch (error) {
        if (!connected) {
            rejectOnce(error)
            await cleanup(false)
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
