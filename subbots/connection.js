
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
const PAIRING_TIMEOUT = 60000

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
        throw new Error(
            'Este número ya está conectado o tiene una vinculación pendiente.'
        )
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
    let settled = false
    let stopped = false
    let reconnecting = false
    let codeRequested = false

    let timeout = null
    let reconnectTimer = null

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

        bot.status = 'disconnected'
        bot.socket = null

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
        bot.status = connected ? 'reconnecting' : 'connecting'

        onSocket(newSocket, id)

        newSocket.ev.on('creds.update', saveCreds)

        newSocket.ev.on('connection.update', async ({
            connection,
            lastDisconnect
        }) => {
            if (stopped || socket !== newSocket) return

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

                bot.socket = null

                if (reason === DisconnectReason.loggedOut) {
                    rejectOnce(
                        new Error('La sesión fue desvinculada.')
                    )

                    await cleanup(true)
                    return
                }

                // Si todavía no se vinculó, cancelar la sesión.
                if (!connected) {
                    rejectOnce(
                        new Error(
                            `No se pudo vincular. Código: ${reason || 'desconocido'}`
                        )
                    )

                    await cleanup(true)
                    return
                }

                // Si ya estaba conectado, intentar reconectar.
                bot.status = 'reconnecting'

                if (!reconnecting) {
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
                        }
                    }, 3000)
                }
            }
        })

        return {
            socket: newSocket,
            registered: state.creds.registered
        }
    }

    // El temporizador permanece activo incluso después
    // de entregar el código. Se cancela al conectar.
    timeout = setTimeout(async () => {
        if (connected || stopped) return

        rejectOnce(
            new Error(
                'Tiempo agotado. La cuenta no fue vinculada en 60 segundos.'
            )
        )

        await cleanup(true)
    }, PAIRING_TIMEOUT)

    try {
        const connection = await createSocket()

        if (!connection || stopped) {
            throw new Error('No se pudo iniciar la conexión.')
        }

        // Evitar borrar una sesión que ya estaba registrada.
        if (connection.registered) {
            throw new Error(
                'Este número ya tiene una sesión registrada. No se generará otro código.'
            )
        }

        // Mismo proceso que utiliza la conexión principal.
        await sleep(3000)

        if (stopped || connected || socket !== connection.socket) {
            return await resultPromise
        }

        if (codeRequested) {
            throw new Error('El código ya fue solicitado.')
        }

        codeRequested = true

        const code = await connection.socket.requestPairingCode(id)

        if (stopped || connected || socket !== connection.socket) {
            return await resultPromise
        }

        bot.code = code
        bot.status = 'waiting'

        console.log(
            `[VIP BOT] Código generado para: ${id}`
        )

        resolveOnce({
            id,
            code,
            status: 'waiting',
            socket: connection.socket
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
