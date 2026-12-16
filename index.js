
import { jidDecode } from '@whiskeysockets/baileys'
import chalk from 'chalk'
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

import { connect } from './lib/connection.js'
import { restoreSubBots } from './lib/subbots.js'

const plugins = new Map()
globalThis.plugins = plugins

globalThis.subBots ||= new Map()
const subBots = globalThis.subBots

// Estado privado independiente por sesión
globalThis.privateModes ||= new Map()
const privateModes = globalThis.privateModes

const registeredSockets = new WeakSet()

const PREFIX = '.'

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

function getBotId(sock, botInfo = {}) {
    return String(
        botInfo.id ||
        decodeJid(sock.user?.id || '') ||
        'principal'
    )
}

function getOwnerJids(sock) {
    return new Set([
        sock.user?.id,
        sock.user?.lid
    ].filter(Boolean).map(decodeJid))
}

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

async function handleMessages(sock, update, botInfo = {}) {
    if (update.type !== 'notify') return

    const messages = update.messages || []

    for (const msg of messages) {
        try {
            if (!msg.message) continue

            const chat = msg.key.remoteJid

            if (!chat || chat === 'status@broadcast') continue

            const text = getMessageText(msg.message).trim()

            if (!text.startsWith(PREFIX)) continue

            const args = text.slice(PREFIX.length).trim().split(/\s+/)
            const command = (args.shift() || '').toLowerCase()
            const commandText = args.join(' ')

            if (!command) continue

            const botId = getBotId(sock, botInfo)
            const ownerJids = getOwnerJids(sock)

            const sender = msg.key.fromMe
                ? decodeJid(sock.user?.id || '')
                : decodeJid(
                    msg.key.participant || msg.key.remoteJid
                )

            const isOwner =
                msg.key.fromMe || ownerJids.has(sender)

            const privateMode = privateModes.get(botId) === true

            // En modo privado, ignorar todos los comandos ajenos
            // El dueño todavía puede ejecutar .modopv para desactivarlo
            if (privateMode && !isOwner) continue

            const plugin = plugins.get(command)

            if (!plugin) continue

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
                isOwner,

                privateMode,

                setPrivateMode: value => {
                    if (!isOwner) return false

                    if (value) {
                        privateModes.set(botId, true)
                    } else {
                        privateModes.delete(botId)
                    }

                    return true
                },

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

globalThis.registerSocket = registerSocket

function registerSubBot(subSock, id) {
    registerSocket(subSock, {
        id,
        isPrincipal: false,
        isSubBot: true
    })
}

async function startBot() {
    await loadPlugins()

    console.log(
        chalk.yellow('\n[SUBBOTS] Revisando sesiones guardadas...\n')
    )

    await restoreSubBots(registerSubBot)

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
