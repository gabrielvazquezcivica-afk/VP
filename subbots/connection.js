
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

// Sub bots registrados
export const subBots = new Map()

// Conectar sub bot
export async function connectSubBot(phone, onSocket = () => {}) {
    const id = String(phone).replace(/\D/g, '')

    if (!/^\d{8,15}$/.test(id)) {
        throw new Error('Número telefónico inválido.')
    }

    if (subBots.has(id)) {
        throw new Error('Este número ya está registrado como sub bot.')
    }

    fs.mkdirSync(SESSION_DIR, { recursive: true })

    const sessionPath = path.join(SESSION_DIR, id)

    fs.mkdirSync(sessionPath, { recursive: true })

    let sock = null
    let reconnectTimer = null
    let reconnecting = false
    let discarding = false

    const bot = {
        id,
        status: 'connecting',
        socket: null,
        code: null,
        createdAt: Date.now()
    }

    subBots.set(id, bot)

    // Programar reconexión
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
        bot.status = 'connecting'

        try {
            onSocket(newSocket, id)
        } catch (error) {
            console.error(
                `Error registrando socket ${id}:`,
                error
            )
        }

        newSocket.ev.on('creds.update', saveCreds)

        newSocket.ev.on('connection.update', async ({
            connection,
            lastDisconnect
        }) => {
            if (discarding) return

            if (connection === 'connecting') {
                bot.status = 'connecting'
            }

            if (connection === 'open') {
                bot.status = 'connected'
                reconnecting = false
                bot.code = null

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

                if (reason === DisconnectReason.loggedOut) {
                    bot.status = 'loggedOut'
                    discarding = true

                    if (reconnectTimer) {
                        clearTimeout(reconnectTimer)
                        reconnectTimer = null
                    }

                    subBots.delete(id)

                    try {
                        await fs.promises.rm(sessionPath, {
                            recursive: true,
                            force: true
                        })

                        console.log(`Sesión desvinculada eliminada: ${id}`)
                    } catch (error) {
                        console.error(
                            `Error eliminando sesión ${id}:`,
                            error.message
                        )
                    }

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

        // Comprobar si ya tiene sesión vinculada
        if (state.creds.registered) {
            return {
                id,
                code: null,
                status: bot.status,
                socket
            }
        }

        // Esperar antes de solicitar el código
        await sleep(3000)

        if (
            discarding ||
            sock !== socket ||
            !bot.socket
        ) {
            throw new Error(
                'La conexión se cerró antes de generar el código.'
            )
        }

        // Generar código
        const code = await socket.requestPairingCode(id)

        bot.code = code

        console.log(`Código de vinculación generado para ${id}`)

        return {
            id,
            code,
            status: bot.status,
            socket
        }

    } catch (error) {
        discarding = true
        reconnecting = false

        if (reconnectTimer) {
            clearTimeout(reconnectTimer)
            reconnectTimer = null
        }

        bot.status = 'error'
        bot.socket = null

        subBots.delete(id)

        // Cerrar conexión
        if (sock) {
            try {
                sock.end(error)
            } catch {}
        }

        // Eliminar sesión por cualquier error inicial
        try {
            await fs.promises.rm(sessionPath, {
                recursive: true,
                force: true
            })

            console.log(`Sesión eliminada por error: ${id}`)
        } catch (deleteError) {
            console.error(
                `Error eliminando sesión ${id}:`,
                deleteError.message
            )
        }

        throw error
    }
}

// Consultar todos los sub bots
export function getSubBots() {
    return [...subBots.values()].map(bot => ({
        id: bot.id,
        status: bot.status,
        createdAt: bot.createdAt
    }))
}

// Consultar un sub bot
export function getSubBot(phone) {
    const id = String(phone).replace(/\D/g, '')
    const bot = subBots.get(id)

    if (!bot) return null

    return {
        id: bot.id,
        status: bot.status,
        createdAt: bot.createdAt
    }
}
