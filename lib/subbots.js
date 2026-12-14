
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

globalThis.subBots ||= new Map()
globalThis.pendingBots ||= new Map()

const subBots = globalThis.subBots
const pendingBots = globalThis.pendingBots

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

const normalizePhone = phone =>
    String(phone || '').replace(/\D/g, '')

function getSessionPath(id) {
    return path.join(SESSION_DIR, id)
}

function removeSession(id) {
    const sessionPath = getSessionPath(id)

    try {
        fs.rmSync(sessionPath, {
            recursive: true,
            force: true
        })

        console.log(`[VIP BOT] Sesión eliminada: ${id}`)
    } catch (error) {
        console.error(`[VIP BOT] Error eliminando sesión ${id}:`, error)
    }
}

function getDisconnectCode(lastDisconnect) {
    return lastDisconnect?.error?.output?.statusCode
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
    let resolveCode
    let rejectCode

    const codePromise = new Promise((resolve, reject) => {
        resolveCode = resolve
        rejectCode = reject
    })

    function finishPending(error, deleteFiles = false) {
        if (bot.stopped) return

        bot.stopped = true
        clearTimeout(timer)

        pendingBots.delete(id)
        subBots.delete(id)

        const oldSocket = socket
        socket = null
        bot.socket = null
        bot.status = 'disconnected'

        try {
            oldSocket?.end()
        } catch {}

        if (deleteFiles) removeSession(id)

        if (error) rejectCode(error)
    }

    async function reconnect() {
        if (bot.stopped || bot.reconnecting) return

        bot.reconnecting = true
        bot.status = 'reconnecting'

        await sleep(3000)

        if (bot.stopped) return

        try {
            const { state: newState, saveCreds: saveNewCreds } =
                await useMultiFileAuthState(sessionPath)

            socket = makeWASocket({
                version,
                logger,
                printQRInTerminal: false,
                browser: Browsers.windows('Chrome'),
                auth: {
                    creds: newState.creds,
                    keys: makeCacheableSignalKeyStore(
                        newState.keys,
                        logger
                    )
                },
                syncFullHistory: false,
                markOnlineOnConnect: true,
                keepAliveIntervalMs: 30000
            })

            bot.socket = socket

            onSocket?.(socket, id)

            socket.ev.on('creds.update', saveNewCreds)

            socket.ev.on('connection.update', async update => {
                if (bot.stopped) return

                const { connection, lastDisconnect } = update

                if (connection === 'open') {
                    bot.status = 'connected'
                    bot.user = socket.user
                    bot.reconnecting = false

                    console.log(`[VIP BOT SUB ${id}] Reconectado.`)
                }

                if (connection === 'close') {
                    const reason = getDisconnectCode(lastDisconnect)

                    if (reason === DisconnectReason.loggedOut) {
                        bot.stopped = true
                        subBots.delete(id)
                        removeSession(id)
                        return
                    }

                    bot.reconnecting = false
                    reconnect()
                }
            })
        } catch (error) {
            bot.reconnecting = false
            console.error(`[VIP BOT SUB ${id}] Error reconectando:`, error)
            reconnect()
        }
    }

    try {
        socket = makeWASocket({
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

        bot.socket = socket

        onSocket?.(socket, id)

        socket.ev.on('creds.update', saveCreds)

        timer = setTimeout(() => {
            if (bot.status === 'connected' || bot.stopped) return

            finishPending(
                new Error('Tiempo agotado. La sesión incompleta será eliminada.'),
                true
            )
        }, 180000)

        socket.ev.on('connection.update', async update => {
            if (bot.stopped) return

            const { connection, lastDisconnect, qr } = update

            if (connection === 'open') {
                clearTimeout(timer)

                bot.status = 'connected'
                bot.user = socket.user

                pendingBots.delete(id)
                subBots.set(id, bot)

                bot.reconnecting = false

                resolveCode({
                    id,
                    code: bot.code,
                    socket
                })

                console.log(`[VIP BOT] Subbot conectado: ${id}`)
                return
            }

            if (qr && !codeRequested && !state.creds.registered) {
                codeRequested = true

                try {
                    const code = await socket.requestPairingCode(id)

                    bot.code = String(code)
                        .match(/.{1,4}/g)
                        ?.join('-') || code

                    bot.status = 'waiting'

                    resolveCode({
                        id,
                        code: bot.code,
                        socket
                    })

                    console.log(`[VIP BOT] Código generado: ${id}`)
                } catch (error) {
                    finishPending(error, true)
                }
            }

            if (connection === 'close') {
                const reason = getDisconnectCode(lastDisconnect)

                console.log(
                    `[VIP BOT SUB ${id}] Desconectado. Código: ${reason ?? 'desconocido'}`
                )

                if (reason === DisconnectReason.restartRequired) {
                    // 515: Baileys necesita reiniciar el socket.
                    // Se conserva la sesión.
                    if (!bot.status || bot.status !== 'connected') {
                        bot.stopped = true
                        pendingBots.delete(id)

                        try {
                            socket?.end()
                        } catch {}

                        socket = null

                        const { state: freshState, saveCreds: freshSave } =
                            await useMultiFileAuthState(sessionPath)

                        bot.stopped = false
                        socket = makeWASocket({
                            version,
                            logger,
                            printQRInTerminal: false,
                            browser: Browsers.windows('Chrome'),
                            auth: {
                                creds: freshState.creds,
                                keys: makeCacheableSignalKeyStore(
                                    freshState.keys,
                                    logger
                                )
                            },
                            syncFullHistory: false,
                            markOnlineOnConnect: true,
                            keepAliveIntervalMs: 30000
                        })

                        bot.socket = socket
                        pendingBots.set(id, bot)
                        onSocket?.(socket, id)
                        socket.ev.on('creds.update', freshSave)

                        socket.ev.on('connection.update', async next => {
                            if (next.connection === 'open') {
                                clearTimeout(timer)
                                bot.status = 'connected'
                                bot.user = socket.user
                                pendingBots.delete(id)
                                subBots.set(id, bot)
                                resolveCode({ id, code: bot.code, socket })
                            }

                            if (next.connection === 'close') {
                                const nextReason = getDisconnectCode(next.lastDisconnect)
                                if (nextReason === DisconnectReason.loggedOut) {
                                    finishPending(
                                        new Error('La sesión fue cerrada.'),
                                        true
                                    )
                                }
                            }
                        })
                    } else {
                        reconnect()
                    }

                    return
                }

                if (reason === DisconnectReason.loggedOut) {
                    finishPending(
                        new Error('La sesión fue cerrada por WhatsApp.'),
                        true
                    )
                    return
                }

                if (bot.status === 'connected') {
                    reconnect()
                    return
                }

                finishPending(
                    new Error(`La vinculación falló (${reason ?? 'desconocido'}).`),
                    true
                )
            }
        })

        return await codePromise

    } catch (error) {
        finishPending(error, true)
        throw error
    }
}

export async function stopSubBot(phone, deleteFiles = false) {
    const id = normalizePhone(phone)

    const bot = subBots.get(id) || pendingBots.get(id)

    if (!bot) return false

    bot.stopped = true

    try {
        bot.socket?.end()
    } catch {}

    subBots.delete(id)
    pendingBots.delete(id)

    if (deleteFiles) removeSession(id)

    return true
}

export default {
    startSubBot,
    getSubBots,
    getSubBot,
    getPendingBots,
    isSubBotPending,
    stopSubBot
}
