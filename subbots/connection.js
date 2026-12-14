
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

const sleep = ms =>
    new Promise(resolve => setTimeout(resolve, ms))

export const subBots = new Map()

// Intentos de vinculación pendientes
const pendingBots = new Map()

// Conectar sub bot
export async function connectSubBot(phone, onSocket = () => {}) {
    const id = String(phone).replace(/\D/g, '')

    if (!/^\d{8,15}$/.test(id)) {
        throw new Error('Número telefónico inválido.')
    }

    if (subBots.has(id)) {
        throw new Error('Este número ya está conectado como sub bot.')
    }

    if (pendingBots.has(id)) {
        throw new Error('Ya existe un intento de vinculación pendiente para este número.')
    }

    fs.mkdirSync(SESSION_DIR, { recursive: true })

    const sessionPath = path.join(SESSION_DIR, id)

    fs.mkdirSync(sessionPath, { recursive: true })

    let sock = null
    let reconnectTimer = null
    let reconnecting = false
    let discarding = false
    let everConnected = false

    const bot = {
        id,
        status: 'pending',
        socket: null,
        code: null,
        createdAt: Date.now()
    }

    pendingBots.set(id, bot)

    // Limpiar intento fallido
    async function cleanup() {
        if (discarding) return

        discarding = true

        if (reconnectTimer) {
            clearTimeout(reconnectTimer)
            reconnectTimer = null
        }

        pendingBots.delete(id)
        subBots.delete(id)

        bot.status = 'error'
        bot.socket = null

        if (sock) {
            try {
                sock.end()
            } catch {}
        }

        try {
            await fs.promises.rm(sessionPath, {
                recursive: true,
                force: true
            })

            console.log(`Intento de vinculación eliminado: ${id}`)
        } catch (error) {
            console.error('Error limpiando sesión:', error.message)
        }
    }

    // Reconectar solamente bots que ya se vincularon
    function reconnect() {
        if (reconnecting || discarding) return

        reconnecting = true
        bot.status = 'reconnecting'

        reconnectTimer = setTimeout(async () => {
            reconnectTimer = null

            try {
                await createSocket()
            } catch (error) {
                console.error(
                    `Error reconectando ${id}:`,
                    error.message
                )

                reconnecting = false
                reconnect()
            }
        }, 5000)
    }

    // Crear socket
    async function createSocket() {
        const { state, saveCreds } =
            await useMultiFileAuthState(sessionPath)

        const { version } =
            await fetchLatestBaileysVersion()

        if (discarding) {
            throw new Error('Conexión cancelada.')
        }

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
            browser: ['VIP BOT SUB', 'Chrome', '1.0.0'],
            markOnlineOnConnect: true,
            syncFullHistory: false
        })

        sock = newSocket
        bot.socket = newSocket

        try {
            onSocket(newSocket, id)
        } catch (error) {
            console.error(
                `Error registrando socket ${id}:`,
                error.message
            )
        }

        newSocket.ev.on('creds.update', saveCreds)

        newSocket.ev.on('connection.update', async ({
            connection,
            lastDisconnect
        }) => {
            if (discarding) return

            if (connection === 'connecting') {
                bot.status = everConnected
                    ? 'reconnecting'
                    : 'pending'
            }

            if (connection === 'open') {
                everConnected = true
                reconnecting = false

                bot.status = 'connected'
                bot.code = null

                pendingBots.delete(id)
                subBots.set(id, bot)

                console.log(`Sub bot conectado: ${id}`)
            }

            if (connection === 'close') {
                const reason =
                    lastDisconnect?.error?.output?.statusCode

                if (bot.socket === newSocket) {
                    bot.socket = null
                    sock = null
                }

                console.log(
                    `Sub bot desconectado: ${id} | Código: ${reason ?? 'desconocido'}`
                )

                // Si nunca se vinculó, limpiar el intento
                if (!everConnected) {
                    await cleanup()
                    return
                }

                // Sesión cerrada desde WhatsApp
                if (reason === DisconnectReason.loggedOut) {
                    discarding = true
                    bot.status = 'loggedOut'

                    if (reconnectTimer) {
                        clearTimeout(reconnectTimer)
                        reconnectTimer = null
                    }

                    subBots.delete(id)
                    pendingBots.delete(id)

                    await fs.promises.rm(sessionPath, {
                        recursive: true,
                        force: true
                    })

                    console.log(`Sesión desvinculada eliminada: ${id}`)
                    return
                }

                reconnect()
            }
        })

        return {
            socket: newSocket,
            state
        }
    }

    // Iniciar conexión
    try {
        const { socket, state } = await createSocket()

        // Si ya existe una sesión vinculada
        if (state.creds.registered) {
            return {
                id,
                code: null,
                status: bot.status,
                socket
            }
        }

        await sleep(3000)

        if (
            discarding ||
            sock !== socket ||
            !bot.socket
        ) {
            throw new Error(
                'La conexión se cerró antes de solicitar el código.'
            )
        }

        // Solicitar código de vinculación
        const code = await socket.requestPairingCode(id)

        if (discarding || sock !== socket) {
            throw new Error('El intento de vinculación se cerró.')
        }

        bot.code = code

        console.log(`Código generado para ${id}`)

        return {
            id,
            code,
            status: bot.status,
            socket
        }

    } catch (error) {
        await cleanup()
        throw error
    }
}

// Consultar sub bots conectados
export function getSubBots() {
    return [...subBots.values()].map(bot => ({
        id: bot.id,
        status: bot.status,
        createdAt: bot.createdAt
    }))
}

// Consultar un sub bot conectado
export function getSubBot(phone) {
    const id = String(phone).replace(/\D/g, '')
    const bot = subBots.get(id)

    if (!bot || bot.status !== 'connected') return null

    return {
        id: bot.id,
        status: bot.status,
        createdAt: bot.createdAt
    }
}
