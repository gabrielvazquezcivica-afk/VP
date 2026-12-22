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

const PREFIX = '.'
const DATABASE_DIR = './database'
const PRIVATE_MODES_FILE = path.join(DATABASE_DIR, 'privateModes.json')
const MUTED_USERS_FILE = path.join(DATABASE_DIR, 'mutedUsers.json')
const MODADMIN_FILE = path.join(DATABASE_DIR, 'modoadmin.json')

if (!fs.existsSync(DATABASE_DIR)) {
    fs.mkdirSync(DATABASE_DIR, { recursive: true })
}

const config = {
    BOT_NAME: 'VIP BOT'
}

const cache = {
    citados: new Map(),
    groupMeta: new Map()
}

// ─── MENSAJE CITADO ───
const sistema = async (sock, from, titulo = `${config.BOT_NAME} 🦈`) => {
    const clave = `${from}-${titulo}`

    if (cache.citados.has(clave)) {
        return cache.citados.get(clave)
    }

    let nombreGrupo = 'Chat'
    let thumbnail = null

    try {
        if (from.endsWith('@g.us')) {
            let metadata = cache.groupMeta.get(from)

            if (!metadata) {
                metadata = await sock.groupMetadata(from)
                cache.groupMeta.set(from, metadata)
            }

            nombreGrupo = metadata.subject || 'Grupo'

            try {
                const pp = await sock.profilePictureUrl(from, 'image')
                const res = await fetch(pp, {
                    signal: AbortSignal.timeout(2000)
                })

                thumbnail = Buffer.from(await res.arrayBuffer())
            } catch {}
        }
    } catch {}

    const mensaje = {
        key: {
            fromMe: false,
            participant: '0@s.whatsapp.net',
            remoteJid: 'status@broadcast'
        },
        message: {
            extendedTextMessage: {
                text: titulo,
                title: config.BOT_NAME,
                description: nombreGrupo,
                jpegThumbnail: thumbnail,
                previewType: 0
            }
        }
    }

    cache.citados.set(clave, mensaje)
    return mensaje
}

globalThis.sistema = sistema

// ─── MODOS PRIVADOS ───
function loadPrivateModes() {
    try {
        if (!fs.existsSync(PRIVATE_MODES_FILE)) {
            fs.writeFileSync(PRIVATE_MODES_FILE, '{}')
            return new Map()
        }

        const data = JSON.parse(
            fs.readFileSync(PRIVATE_MODES_FILE, 'utf8')
        )

        return new Map(
            Object.entries(data).filter(([, value]) => value === true)
        )
    } catch (error) {
        console.error('[PRIVATE MODES LOAD]', error)
        return new Map()
    }
}

globalThis.privateModes = loadPrivateModes()
const privateModes = globalThis.privateModes

function savePrivateModes() {
    try {
        fs.writeFileSync(
            PRIVATE_MODES_FILE,
            JSON.stringify(Object.fromEntries(privateModes), null, 2)
        )

        return true
    } catch (error) {
        console.error('[PRIVATE MODES SAVE]', error)
        return false
    }
}

// ─── NORMALIZAR JID ───
function normalizarJid(jid = '') {
    return String(jid).replace(/:\d+@/, '@').trim()
}

// ─── USUARIOS SILENCIADOS ───
function cargarUsuariosSilenciados() {
    try {
        if (!fs.existsSync(MUTED_USERS_FILE)) {
            fs.writeFileSync(MUTED_USERS_FILE, '{}')
        }

        return JSON.parse(
            fs.readFileSync(MUTED_USERS_FILE, 'utf8')
        )
    } catch (error) {
        console.error('[MUTE DATABASE]', error)
        return {}
    }
}

// ─── MODO ADMIN ───
function cargarModosAdmin() {
    try {
        if (!fs.existsSync(MODADMIN_FILE)) {
            fs.writeFileSync(MODADMIN_FILE, '{}')
        }

        return JSON.parse(
            fs.readFileSync(MODADMIN_FILE, 'utf8')
        )
    } catch (error) {
        console.error('[MODOADMIN DATABASE]', error)
        return {}
    }
}

const registeredSockets = new WeakSet()

// ─── TEXTO DEL MENSAJE ───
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

// ─── DECODIFICAR JID ───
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

// ─── IDENTIFICAR BOT ───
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
    ].filter(Boolean).map(id =>
        normalizarJid(decodeJid(id))
    ))
}

// ─── IDENTIFICAR PARTICIPANTE ───
function obtenerParticipante(metadata, jid) {
    const buscado = normalizarJid(jid)

    return metadata?.participants?.find(p => {
        const ids = [
            p.id,
            p.jid,
            p.lid,
            p.phoneNumber
        ].filter(Boolean).map(normalizarJid)

        return ids.includes(buscado)
    })
}

// ─── COMPROBAR ADMIN ───
function esAdministrador(metadata, jid) {
    const participante = obtenerParticipante(metadata, jid)

    return ['admin', 'superadmin'].includes(
        participante?.admin
    )
}

// ─── COMPROBAR SI ES EL PROPIO BOT ───
function esMensajeDelBot(sock, msg, sender) {
    if (msg.key.fromMe) return true

    const idsBot = [
        sock.user?.id,
        sock.user?.lid
    ].filter(Boolean).map(id =>
        normalizarJid(decodeJid(id))
    )

    return idsBot.includes(normalizarJid(sender))
}

// ─── ERRORES ───
function showError(title, error, info = {}) {
    console.log('')
    console.log(chalk.bgRed.white.bold(` ${title} `))
    console.log(chalk.red('━━━━━━━━━━━━━━━━━━━━━━━━━━━━'))

    if (info.bot) console.log(chalk.yellow('Bot:'), info.bot)
    if (info.plugin) console.log(chalk.yellow('Plugin:'), info.plugin)
    if (info.command) console.log(chalk.yellow('Comando:'), info.command)
    if (info.user) console.log(chalk.yellow('Usuario:'), info.user)
    if (info.group) console.log(chalk.yellow('Grupo:'), info.group)

    console.log(chalk.red('Error:'), error?.message || error)
    console.log(chalk.gray(error?.stack || 'Sin stack disponible'))
    console.log(chalk.red('━━━━━━━━━━━━━━━━━━━━━━━━━━━━'))
    console.log('')
}

// ─── CARGAR PLUGINS ───
async function loadPlugins() {
    const pluginsDir = path.resolve('./plugins')

    if (!fs.existsSync(pluginsDir)) {
        fs.mkdirSync(pluginsDir, { recursive: true })
    }

    plugins.clear()

    const loadedPlugins = new Map()
    let totalErrors = 0

    console.log('')
    console.log(chalk.bgGreen.black.bold(' CARGANDO PLUGINS '))
    console.log(chalk.gray('━━━━━━━━━━━━━━━━━━━━━━━━━━━━'))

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

                const exported =
                    imported.default ||
                    imported.Handler ||
                    imported.handler

                const plugin = typeof exported === 'function'
                    ? exported
                    : typeof exported?.run === 'function'
                        ? exported.run
                        : null

                if (!plugin) {
                    console.log(
                        chalk.yellow('[SKIP]'),
                        file.name,
                        chalk.gray('No exporta una función ni handler.run válido')
                    )
                    continue
                }

                if (exported && typeof exported === 'object') {
                    Object.assign(plugin, exported)
                }

                const commands = Array.isArray(plugin.command)
                    ? plugin.command
                    : Array.isArray(plugin.help)
                        ? plugin.help
                        : []

                const validCommands = commands.filter(
                    command => typeof command === 'string'
                )

                for (const command of validCommands) {
                    const normalized = command.toLowerCase()

                    if (plugins.has(normalized)) {
                        console.log(
                            chalk.yellow('[DUPLICADO]'),
                            chalk.white(normalized),
                            chalk.gray(`en ${file.name}`)
                        )
                    }

                    plugins.set(normalized, plugin)
                }

                const relativePath = path.relative(pluginsDir, fullPath)

                loadedPlugins.set(relativePath, validCommands)

                console.log(
                    chalk.green('[OK]'),
                    chalk.white(relativePath),
                    chalk.gray(`(${validCommands.length} comandos)`)
                )

            } catch (error) {
                totalErrors++

                showError('ERROR AL CARGAR PLUGIN', error, {
                    plugin: file.name
                })
            }
        }
    }

    await scan(pluginsDir)

    console.log('')
    console.log(chalk.bgBlue.white.bold(' COMANDOS DISPONIBLES '))
    console.log(chalk.gray('━━━━━━━━━━━━━━━━━━━━━━━━━━━━'))

    for (const [plugin, commands] of loadedPlugins) {
        console.log('')
        console.log(chalk.cyan.bold(`◈ ${plugin}`))

        if (!commands.length) {
            console.log(chalk.gray('  Sin comandos'))
            continue
        }

        console.log(
            chalk.white(
                '  ' + commands.map(command => `${PREFIX}${command}`).join('  ')
            )
        )
    }

    console.log('')
    console.log(chalk.gray('━━━━━━━━━━━━━━━━━━━━━━━━━━━━'))
    console.log(
        chalk.green('Plugins:'),
        chalk.white(loadedPlugins.size),
        chalk.gray('|'),
        chalk.green('Comandos registrados:'),
        chalk.white(plugins.size),
        chalk.gray('|'),
        chalk.red('Errores:'),
        chalk.white(totalErrors)
    )
    console.log(chalk.gray('━━━━━━━━━━━━━━━━━━━━━━━━━━━━'))
    console.log('')
}

// ─── PROCESAR MENSAJES ───
async function handleMessages(sock, update, botInfo = {}) {
    if (update.type !== 'notify') return

    const messages = update.messages || []

    for (const msg of messages) {
        let command = ''
        let sender = ''
        let userName = ''
        let groupName = 'Chat privado'

        const botId = getBotId(sock, botInfo)

        try {
            if (!msg.message) continue

            const chat = msg.key.remoteJid

            if (!chat || chat === 'status@broadcast') continue

            sender = msg.key.fromMe
                ? decodeJid(sock.user?.id || '')
                : decodeJid(
                    msg.key.participant || msg.key.remoteJid
                )

            // ─── BLOQUEO DE SILENCIADOS ───
            if (chat.endsWith('@g.us') && !msg.key.fromMe) {
                const dbMute = cargarUsuariosSilenciados()
                const idsSilenciados = dbMute[chat] || []

                const silenciado = idsSilenciados.some(id =>
                    normalizarJid(id) === normalizarJid(sender) ||
                    normalizarJid(id) === normalizarJid(msg.key.participant)
                )

                if (silenciado) {
                    await sock.sendMessage(chat, {
                        delete: msg.key
                    }).catch(error => {
                        console.log(
                            chalk.red('[MUTE DELETE]'),
                            error?.message || error
                        )
                    })

                    continue
                }
            }

                        // ─── ANTILINK ───
if (chat.endsWith('@g.us')) {
    await globalThis.checkAntiLink?.(sock, msg)
}

// ─── SISTEMA AFK ───
const originalText = getMessageText(msg.message)
const text = originalText.trim()

const afkCommand =
    text.startsWith(PREFIX) &&
    text.slice(PREFIX.length).trim()
        .split(/\s+/)[0]?.toLowerCase() === 'afk'

await globalThis.processAfkMessage?.(sock, msg, {
    chat,
    sender,
    userName: msg.pushName || sender.split('@')[0],
    botId,
    isAfkCommand: afkCommand
})

const contenido = msg.message || {}

if (contenido.audioStickerMessage || contenido.stickerMessage) {
    const sticker =
        contenido.audioStickerMessage?.message?.stickerMessage ||
        contenido.stickerMessage

    console.log('[STICKER RECIBIDO]', Object.keys(contenido))
    console.log('[CAMPOS STICKER]', Object.keys(sticker || {}))
    console.log('[TIENE AUDIO]', Boolean(sticker?.audioMessage))
}

// ─── SOLO COMANDOS ───
if (!text.startsWith(PREFIX)) continue

const args = text.slice(PREFIX.length).trim().split(/\s+/)

command = (args.shift() || '').toLowerCase()
const commandText = args.join(' ')

if (!command) continue

            const ownerJids = getOwnerJids(sock)

            const isOwner =
                msg.key.fromMe ||
                ownerJids.has(normalizarJid(sender))

            const privateMode = privateModes.get(botId) === true

            if (privateMode && !isOwner) continue

            const plugin = plugins.get(command)

            if (!plugin) {
                console.log(
                    chalk.red('[UNKNOWN COMMAND]'),
                    chalk.white(`Bot: ${botId}`),
                    chalk.gray('|'),
                    chalk.yellow(`Usuario: ${msg.pushName || sender}`),
                    chalk.gray('|'),
                    chalk.magenta(`Comando: ${PREFIX}${command}`)
                )

                continue
            }

            const isGroup = chat.endsWith('@g.us')

            userName =
                msg.pushName ||
                sender.split('@')[0]

            let metadata = null

            if (isGroup) {
                try {
                    metadata = await sock.groupMetadata(chat)
                    groupName = metadata.subject || 'Grupo'
                    cache.groupMeta.set(chat, metadata)
                } catch {
                    groupName = 'Grupo'
                }
            }

            // ─── PERMISOS ───
            const isAdmin = isGroup
                ? esAdministrador(metadata, sender)
                : false

            const isBotMessage = esMensajeDelBot(
                sock,
                msg,
                sender
            )

            // ─── MODO ADMIN ───
            if (isGroup && !isAdmin && !isBotMessage) {
                const modosAdmin = cargarModosAdmin()

                if (modosAdmin[chat] === true) {
                    const categorias = Array.isArray(plugin.tags)
                        ? plugin.tags
                        : []

                    const esCategoriaGrupo = categorias.some(tag =>
                        String(tag).toLowerCase() === 'grupo'
                    )

                    if (!esCategoriaGrupo) {
                        console.log(
                            chalk.red('[MODO ADMIN BLOQUEADO]'),
                            chalk.white(`Bot: ${botId}`),
                            chalk.gray('|'),
                            chalk.yellow(`Grupo: ${groupName}`),
                            chalk.gray('|'),
                            chalk.green(`Usuario: ${userName}`),
                            chalk.gray('|'),
                            chalk.magenta(`Comando: ${PREFIX}${command}`)
                        )

                        continue
                    }
                }
            }

            // ─── CONSOLA ───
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

            // ─── EJECUTAR PLUGIN ───
            try {
                await plugin(sock, msg, {
                    command,
                    args,
                    text: commandText,
                    rawText: originalText,
                    prefix: PREFIX,
                    chat,
                    sender,
                    userName,
                    groupName,
                    isGroup,
                    isOwner,
                    isAdmin,
                    privateMode,

                    setPrivateMode: value => {
                        if (!isOwner) return false

                        if (value) {
                            privateModes.set(botId, true)
                        } else {
                            privateModes.delete(botId)
                        }

                        savePrivateModes()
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
                showError('ERROR AL EJECUTAR COMANDO', error, {
                    bot: botId,
                    command: `${PREFIX}${command}`,
                    user: userName,
                    group: groupName
                })
            }

        } catch (error) {
            showError('ERROR AL PROCESAR MENSAJE', error, {
                bot: botId,
                command: command ? `${PREFIX}${command}` : 'Desconocido',
                user: userName || sender || 'Desconocido',
                group: groupName
            })
        }
    }
}

// ─── REGISTRAR SOCKET ───
function registerSocket(sock, botInfo = {}) {
    if (!sock || registeredSockets.has(sock)) {
        return sock
    }

    registeredSockets.add(sock)

    sock.ev.on('messages.upsert', async update => {
        await handleMessages(sock, update, botInfo)
    })

// WELCOME-BYE
sock.ev.on('group-participants.update', async update => {
    await globalThis.processWelcome?.(sock, update)
})

    sock.ev.on('connection.update', ({ connection, lastDisconnect }) => {
        const botId = getBotId(sock, botInfo)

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

// ─── REGISTRAR SUBBOT ───
function registerSubBot(subSock, id) {
    registerSocket(subSock, {
        id,
        isPrincipal: false,
        isSubBot: true
    })
}

// ─── INICIAR BOT ───
async function startBot() {
    await loadPlugins()

    console.log(
        chalk.yellow('\n[PRIVATE MODE] Estados recuperados:'),
        chalk.white(privateModes.size)
    )

    console.log(
        chalk.yellow('\n[MODO ADMIN] Estados recuperados:'),
        chalk.white(
            Object.values(cargarModosAdmin()).filter(Boolean).length
        )
    )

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
    showError('ERROR AL INICIAR BOT', error, {
        bot: 'VIP BOT'
    })

    process.exitCode = 1
})