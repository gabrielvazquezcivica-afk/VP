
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

globalThis.subBots ||= new Map()

const subBots = globalThis.subBots
const pendingBots = new Map()

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))

const normalizePhone = phone =>
    String(phone || '').replace(/\D/g, '')

async function startSubBot(phone, onSocket) {
    const id = normalizePhone(phone)

    if (!/^\d{8,15}$/.test(id)) {
        throw new Error('Número telefónico inválido.')
    }

    if (subBots.has(id) || pendingBots.has(id)) {
        throw new Error('Este número ya está conectado o tiene una vinculación pendiente.')
    }

    fs.mkdirSync(SESSION_DIR, { recursive: true })

    const sessionPath = path.join(SESSION_DIR, id)

    const { state, saveCreds } =
        await useMultiFileAuthState(sessionPath)

    if (state.creds.registered) {
        throw new Error(
            'Ya existe una sesión registrada para ese número. No se solicitará otro código.'
        )
    }

    const { version } = await fetchLatestBaileysVersion()

    const bot = {
        id,
        status: 'connecting',
        socket: null,
        createdAt: Date.now()
    }

    pendingBots.set(id, bot)

    let socket = null
    let connected = false
    let stopped = false
    let codeRequested = false
    let timer = null
    let resolveCode
    let rejectCode

    const codePromise = new Promise((resolve, reject) => {
        resolveCode = resolve
        rejectCode = reject
    })

    function removeSession() {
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

    async function cleanup(deleteSession = false) {
        if (stopped) return

        stopped = true

        clearTimeout(timer)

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

        if (deleteSession) removeSession()
    }

    timer = setTimeout(async () => {
        if (connected || stopped) return

        rejectCode(
            new Error('Tiempo agotado. La vinculación no se completó. Intenta solicitar otro código.')
        )

        await cleanup(true)
    }, PAIRING_TIMEOUT)

    try {
        socket = makeWASocket({
            version,
            logger,
            printQRInTerminal: false,
            browser: Browsers.windows('Chrome'),
            auth: {
                creds: state.creds,
                keys: makeCacheableSignalKeyStore(
                    state.keys,
                    logger
                )
            },
            markOnlineOnConnect: true,
            syncFullHistory: false,
            keepAliveIntervalMs: 30000
        })

        bot.socket = socket

        onSocket?.(socket, id)

        socket.ev.on('creds.update', saveCreds)

        socket.ev.on('connection.update', async ({
            connection,
            lastDisconnect,
            qr
        }) => {
            if (stopped) return

            if (connection) {
                console.log(`[VIP BOT SUB ${id}] Estado: ${connection}`)
            }

            // CUENTA VINCULADA
            if (connection === 'open') {
                connected = true

                clearTimeout(timer)

                bot.status = 'connected'
                bot.socket = socket
                bot.user = socket.user

                pendingBots.delete(id)
                subBots.set(id, bot)

                console.log(`[VIP BOT] Sub bot conectado: ${id}`)

                return
            }

            // SOLICITAR CÓDIGO
            if (qr && !codeRequested && !connected) {
                codeRequested = true

                try {
                    await sleep(1500)

                    if (stopped || !socket) return

                    let code = await socket.requestPairingCode(id)

                    code = String(code)
                        .match(/.{1,4}/g)
                        ?.join('-') || code

                    bot.code = code
                    bot.status = 'waiting'

                    console.log(`[VIP BOT] Código generado para: ${id}`)

                    resolveCode({
                        id,
                        code,
                        socket
                    })

                } catch (error) {
                    rejectCode(error)
                    await cleanup(true)
                }
            }

            // CONEXIÓN CERRADA
            if (connection === 'close') {
                const reason =
                    lastDisconnect?.error?.output?.statusCode

                console.log(
                    `[VIP BOT SUB ${id}] Conexión cerrada. Código: ${reason ?? 'desconocido'}`
                )

                if (!connected) {
                    rejectCode(
                        new Error(
                            `WhatsApp cerró la vinculación (${reason ?? 'sin código'}). La sesión será eliminada; solicita un código nuevo.`
                        )
                    )

                    await cleanup(true)
                    return
                }

                if (reason === DisconnectReason.loggedOut) {
                    await cleanup(true)
                    return
                }

                // Si ya estaba conectado, no borrar su sesión por
                // una desconexión temporal.
                bot.status = 'reconnecting'
                bot.socket = null

                console.log(
                    `[VIP BOT] El sub bot ${id} se desconectó después de vincularse.`
                )
            }
        })

        return await codePromise

    } catch (error) {
        if (!connected) {
            rejectCode(error)
            await cleanup(true)
        }

        throw error
    }
}

// COMANDO .CODE
const handler = async (sock, msg, { botInfo }) => {
    const chat = msg.key.remoteJid

    if (!botInfo?.isPrincipal) return

    const react = async emoji => {
        await sock.sendMessage(chat, {
            react: {
                text: emoji,
                key: msg.key
            }
        }).catch(() => {})
    }

    if (!chat.endsWith('@g.us')) {
        await react('❌')

        return sock.sendMessage(chat, {
            text: '❌ Este comando solamente puede utilizarse desde un grupo.'
        }, { quoted: msg })
    }

    const body =
        msg.message?.conversation ||
        msg.message?.extendedTextMessage?.text ||
        ''

    const args = body.trim().split(/\s+/)
    args.shift()

    const phone = normalizePhone(args.join(''))

    if (!/^\d{8,15}$/.test(phone)) {
        await react('❌')

        return sock.sendMessage(chat, {
            text: '❌ Número inválido.\n\nEjemplo: .code +52 123 456 7890'
        }, { quoted: msg })
    }

    if (subBots.has(phone) || pendingBots.has(phone)) {
        await react('⚠️')

        return sock.sendMessage(chat, {
            text: '⚠️ Ese número ya está conectado o tiene una vinculación pendiente.'
        }, { quoted: msg })
    }

    try {
        await react('🔎')

        const result = await startSubBot(phone, subSock => {
            globalThis.registerSocket?.(subSock, {
                id: phone,
                isPrincipal: false,
                isSubBot: true
            })
        })

        await sock.sendMessage(chat, {
            text: `╭━━〔 VIP BOT SUB 〕━━╮

📲 Vincula tu cuenta de WhatsApp.

1. Abre WhatsApp.
2. Entra en Dispositivos vinculados.
3. Selecciona Vincular un dispositivo.
4. Elige Vincular con número de teléfono.
5. Introduce el código del siguiente mensaje.

📱 Número: ${phone}

⚠️ Utiliza únicamente una cuenta propia o autorizada.

╰━━━━━━━━━━━━━━━━━━━━╯`
        }, { quoted: msg })

        await sock.sendMessage(chat, {
            text: result.code
        })

        await react('✅')

    } catch (error) {
        console.error('[VIP BOT CODE]', error)

        await react('❌')

        await sock.sendMessage(chat, {
            text: `❌ No se pudo completar la vinculación.\n\n${error.message}`
        }, { quoted: msg })
    }
}

handler.command = ['code']
handler.help = ['code <número>']
handler.tags = ['subbots']

export default handler
