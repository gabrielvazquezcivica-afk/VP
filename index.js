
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

// CONFIGURACIÓN
const PREFIX = '.'
const PLUGINS_DIR = path.resolve('./plugins')

// SISTEMA DE PLUGINS
export const plugins = new Map()

globalThis.plugins = plugins
globalThis.subBots = subBots

// SOCKETS REGISTRADOS
const registeredSockets = new WeakSet()

// MENSAJES PROCESADOS
const processedMessages = new Set()

// BUSCAR PLUGINS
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

// CARGAR PLUGINS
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
                console.log(
                    chalk.yellow(`Plugin ignorado: ${file}`)
                )
                continue
            }

            let commands =
                handler.command ||
                handler.help ||
                []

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

            console.log(
                chalk.green(
                    `Plugin cargado: ${path.basename(file)}`
                )
            )

        } catch (error) {
            console.log(
                chalk.red(
                    `Error en ${file}: ${error.message}`
                )
            )
        }
    }

    console.log(
        chalk.greenBright(
            `\nPlugins cargados: ${plugins.size}\n`
        )
    )
}

// EXTRAER TEXTO
function getMessageText(message) {
    if (!message) return ''

    const msg =
        message.ephemeralMessage?.message ||
        message.viewOnceMessage?.message ||
        message.viewOnceMessageV2?.message ||
        message

    return (
        msg.conversation ||
        msg.extendedTextMessage?.text ||
        msg.imageMessage?.caption ||
        msg.videoMessage?.caption ||
        msg.documentMessage?.caption ||
        msg.buttonsResponseMessage?.selectedButtonId ||
        msg.templateButtonReplyMessage?.selectedId ||
        msg.listResponseMessage?.singleSelectReply?.selectedRowId ||
        msg.interactiveResponseMessage?.nativeFlowResponseMessage?.paramsJson ||
        ''
    ).trim()
}

// OBTENER USUARIO
function getSender(msg) {
    return (
        msg.key.participant ||
        msg.key.remoteJid
    )
}

// VALIDAR MENSAJES NUEVOS
function isNewMessage(msg, startedAt) {
    const timestamp = Number(msg.messageTimestamp)

    if (!timestamp || timestamp < startedAt) {
        return false
    }

    return true
}

// PROCESAR MENSAJES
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

            if (!chat || chat === 'status@broadcast') {
                continue
            }

            const messageId =
                `${botInfo.id || 'principal'}_${chat}_${msg.key.id}`

            if (
                !msg.key.id ||
                processedMessages.has(messageId)
            ) {
                continue
            }

            processedMessages.add(messageId)

            if (processedMessages.size > 5000) {
                const first =
                    processedMessages.values().next().value

                processedMessages.delete(first)
            }

            const body = getMessageText(msg)

            // SOLAMENTE COMANDOS CON PREFIJO
            if (!body.startsWith(PREFIX)) continue

            const input = body
                .slice(PREFIX.length)
                .trim()

            if (!input) continue

            const args = input.split(/\s+/)
            const command = args.shift().toLowerCase()
            const text = args.join(' ')

            const plugin = plugins.get(command)

            if (!plugin) continue

            const sender = getSender(msg)
            const isGroup = chat.endsWith('@g.us')

            let groupName = isGroup
                ? 'Grupo desconocido'
                : 'Chat privado'

            if (isGroup) {
                try {
                    const metadata =
                        await sock.groupMetadata(chat)

                    groupName =
                        metadata.subject || groupName

                } catch {}
            }

            const userName =
                msg.pushName ||
                sender.split('@')[0]

            // CONSOLA DE COMANDOS
            console.log('')
            console.log(
                chalk.cyan.bold('╭━━〔 VIP BOT | COMANDO 〕')
            )

            console.log(
                chalk.yellow('│ Grupo/Chat: ') +
                chalk.white(groupName)
            )

            console.log(
                chalk.yellow('│ Usuario: ') +
                chalk.white(`${userName} (${sender})`)
            )

            console.log(
                chalk.yellow('│ Comando: ') +
                chalk.white(body)
            )

            console.log(
                chalk.yellow('│ Bot: ') +
                chalk.white(botInfo.id || 'principal')
            )

            console.log(
                chalk.cyan.bold('╰━━━━━━━━━━━━━━━━━━━━')
            )
            console.log('')

            // CONTEXTO DEL PLUGIN
            await plugin(sock, msg, {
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

// REGISTRAR SOCKETS
export function registerSocket(sock, botInfo = {}) {
    if (!sock || registeredSockets.has(sock)) {
        return
    }

    registeredSockets.add(sock)

    const info = {
        ...botInfo,
        startedAt: Math.floor(Date.now() / 1000)
    }

    console.log(
        chalk.green(
            `[VIP BOT] Eventos registrados: ${info.id || 'principal'}`
        )
    )

    sock.ev.on('messages.upsert', update => {
        handleMessages(sock, update, info).catch(error => {
            console.error(
                chalk.red(
                    `[VIP BOT ${info.id}] Error de mensajes:`
                ),
                error
            )
        })
    })
}

// DISPONIBLE PARA SUBBOTS
globalThis.registerSocket = registerSocket

// INICIAR VIP BOT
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

        // CARGAR PLUGINS
        await loadPlugins()

        // CONECTAR PRINCIPAL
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
