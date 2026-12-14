
import makeWASocket, {
    useMultiFileAuthState,
    fetchLatestBaileysVersion,
    makeCacheableSignalKeyStore,
    DisconnectReason,
    Browsers
} from '@whiskeysockets/baileys'

import pino from 'pino'
import fs from 'node:fs'
import path from 'node:path'

const logger = pino({ level: 'silent' })

const SESSION_DIR = path.resolve('./sessions/subs')
const PAIRING_TIMEOUT = 180000
const RECONNECT_DELAY = 3000
const MAX_RECONNECT_ATTEMPTS = 10

globalThis.subBots ||= new Map()
globalThis.pendingBots ||= new Map()

const subBots = globalThis.subBots
const pendingBots = globalThis.pendingBots

const normalizePhone = phone =>
    String(phone || '').replace(/\D/g, '')

const sleep = ms =>
    new Promise(resolve => setTimeout(resolve, ms))

function getSessionPath(id) {
    return path.join(SESSION_DIR, id)
}

function removeSession(id) {
    try {
        fs.rmSync(getSessionPath(id), {
            recursive: true,
            force: true
        })

        console.log(`[VIP BOT] Sesión eliminada: ${id}`)
    } catch (error) {
        console.error('[VIP BOT] Error eliminando sesión:', error)
    }
}

function getDisconnectCode(lastDisconnect) {
    return lastDisconnect?.error?.output?.statusCode
}

function createSocket(state, version) {
    return makeWASocket({
        version,
        logger,
        printQRInTerminal: false,
        browser: Browsers.windows('Chrome'),
        auth: {
            creds: state.creds,
            keys: makeCacheableSignalKeyStore(state.keys, logger)
        },
        syncFullHistory: false,
        markOnlineOnConnect: true,
        keepAliveIntervalMs: 30000
    })
}

export function getSubBots() {
    return [...subBots.values()]
}

export function getSubBot(phone) {
    return subBots.get(normalizePhone(phone)) || null
}

export function getPendingBots() {
    return [...pendingBots.values()]
}

export function isSubBotPending(phone) {
    return pendingBots.has(normalizePhone(phone))
}

/*
 * RESTAURAR SUBBOTS AL INICIAR VIP BOT
 */

export async function restoreSubBots(onSocket) {
    fs.mkdirSync(SESSION_DIR, { recursive: true })

    const folders = fs.readdirSync(SESSION_DIR, {
        withFileTypes: true
    }).filter(entry => entry.isDirectory())

    const { version } = await fetchLatestBaileysVersion()

    console.log(`[VIP BOT] Revisando ${folders.length} sesiones de subbots...`)

    for (const folder of folders) {
        const id = normalizePhone(folder.name)
        const sessionPath = getSessionPath(id)

        if (!/^\d{8,15}$/.test(id)) continue
        if (subBots.has(id) || pendingBots.has(id)) continue

        try {
            const { state } = await useMultiFileAuthState(sessionPath)

            if (!state.creds.registered) {
                console.log(`[VIP BOT] Sesión sin vincular: ${id}`)
                continue
            }

            const bot = {
                id,
                status: 'reconnecting',
                socket: null,
                user: null,
                createdAt: Date.now(),
                reconnecting: false,
                stopped: false,
                reconnectAttempts: 0
            }

            subBots.set(id, bot)

            let currentSocket = null

            async function connect() {
                if (bot.stopped || bot.reconnecting) return

                bot.reconnecting = true
                bot.status = 'reconnecting'

                try {
                    const {
                        state: freshState,
                        saveCreds
                    } = await useMultiFileAuthState(sessionPath)

                    if (!freshState.creds.registered) {
                        bot.stopped = true
                        bot.status = 'disconnected'
                        subBots.delete(id)
                        return
                    }

                    const sock = createSocket(freshState, version)

                    currentSocket = sock
                    bot.socket = sock

                    onSocket?.(sock, id)

                    sock.ev.on('creds.update', saveCreds)

                    sock.ev.on('connection.update', async update => {
                        if (bot.stopped || currentSocket !== sock) return

                        const { connection, lastDisconnect } = update

                        if (connection === 'open') {
                            bot.status = 'connected'
                            bot.user = sock.user
                            bot.reconnecting = false
                            bot.reconnectAttempts = 0

                            console.log(`[VIP BOT] Subbot restaurado: ${id}`)
                            return
                        }

                        if (connection === 'close') {
                            const reason = getDisconnectCode(lastDisconnect)

                            console.log(
                                `[VIP BOT SUB ${id}] Desconectado: ${reason ?? 'desconocido'}`
                            )

                            if (reason === DisconnectReason.loggedOut) {
                                bot.stopped = true
                                bot.status = 'disconnected'
                                subBots.delete(id)
                                removeSession(id)
                                return
                            }

                            bot.reconnecting = false
                            bot.status = 'reconnecting'
                            bot.reconnectAttempts++

                            if (bot.reconnectAttempts > MAX_RECONNECT_ATTEMPTS) {
                                console.error(
                                    `[VIP BOT] Se agotaron los intentos para ${id}.`
                                )
                                bot.status = 'disconnected'
                                subBots.delete(id)
                                return
                            }

                            setTimeout(() => {
                                if (!bot.stopped) connect()
                            }, RECONNECT_DELAY)
                        }
                    })

                } catch (error) {
                    bot.reconnecting = false
                    bot.reconnectAttempts++

                    console.error(
                        `[VIP BOT SUB ${id}] Error reconectando:`,
                        error.message
                    )

                    if (bot.reconnectAttempts > MAX_RECONNECT_ATTEMPTS) {
                        bot.status = 'disconnected'
                        subBots.delete(id)
                        return
                    }

                    setTimeout(() => {
                        if (!bot.stopped) connect()
                    }, RECONNECT_DELAY)
                }
            }

            await connect()

        } catch (error) {
            console.error(
                `[VIP BOT] No se pudo restaurar ${id}:`,
                error.message
            )
        }
    }
}

/*
 * VINCULAR UN NUEVO SUBBOT
 */

export async function startSubBot(phone, onSocket) {
    const id = normalizePhone(phone)

    if (!/^\d{8,15}$/.test(id)) {
        throw new Error('Número telefónico inválido.')
    }

    if (subBots.has(id) || pendingBots.has(id)) {
        throw new Error('Este número ya está conectado o vinculándose.')
    }

    fs.mkdirSync(SESSION_DIR, { recursive: true })

    const sessionPath = getSessionPath(id)

    const { state, saveCreds } =
        await useMultiFileAuthState(sessionPath)

    if (state.creds.registered) {
        throw new Error('Este número ya tiene una sesión registrada.')
    }

    const { version } = await fetchLatestBaileysVersion()

    const bot = {
        id,
        status: 'connecting',
        socket: null,
        user: null,
        code: null,
        createdAt: Date.now(),
        reconnecting: false,
        stopped: false
    }

    pendingBots.set(id, bot)

    let socket = null
    let codeRequested = false
    let timer = null
    let settled = false
    let reconnectAttempts = 0

    let resolveCode
    let rejectCode

    const codePromise = new Promise((resolve, reject) => {
        resolveCode = resolve
        rejectCode = reject
    })

    function resolveOnce(value) {
        if (settled) return
        settled = true
        resolveCode(value)
    }

    function rejectOnce(error) {
        if (settled) return
        settled = true
        rejectCode(error)
    }

    function clearTimer() {
        if (timer) clearTimeout(timer)
        timer = null
    }

    async function cleanup(deleteFiles = false) {
        if (bot.stopped) return

        bot.stopped = true
        clearTimer()

        pendingBots.delete(id)
        subBots.delete(id)

        const oldSocket = socket
        socket = null
        bot.socket = null
        bot.status = 'disconnected'

        try {
            oldSocket?.end()
        } catch {}

        if (deleteFiles) {
            removeSession(id)
        }
    }

    async function fail(error, deleteFiles = true) {
        rejectOnce(error)
        await cleanup(deleteFiles)
    }

    function registerNewSocket(newSocket, newSaveCreds) {
        socket = newSocket
        bot.socket = newSocket

        onSocket?.(newSocket, id)

        newSocket.ev.on('creds.update', newSaveCreds)

        newSocket.ev.on('connection.update', async update => {
            if (bot.stopped || socket !== newSocket) return

            const { connection, lastDisconnect, qr } = update

            if (connection === 'open') {
                clearTimer()
                reconnectAttempts = 0

                bot.status = 'connected'
                bot.user = newSocket.user
                bot.socket = newSocket
                bot.reconnecting = false

                pendingBots.delete(id)
                subBots.set(id, bot)

                resolveOnce({
                    id,
                    code: bot.code,
                    socket: newSocket
                })

                console.log(`[VIP BOT] Subbot conectado: ${id}`)
                return
            }

            if (qr && !codeRequested && !state.creds.registered) {
                codeRequested = true

                try {
                    const rawCode = await newSocket.requestPairingCode(id)

                    if (bot.stopped || socket !== newSocket) return

                    bot.code =
                        String(rawCode).match(/.{1,4}/g)?.join('-') ||
                        rawCode

                    bot.status = 'waiting'

                    resolveOnce({
                        id,
                        code: bot.code,
                        socket: newSocket
                    })

                    console.log(`[VIP BOT] Código generado: ${id}`)
                } catch (error) {
                    await fail(
                        new Error(`No se pudo solicitar el código: ${error.message}`)
                    )
                }
            }

            if (connection === 'close') {
                const reason = getDisconnectCode(lastDisconnect)

                console.log(
                    `[VIP BOT SUB ${id}] Desconectado: ${reason ?? 'desconocido'}`
                )

                if (reason === DisconnectReason.restartRequired) {
                    if (bot.status === 'connected' || state.creds.registered) {
                        reconnect()
                    } else {
                        restartPendingSocket()
                    }
                    return
                }

                if (reason === DisconnectReason.loggedOut) {
                    await fail(
                        new Error('La sesión fue cerrada.'),
                        true
                    )
                    return
                }

                if (bot.status === 'connected' || state.creds.registered) {
                    reconnect()
                    return
                }

                await fail(
                    new Error(`La vinculación se cerró (${reason ?? 'desconocido'}).`)
                )
            }
        })
    }

    async function restartPendingSocket() {
        if (bot.stopped || bot.reconnecting) return

        bot.reconnecting = true
        bot.status = 'reconnecting'

        try {
            await sleep(RECONNECT_DELAY)

            if (bot.stopped) return

            const {
                state: freshState,
                saveCreds: freshSave
            } = await useMultiFileAuthState(sessionPath)

            const newSocket = createSocket(freshState, version)

            bot.reconnecting = false

            registerNewSocket(newSocket, freshSave)
        } catch (error) {
            bot.reconnecting = false
            await fail(error)
        }
    }

    async function reconnect() {
        if (bot.stopped || bot.reconnecting) return

        bot.reconnecting = true
        bot.status = 'reconnecting'

        reconnectAttempts++

        if (reconnectAttempts > MAX_RECONNECT_ATTEMPTS) {
            await fail(
                new Error('Se agotaron los intentos de reconexión.'),
                false
            )
            return
        }

        try {
            await sleep(RECONNECT_DELAY)

            if (bot.stopped) return

            const {
                state: freshState,
                saveCreds: freshSave
            } = await useMultiFileAuthState(sessionPath)

            const newSocket = createSocket(freshState, version)

            bot.reconnecting = false

            registerNewSocket(newSocket, freshSave)
        } catch (error) {
            bot.reconnecting = false
            console.error(`[VIP BOT SUB ${id}] Error reconectando:`, error)
            reconnect()
        }
    }

    timer = setTimeout(() => {
        if (bot.status === 'connected' || bot.stopped) return

        fail(
            new Error('Tiempo agotado. La sesión incompleta será eliminada.'),
            true
        )
    }, PAIRING_TIMEOUT)

    try {
        const initialSocket = createSocket(state, version)

        registerNewSocket(initialSocket, saveCreds)

        return await codePromise
    } catch (error) {
        await cleanup(true)
        throw error
    }
}

/*
 * DETENER SUBBOT
 */

export async function stopSubBot(phone, deleteFiles = false) {
    const id = normalizePhone(phone)

    const bot = subBots.get(id) || pendingBots.get(id)

    if (!bot) return false

    bot.stopped = true
    bot.status = 'disconnected'

    try {
        bot.socket?.end()
    } catch {}

    subBots.delete(id)
    pendingBots.delete(id)

    if (deleteFiles) {
        removeSession(id)
    }

    return true
}

export default {
    startSubBot,
    restoreSubBots,
    getSubBots,
    getSubBot,
    getPendingBots,
    isSubBotPending,
    stopSubBot
}
