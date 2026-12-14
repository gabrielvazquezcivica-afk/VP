
import makeWASocket, {
    useMultiFileAuthState,
    DisconnectReason,
    fetchLatestBaileysVersion,
    makeCacheableSignalKeyStore
} from '@whiskeysockets/baileys'

import pino from 'pino'
import chalk from 'chalk'
import readline from 'readline'
import qrcode from 'qrcode-terminal'
import fs from 'node:fs'
import path from 'node:path'

// 📁 SESIÓN PRINCIPAL
const SESSION_DIR = path.resolve('./sessions/principal')

// 📲 CONSOLA
const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
})

const question = text =>
    new Promise(resolve => rl.question(text, resolve))

const logger = pino({ level: 'silent' })

// 🔧 VARIABLES
let sock = null
let reconnecting = false
let metodoVinculacion = null
let reconnectTimer = null
let onSocketCallback = () => {}

// ⏳ ESPERA
const sleep = ms =>
    new Promise(resolve => setTimeout(resolve, ms))

// 🔌 CREAR CONEXIÓN
async function createConnection() {
    fs.mkdirSync(SESSION_DIR, { recursive: true })

    const { state, saveCreds } =
        await useMultiFileAuthState(SESSION_DIR)

    const { version } = await fetchLatestBaileysVersion()

    console.log(
        chalk.gray(`🌐 WhatsApp Web: ${version.join('.')}`)
    )

    sock = makeWASocket({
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
        browser: ['VIP BOT', 'Chrome', '1.0.0'],
        markOnlineOnConnect: true,
        syncFullHistory: false
    })

    // 📌 NOTIFICAR AL INDEX
    onSocketCallback(sock)

    // 💾 GUARDAR CREDENCIALES
    sock.ev.on('creds.update', saveCreds)

    // 📡 EVENTOS DE CONEXIÓN
    sock.ev.on('connection.update', async ({
        connection,
        qr,
        lastDisconnect
    }) => {

        if (connection) {
            console.log(
                chalk.cyan(`📡 Estado de WhatsApp: ${connection}`)
            )
        }

        // ✅ CONECTADO
        if (connection === 'open') {
            console.log(
                chalk.greenBright.bold('\n✅ VIP BOT CONECTADO\n')
            )

            reconnecting = false
        }

        // ❌ DESCONECTADO
        if (connection === 'close') {
            const reason =
                lastDisconnect?.error?.output?.statusCode

            console.log(
                chalk.red(
                    `\n❌ Conexión cerrada. Código: ${reason ?? 'desconocido'}`
                )
            )

            sock = null

            // 🔐 SESIÓN CERRADA
            if (reason === DisconnectReason.loggedOut) {
                console.log(
                    chalk.red(
                        '\n🔐 La sesión fue cerrada desde WhatsApp.'
                    )
                )

                console.log(
                    chalk.yellow(
                        'Debes volver a vincular VIP BOT.'
                    )
                )

                reconnecting = false
                return
            }

            // 🔄 RECONEXIÓN
            if (!reconnecting) {
                reconnecting = true

                console.log(
                    chalk.yellow(
                        '\n🔄 Reconectando VIP BOT en 3 segundos...\n'
                    )
                )

                clearTimeout(reconnectTimer)

                reconnectTimer = setTimeout(async () => {
                    reconnectTimer = null
                    reconnecting = false

                    try {
                        await createConnection()
                    } catch (error) {
                        console.error(
                            chalk.red('❌ Error al reconectar:'),
                            error
                        )

                        reconnecting = false
                        scheduleReconnect()
                    }
                }, 3000)
            }
        }

        // 📲 MOSTRAR QR
        if (qr && metodoVinculacion === 'qr') {
            console.log(
                chalk.greenBright('\n📲 ESCANEA ESTE QR:\n')
            )

            qrcode.generate(qr, { small: true })
        }
    })

    return { sock, state }
}

// 🔄 PROGRAMAR RECONEXIÓN
function scheduleReconnect() {
    if (reconnectTimer) return

    reconnecting = true

    reconnectTimer = setTimeout(async () => {
        reconnectTimer = null
        reconnecting = false

        try {
            await createConnection()
        } catch (error) {
            console.error(
                chalk.red('❌ Error de reconexión:'),
                error
            )

            scheduleReconnect()
        }
    }, 5000)
}

// 🚀 CONEXIÓN PRINCIPAL
export async function connect(callback = () => {}) {
    console.clear()

    onSocketCallback = callback

    console.log(
        chalk.greenBright.bold(`
██╗   ██╗██╗██████╗
██║   ██║██║██╔══██╗
██║   ██║██║██████╔╝
╚██╗ ██╔╝██║██╔══██╗
 ╚████╔╝ ██║██████╔╝
  ╚═══╝  ╚═╝╚═════╝

          ⭐ VIP BOT
        `)
    )

    console.log(
        chalk.greenBright('\n⚡ CONEXIÓN PRINCIPAL VIP BOT\n')
    )

    const { sock: socket, state } =
        await createConnection()

    // 🔐 VINCULACIÓN
    if (!state.creds.registered) {

        console.log(
            chalk.cyan('\n¿CÓMO QUIERES VINCULAR VIP BOT?\n')
        )

        console.log(chalk.white('1. Código de vinculación'))
        console.log(chalk.white('2. Código QR\n'))

        const option = (
            await question(
                chalk.yellow('Selecciona (1 o 2): ')
            )
        ).trim()

        metodoVinculacion =
            option === '1' ? 'code' :
            option === '2' ? 'qr' : null

        // 🔑 CÓDIGO
        if (metodoVinculacion === 'code') {

            const number = (
                await question(
                    chalk.yellow(
                        '\n📱 Número con código de país, sin +: '
                    )
                )
            ).replace(/\D/g, '')

            if (!/^\d{8,15}$/.test(number)) {
                rl.close()
                throw new Error('Número telefónico inválido.')
            }

            await sleep(3000)

            if (!sock) {
                rl.close()
                throw new Error(
                    'La conexión se cerró antes de solicitar el código.'
                )
            }

            try {
                const code = await socket.requestPairingCode(number)

                console.log(
                    chalk.greenBright.bold(
                        `\n🔑 CÓDIGO DE VINCULACIÓN: ${code}\n`
                    )
                )

                console.log(
                    chalk.gray(
                        'WhatsApp → Dispositivos vinculados → Vincular con número de teléfono'
                    )
                )

            } catch (error) {
                console.log(
                    chalk.red('\n❌ Error generando código:'),
                    error?.message || error
                )

                rl.close()
                throw error
            }
        }

        // 📲 QR
        else if (metodoVinculacion === 'qr') {
            console.log(
                chalk.gray('\nEsperando código QR de WhatsApp...\n')
            )
        }

        else {
            rl.close()
            throw new Error('Opción de vinculación inválida.')
        }

    } else {
        console.log(
            chalk.green(
                '\n🔐 Sesión principal detectada. Conectando automáticamente...\n'
            )
        )

        rl.close()
    }

    return socket
}

// 📌 OBTENER SOCKET ACTUAL
export function getSocket() {
    return sock
}
