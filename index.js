
import { jidDecode } from '@whiskeysockets/baileys'

import chalk from 'chalk'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { connect } from './lib/connection.js'
import { restoreSubBots } from './lib/subbots.js'

// Plugins
const plugins = new Map()
globalThis.plugins = plugins

// Administrador compartido de subbots
globalThis.subBots ||= new Map()
const subBots = globalThis.subBots

// Evita registrar dos veces el mismo socket
const registeredSockets = new WeakSet()

const PREFIX = '.'

// Obtener texto del mensaje
function getMessageText(message) {
    if (!message) return ''

    return (
        message.conversation ||
        message.extendedTextMessage?.text ||
        message.imageMessage?.caption ||
        message.videoMessage?.caption ||
        message.documentMessage?.caption ||
        ''
    )
}

// Decodificar JID
function decodeJid(jid = '') {
    if (!jid) return jid

    if (jid.includes(':')) {
        const decoded = jidDecode(jid)

        return decoded?.user && decoded?.server
            ? `${decoded.user}@${decoded.server}`
            : jid
    }

    return jid
}

// Cargar plugins
async function loadPlugins() {
    const pluginsDir = path.resolve('./plugins')

    if (!fs.existsSync(pluginsDir)) {
        fs.mkdirSync(pluginsDir, { recursive: true })
    }

    plugins.clear()

    async function scan(dir) {
        const files = fs.readdirSync(dir, {
            withFileTypes: true
        })

        for (const file of files) {
            const fullPath = path.join(dir, file.name)

            if (file.isDirectory()) {
                await scan(fullPath)
                continue
            }

            if (
                !file.isFile() ||
                !/\.(js|mjs)$/i.test(file.name) ||
                file.name.endsWith('.disabled.js')
            ) continue

            try {
                const fileUrl =
                    `${pathToFileURL(fullPath).href}?update=${Date.now()}`

                const imported = await import(fileUrl)

                const plugin =
                    imported.default ||
                    imported.Handler ||
                    imported.handler

                if (typeof plugin !== 'function') continue

                const commands = Array.isArray(plugin.command)
                    ? plugin.command
                    : Array.isArray(plugin.help)
                        ? plugin.help
                        : []

                for (const command of commands) {
                    if (typeof command !== 'string') continue

                    plugins.set(command.toLowerCase(), plugin)
                }

                console.log(
                    chalk.green('[PLUGIN]'),
                    chalk.white(file.name),
                    chalk.gray(`(${commands.join(', ')})`)
                )

            } catch (error) {
                console.log(
                    chalk.red(`[PLUGIN ERROR] ${file.name}:`),
                    error.message
                )
            }
        }
    }

    await scan(pluginsDir)

    console.log(
        chalk.green(`\n[PLUGINS] ${plugins.size} comandos cargados.\n`)
    )
}

// Procesar mensajes
async function handleMessages(sock, update, botInfo = {}) {
    // Ignorar historial y mensajes antiguos
    if (update.type !== 'notify') return

    const messages = update.messages || []

    for (const msg of messages) {
        try {
            if (!msg.message) continue

            const chat = msg.key.remoteJid

            if (!chat || chat === 'status@broadcast') continue

            const text = getMessageText(msg.message).trim()

            // Ignorar mensajes normales
            if (!text.startsWith(PREFIX)) continue

            const args = text.slice(PREFIX.length).trim().split(/\s+/)

            const command = (args.shift() || '').toLowerCase()
            const commandText = args.join(' ')

            if (!command) continue

            const sender = decodeJid(
                msg.key.participant || msg.key.remoteJid
            )

            const isGroup = chat.endsWith('@g.us')

            const userName =
                msg.pushName ||
                sender.split('@')[0]

            let groupName = 'Chat privado'

            if (isGroup) {
                try {
                    const metadata = await sock.groupMetadata(chat)
                    groupName = metadata.subject || 'Grupo'
                } catch {
                    groupName = 'Grupo'
                }
            }

            const plugin = plugins.get(command)

            if (!plugin) continue

            const botId = botInfo.id || 'principal'

            console.log(
                chalk.cyan('[COMMAND]'),
                chalk.white(`Bot: ${botId}`),
                chalk.gray('|'),
                chalk.yellow(`Grupo: ${groupName}`),
                chalk.gray('|'),
                chalk.green(`Usuario: ${userName}`),
                chalk.gray('|'),
                chalk.magenta(`Comando: ${PREFIX}${command}`)
            )

            await plugin(sock, msg, {
                command,
                args,
                text: commandText,
                prefix: PREFIX,
                chat,
                sender,
                userName,
                groupName,
                isGroup,

                plugins,
                subBots,

                getSubBots: () => [
                    ...subBots.values()
                ],

                getSubBot: phone =>
                    subBots.get(
                        String(phone).replace(/\D/g, '')
                    ) || null,

                botInfo
            })

        } catch (error) {
            console.log(
                chalk.red('[MESSAGE ERROR]'),
                error.stack || error.message
            )
        }
    }
}

// Registrar socket principal o subbot
function registerSocket(sock, botInfo = {}) {
    if (!sock || registeredSockets.has(sock)) {
        return sock
    }

    registeredSockets.add(sock)

    sock.ev.on('messages.upsert', async update => {
        await handleMessages(sock, update, botInfo)
    })

    sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
        const botId = botInfo.id || 'VIP BOT'

        if (connection === 'open') {
            console.log(
                chalk.green('[CONNECTED]'),
                chalk.white(botId)
            )
        }

        if (connection === 'close') {
            const statusCode =
                lastDisconnect?.error?.output?.statusCode

            console.log(
                chalk.red('[DISCONNECTED]'),
                chalk.white(botId),
                chalk.gray(`Código: ${statusCode || 'desconocido'}`)
            )
        }
    })

    return sock
}

// Disponible para plugins y subbots
globalThis.registerSocket = registerSocket

// Registrar subbots restaurados
function registerSubBot(subSock, id) {
    registerSocket(subSock, {
        id,
        isPrincipal: false,
        isSubBot: true
    })
}

// Iniciar VIP BOT
async function startBot() {
    // 1. Cargar plugins
    await loadPlugins()

    // 2. Restaurar sesiones de subbots
    console.log(
        chalk.yellow('\n[SUBBOTS] Revisando sesiones guardadas...\n')
    )

    await restoreSubBots(registerSubBot)

    // 3. Conectar bot principal
    await connect(sock => {
        registerSocket(sock, {
            id: 'principal',
            isPrincipal: true,
            isSubBot: false
        })
    })
}

startBot().catch(error => {
    console.error(
        chalk.red('[START ERROR]'),
        error.stack || error.message
    )
})
