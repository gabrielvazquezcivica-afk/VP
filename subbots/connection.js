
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

// 🤖 SUB BOTS REGISTRADOS EN MEMORIA
export const subBots = new Map()

// 🔌 CREAR CONEXIÓN DE SUB BOT
export async function connectSubBot(phone, onSocket = () => {}) {
    const id = String(phone).replace(/\D/g, '')

    if (!/^\d{8,15}$/.test(id)) {
        throw new Error('Número telefónico inválido.')
    }

    if (subBots.has(id)) {
        throw new Error('Este número ya está registrado como sub bot.')
    }

    const sessionPath = path.join(SESSION_DIR, id)

    fs.mkdirSync(sessionPath, { recursive: true })

    let sock = null
    let status = 'connecting'
    let reconnecting = false
    let reconnectTimer = null
    let registered = false

    const bot = {
        id,
        status,
        socket: null,
        code: null,
        createdAt: Date.now()
    }

    subBots.set(id, bot)

    // 🔄 RECONEXIÓN
    async function reconnect() {
        if (reconnecting) return

        reconnecting = true
        bot.status = 'reconnecting'

        reconnectTimer = setTimeout(async () => {
            reconnectTimer = null
            reconnecting = false

            try {
                await createSocket()
            } catch (error) {
                console.error(
                    `❌ Error reconectando ${id}:`,
                    error.message
                )

                reconnect()
            }
        }, 5000)
    }

    // 🔌 CREAR SOCKET
    async function createSocket() {
        const { state, saveCreds } =
            await useMultiFileAuthState(sessionPath)

        const { version } =
            await fetchLatestBaileysVersion()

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

        onSocket(newSocket, id)

        newSocket.ev.on('creds.update', saveCreds)

        newSocket.ev.on('connection.update', async ({
            connection,
            lastDisconnect
        }) => {

            if (connection === 'connecting') {
                bot.status = 'connecting'
            }

            if (connection === 'open') {
                bot.status = 'connected'
                reconnecting = false

                console.log(`✅ Sub bot conectado: ${id}`)
            }

            if (connection === 'close') {
                const reason =
                    lastDisconnect?.error?.output?.statusCode

                bot.socket = null
                sock = null

                console.log(
                    `❌ Sub bot desconectado: ${id} | Código: ${reason ?? 'desconocido'}`
                )

                if (reason === DisconnectReason.loggedOut) {
                    bot.status = 'loggedOut'
                    subBots.delete(id)

                    await fs.promises.rm(sessionPath, {
                        recursive: true,
                        force: true
                    })

                    console.log(`🗑️ Sesión inválida eliminada: ${id}`)
                    return
                }

                reconnect()
            }
        })

        return { socket: newSocket, state }
    }

    // 🚀 INICIAR CONEXIÓN
    try {
        const { socket, state } = await createSocket()

        registered = state.creds.registered

        // 🔐 GENERAR CÓDIGO
        if (!registered) {
            await sleep(3000)

            if (!sock) {
                throw new Error('La conexión se cerró antes de generar el código.')
            }

            const code = await socket.requestPairingCode(id)

            bot.code = code

            console.log(`🔑 Código de sub bot ${id}: ${code}`)
        }

        return {
            id,
            code: bot.code,
            status: bot.status,
            socket: sock
        }

    } catch (error) {
        subBots.delete(id)
        throw error
    }
}

// 📋 CONSULTAR SUB BOTS
export function getSubBots() {
    return [...subBots.values()].map(bot => ({
        id: bot.id,
        status: bot.status,
        createdAt: bot.createdAt
    }))
}

// 🔎 CONSULTAR UN SUB BOT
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
