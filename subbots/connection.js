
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

const PAIRING_TIMEOUT = 180000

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
        throw new Error('Este número ya está conectado o pendiente.')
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
    let authState = null
    let connected = false
    let stopped = false
    let settled = false
    let reconnecting = false
    let reconnectTimer = null
    let timeout = null

    let resolveResult
    let rejectResult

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

        const oldSocket = socket
        socket = null

        bot.socket = null
        bot.status = 'disconnected'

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

    function scheduleReconnect() {
        if (stopped || reconnecting) return

        reconnecting = true

        reconnectTimer = setTimeout(async () => {
            reconnectTimer = null

            if (stopped) return

            try {
                await createSocket()
            } catch (error) {
                console.error(
                    `[VIP BOT] Error reconectando ${id}:`,
                    error
                )

                reconnecting = false
                scheduleReconnect()
            }
        }, 3000)
    }

    async function createSocket() {
        if (stopped) return null

        const { state, saveCreds } =
            await useMultiFileAuthState(sessionPath)

        authState = state

        const { version } =
            await fetchLatestBaileysVersion()

        if (stopped) return null

        console.log(
            `[VIP BOT SUB ${id}] WhatsApp Web: ${version.join('.')}`
        )

        const newSocket = makeWASocket({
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

        socket = newSocket
        bot.socket = newSocket
        bot.status = state.creds.registered
            ? 'reconnecting'
            : 'connecting'

        onSocket(newSocket, id)

        newSocket.ev.on('creds.update', async update => {
            await saveCreds(update)
        })

        newSocket.ev.on('connection.update', async ({
            connection,
            lastDisconnect
        }) => {
            if (stopped || socket !== newSocket) return

            if (connection) {
                console.log(
                    `[VIP BOT SUB ${id}] Estado: ${connection}`
                )
            }

            if (connection === 'open') {
                connected = true
                reconnecting = false

                clearTimeout(timeout)

                bot.status = 'connected'
                bot.socket = newSocket
                bot.code = null

                pendingBots.delete(id)
                subBots.set(id, bot)

                resolveOnce({
                    id,
                    code: null,
                    status: 'connected',
                    socket: newSocket
                })

                console.log(
                    `[VIP BOT] Sub bot conectado: ${id}`
                )
            }

            if (connection === 'close') {
                const reason =
                    lastDisconnect?.error?.output?.statusCode

                console.log(
                    `[VIP BOT SUB ${id}] Cierre: ${reason ?? 'desconocido'}`
                )

                bot.socket = null

                if (reason === DisconnectReason.loggedOut) {
                    rejectOnce(
                        new Error('La sesión fue cerrada desde WhatsApp.')
                    )

                    await cleanup(true)
                    return
                }

                // 515 puede ser el reinicio requerido
                // después de completar la vinculación.
                if (state.creds.registered || connected) {
                    bot.status = 'reconnecting'
                    scheduleReconnect()
                    return
                }

                // No borrar inmediatamente por un 408.
                bot.status = 'waiting'

                console.log(
                    `[VIP BOT] Vinculación pendiente: ${id}`
                )
            }
        })

        reconnecting = false

        return newSocket
    }

    timeout = setTimeout(async () => {
        if (connected || stopped) return

        if (authState?.creds?.registered) {
            console.log(
                `[VIP BOT] Sesión registrada; esperando reconexión: ${id}`
            )

            scheduleReconnect()
            return
        }

        rejectOnce(
            new Error('Tiempo agotado. No se completó la vinculación.')
        )

        await cleanup(true)
    }, PAIRING_TIMEOUT)

    try {
        const currentSocket = await createSocket()

        if (!currentSocket || stopped) {
            throw new Error('No se pudo iniciar el sub bot.')
        }

        if (authState.creds.registered) {
            throw new Error(
                'Esta sesión ya está registrada. No se generará otro código.'
            )
        }

        await sleep(3000)

        if (stopped || socket !== currentSocket) {
            throw new Error('La conexión cambió antes de solicitar el código.')
        }

        console.log(
            `[VIP BOT SUB ${id}] Solicitando código...`
        )

        const code =
            await currentSocket.requestPairingCode(id)

        if (stopped) {
            throw new Error('La vinculación fue cancelada.')
        }

        bot.code = code
        bot.status = 'waiting'

        console.log(
            `[VIP BOT SUB ${id}] Código confirmado por la solicitud.`
        )

        console.log(
            `[VIP BOT SUB ${id}] Longitud: ${String(code).length}`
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
