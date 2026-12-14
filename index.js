
import { connect } from './lib/connection.js'

import {
    connectSubBot,
    getSubBots,
    getSubBot,
    subBots
} from './subbots/connection.js'

import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import chalk from 'chalk'

// Configuración
const PREFIX = '.'
const PLUGINS_DIR = path.resolve('./plugins')

// Sistema de plugins
export const plugins = new Map()

globalThis.plugins = plugins
globalThis.subBots = subBots

// Evitar mensajes duplicados
const processedMessages = new Set()

// Buscar plugins
async function getPluginFiles(directory) {
    const files = []

    if (!fs.existsSync(directory)) {
        fs.mkdirSync(directory, { recursive: true })
        return files
    }

    const entries = fs.readdirSync(directory, {
        withFileTypes: true
    })

    for (const entry of entries) {
        const fullPath = path.join(directory, entry.name)

        if (entry.isDirectory()) {
            files.push(...await getPluginFiles(fullPath))
        } else if (
            /\.(js|mjs)$/.test(entry.name) &&
            !entry.name.endsWith('.disabled.js')
        ) {
            files.push(fullPath)
        }
    }

    return files
}

// Cargar plugins
export async function loadPlugins() {
    plugins.clear()

    const files = await getPluginFiles(PLUGINS_DIR)

    console.log(chalk.cyan('\nCARGANDO PLUGINS...\n'))

    for (const file of files) {
        try {
            const module = await import(
                `${pathToFileURL(file).href}?update=${Date.now()}`
            )

            const handler =
                module.default ||
                module.Handler ||
                module.handler

            if (typeof handler !== 'function') {
                console.log(chalk.yellow(`Plugin ignorado: ${file}`))
                continue
            }

            let commands = handler.command || handler.help || []

            if (!Array.isArray(commands)) {
                commands = [commands]
            }

            if (!commands.length) continue

            for (const command of commands) {
                plugins.set(
                    String(command).toLowerCase(),
                    handler
                )
            }

            console.log(chalk.green(`Plugin cargado: ${path.basename(file)}`))

        } catch (error) {
            console.log(
                chalk.red(`Error en ${file}: ${error.message}`)
            )
        }
    }

    console.log(
        chalk.greenBright(`\nPlugins cargados: ${plugins.size}\n`)
    )
}

// Extraer texto del mensaje
function getMessageText(message) {
    const msg = message.message

    if (!msg) return ''

    return (
        msg.conversation ||
        msg.extendedTextMessage?.text ||
        msg.imageMessage?.caption ||
        msg.videoMessage?.caption ||
        msg.documentMessage?.caption ||
        msg.buttonsResponseMessage?.selectedButtonId ||
        msg.templateButtonReplyMessage?.selectedId ||
        msg.listResponseMessage?.singleSelectReply?.selectedRowId ||
        ''
    ).trim()
}

// Obtener usuario
function getSender(msg) {
    return msg.key.participant || msg.key.remoteJid
}

// Validar mensajes nuevos
function isNewMessage(msg, startedAt) {
    const timestamp = Number(msg.messageTimestamp)

    if (!timestamp || timestamp < startedAt) {
        return false
    }

    return true
}

// Procesar mensajes
export async function handleMessages(sock, update, botInfo = {}) {
    if (update.type !== 'notify') return

    for (const msg of update.messages || []) {
        try {
            if (!msg.message) continue
            if (msg.key.fromMe) continue

            if (!isNewMessage(msg, botInfo.startedAt || 0)) {
                continue
            }

            const chat = msg.key.remoteJid

            if (!chat || chat === 'status@broadcast') continue

            const messageId = `${botInfo.id || 'principal'}_${chat}_${msg.key.id}`

            if (!msg.key.id || processedMessages.has(messageId)) {
                continue
            }

            processedMessages.add(messageId)

            if (processedMessages.size > 5000) {
                const first = processedMessages.values().next().value
                processedMessages.delete(first)
            }

            const body = getMessageText(msg)

            if (!body.startsWith(PREFIX)) continue

            const input = body.slice(PREFIX.length).trim()

            if (!input) continue

            const args = input.split(/\s+/)
            const command = args.shift().toLowerCase()
            const text = args.join(' ')

            const handler = plugins.get(command)

            if (!handler) continue

            const sender = getSender(msg)
            const isGroup = chat.endsWith('@g.us')

            let groupName = isGroup
                ? 'Grupo desconocido'
                : 'Chat privado'

            if (isGroup) {
                try {
                    const metadata = await sock.groupMetadata(chat)
                    groupName = metadata.subject || groupName
                } catch {}
            }

            const userName =
                msg.pushName ||
                sender.split('@')[0]

            // Consola de comandos
            console.log('')
            console.log(chalk.cyan('VIP BOT | COMANDO'))
            console.log(
                chalk.yellow('Grupo/Chat: ') +
                chalk.white(groupName)
            )
            console.log(
                chalk.yellow('Usuario: ') +
                chalk.white(`${userName} (${sender})`)
            )
            console.log(
                chalk.yellow('Comando: ') +
                chalk.white(body)
            )
            console.log(
                chalk.yellow('Bot: ') +
                chalk.white(botInfo.id || 'VIP BOT PRINCIPAL')
            )
            console.log('')

            // Ejecutar plugin
            await handler(sock, msg, {
                command,
                args,
                text,
                prefix: PREFIX,
                chat,
                sender,
                userName,
                groupName,
                isGroup,
                plugins,
                subBots,
                connectSubBot,
                getSubBots,
                getSubBot,
                botInfo
            })

        } catch (error) {
            console.error(
                chalk.red('Error procesando comando:'),
                error
            )
        }
    }
}

// Registrar sockets
export function registerSocket(sock, botInfo = {}) {
    const info = {
        ...botInfo,
        startedAt: Math.floor(Date.now() / 1000)
    }

    console.log(
        chalk.green(
            `Eventos registrados: ${info.id || 'VIP BOT PRINCIPAL'}`
        )
    )

    sock.ev.on('messages.upsert', update => {
        handleMessages(sock, update, info)
    })
}

globalThis.registerSocket = registerSocket

// Iniciar VIP BOT
async function start() {
    try {
        console.clear()

        console.log(chalk.greenBright(`
╦  ╦╦╔═╗
╚╗╔╝║╠═╝
 ╚╝ ╩╩

       VIP BOT
`))

        console.log(
            chalk.cyan('Iniciando sistema principal...\n')
        )

        await loadPlugins()

        await connect(sock => {
            registerSocket(sock, {
                id: 'principal',
                isPrincipal: true,
                isSubBot: false
            })
        })

    } catch (error) {
        console.error(
            chalk.red('Error iniciando VIP BOT:'),
            error
        )

        process.exitCode = 1
    }
}

start()
