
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
const MAX_RESTARTS = 5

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
        throw new Error('Este número ya tiene una sesión registrada.')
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
    let reconnecting = false
    let restartCount = 0
    let timer = null
    let credsSavePromise = Promise.resolve()
    let codeSettled = false

    let resolveCode
    let rejectCode

    const codePromise = new Promise((resolve, reject) => {
        resolveCode = resolve
        rejectCode = reject
    })

    function resolvePairing(data) {
        if (codeSettled) return
        codeSettled = true
        resolveCode(data)
    }

    function rejectPairing(error) {
        if (codeSettled) return
        codeSettled = true
        rejectCode(error)
    }

    function removeSession() {
        try {
            fs.rmSync(sessionPath, {
                recursive: true,
                force: true
            })

            console.log(`[VIP BOT] Sesión eliminada: ${id}`)
        } catch (error) {
            console.error(
                `[VIP BOT] Error eliminando sesión ${id}:`,
                error.message
            )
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

        // Esperar a que terminen los guardados pendientes.
        await sleep(500)
        await credsSavePromise

        if (deleteSession) {
            removeSession()
        }
    }

    timer = setTimeout(async () => {
        if (connected || stopped) return

        rejectPairing(
            new Error(
                'Tiempo agotado. No se completó la vinculación y la sesión será eliminada.'
            )
        )

        await cleanup(true)
    }, PAIRING_TIMEOUT)

    async function restartSocket(reason) {
        if (stopped || reconnecting) return

        reconnecting = true
        restartCount++

        console.log(
            `[VIP BOT] Reiniciando ${id}. Motivo: ${reason}. Intento: ${restartCount}`
        )

        if (restartCount > MAX_RESTARTS) {
            rejectPairing(
                new Error('Se superó el límite de reinicios. La sesión pendiente será eliminada.')
            )

            await cleanup(true)
            return
        }

        bot.status = 'reconnecting'

        const oldSocket = socket
        socket = null
        bot.socket = null

        if (oldSocket) {
            try {
                oldSocket.end()
            } catch {}
        }

        await sleep(1200)

        if (stopped) return

        reconnecting = false
        createSocket()
    }

    function createSocket() {
        if (stopped) return

        const currentSocket = makeWASocket({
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

        socket = currentSocket
        bot.socket = currentSocket

        onSocket?.(currentSocket, id)

        currentSocket.ev.on('creds.update', () => {
            if (stopped) return

            credsSavePromise = credsSavePromise
                .then(() => saveCreds())
                .catch(error => {
                    console.error(
                        `[VIP BOT] Error guardando credenciales ${id}:`,
                        error.message
                    )
                })
        })

        currentSocket.ev.on('connection.update', async ({
            connection,
            lastDisconnect,
            qr
        }) => {
            if (stopped || socket !== currentSocket) return

            if (connection) {
                console.log(
                    `[VIP BOT SUB ${id}] Estado: ${connection}`
                )
            }

            // CONEXIÓN EXITOSA
            if (connection === 'open') {
                connected = true
                restartCount = 0
                reconnecting = false

                clearTimeout(timer)

                bot.status = 'connected'
                bot.socket = currentSocket
                bot.user = currentSocket.user

                pendingBots.delete(id)
                subBots.set(id, bot)

                console.log(`[VIP BOT] Subbot conectado: ${id}`)
                return
            }

            // SOLICITAR CÓDIGO
            if (qr && !codeRequested && !connected) {
                codeRequested = true

                try {
                    await sleep(1500)

                    if (stopped || socket !== currentSocket) return

                    const rawCode =
                        await currentSocket.requestPairingCode(id)

                    const code = String(rawCode)
                        .match(/.{1,4}/g)
                        ?.join('-') || rawCode

                    bot.code = code
                    bot.status = 'waiting'

                    console.log(
                        `[VIP BOT] Código generado para: ${id}`
                    )

                    resolvePairing({
                        id,
                        code,
                        socket: currentSocket
                    })

                } catch (error) {
                    const message = String(
                        error?.message || error
                    )

                    console.error(
                        `[VIP BOT] Error solicitando código ${id}:`,
                        message
                    )

                    rejectPairing(
                        new Error(
                            message.includes('rate-overlimit') ||
                            error?.data === 429
                                ? 'WhatsApp limitó temporalmente las solicitudes. La sesión pendiente será eliminada.'
                                : `No se pudo solicitar el código: ${message}`
                        )
                    )

                    await cleanup(true)
                    return
                }
            }

            // CONEXIÓN CERRADA
            if (connection === 'close') {
                const reason =
                    lastDisconnect?.error?.output?.statusCode

                console.log(
                    `[VIP BOT SUB ${id}] Conexión cerrada. Código: ${reason ?? 'desconocido'}`
                )

                // 515: REINICIO SOLICITADO
                if (reason === 515) {
                    await restartSocket('515 - restartRequired')
                    return
                }

                // SESIÓN CERRADA POR WHATSAPP
                if (reason === DisconnectReason.loggedOut) {
                    rejectPairing(
                        new Error('WhatsApp cerró la sesión.')
                    )

                    await cleanup(true)
                    return
                }

                // NO SE COMPLETÓ LA VINCULACIÓN
                if (!connected) {
                    rejectPairing(
                        new Error(
                            `La vinculación fue cerrada (${reason ?? 'desconocido'}). La sesión será eliminada.`
                        )
                    )

                    await cleanup(true)
                    return
                }

                // DESCONEXIÓN DESPUÉS DE VINCULAR
                await restartSocket(
                    reason ?? 'desconexión temporal'
                )
            }
        })

        return currentSocket
    }

    try {
        createSocket()
        return await codePromise
    } catch (error) {
        rejectPairing(error)
        await cleanup(true)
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

    if (!chat?.endsWith('@g.us')) {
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
