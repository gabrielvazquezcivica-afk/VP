import fs from 'node:fs'
import path from 'node:path'
import { downloadMediaMessage } from '@whiskeysockets/baileys'

const DB_FILE = './database/welcome.json'
const MEDIA_DIR = './database/welcome-media'

function cargarDB() {
    try {
        fs.mkdirSync('./database', { recursive: true })
        if (!fs.existsSync(DB_FILE)) fs.writeFileSync(DB_FILE, '{}')
        return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))
    } catch {
        return {}
    }
}

function guardarDB(db) {
    fs.mkdirSync('./database', { recursive: true })
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2))
}

function limpiarJid(jid = '') {
    return String(jid).replace(/:\d+@/, '@').trim()
}

function esAdmin(metadata, sender) {
    const participante = metadata.participants?.find(p =>
        [p.id, p.jid, p.lid, p.phoneNumber]
            .filter(Boolean)
            .map(limpiarJid)
            .includes(limpiarJid(sender))
    )

    return ['admin', 'superadmin'].includes(participante?.admin)
}

function obtenerMedia(msg) {
    const message = msg.message || {}
    const tipos = ['imageMessage', 'videoMessage', 'audioMessage']

    for (const tipo of tipos) {
        if (message[tipo]) {
            return { message: msg, media: message[tipo] }
        }
    }

    const context = message.extendedTextMessage?.contextInfo
    if (!context?.quotedMessage) return null

    const quoted = context.quotedMessage

    for (const tipo of tipos) {
        if (quoted[tipo]) {
            return {
                message: {
                    key: {
                        remoteJid: msg.key.remoteJid,
                        id: context.stanzaId,
                        participant: context.participant,
                        fromMe: false
                    },
                    message: quoted
                },
                media: quoted[tipo]
            }
        }
    }

    return null
}

function tipoMedia(mimetype) {
    if (mimetype?.startsWith('image/')) return 'image'
    if (mimetype?.startsWith('video/')) return 'video'
    if (mimetype?.startsWith('audio/')) return 'audio'
    return null
}

function extensionMedia(mimetype) {
    const extensiones = {
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/webp': 'webp',
        'image/gif': 'gif',
        'video/mp4': 'mp4',
        'audio/mpeg': 'mp3',
        'audio/ogg': 'ogg',
        'audio/opus': 'ogg',
        'audio/mp4': 'm4a',
        'audio/wav': 'wav'
    }

    return extensiones[mimetype] || null
}

const handler = async (sock, msg, { chat, sender } = {}) => {
    chat = chat || msg.key.remoteJid
    sender = sender || msg.key.participant || msg.key.remoteJid

    const enviar = text =>
        sock.sendMessage(chat, { text }, { quoted: msg })

    if (!chat?.endsWith('@g.us')) {
        return enviar('*𝘌𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰 𝘴𝘰𝘭𝘰 𝘧𝘶𝘯𝘤𝘪𝘰𝘯𝘢 𝘦𝘯 𝘨𝘳𝘶𝘱𝘰𝘴.*')
    }

    let metadata

    try {
        metadata = await sock.groupMetadata(chat)
    } catch {
        return enviar('*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘰𝘣𝘵𝘦𝘯𝘦𝘳 𝘭𝘢 𝘪𝘯𝘧𝘰𝘳𝘮𝘢𝘤𝘪𝘰́𝘯 𝘥𝘦𝘭 𝘨𝘳𝘶𝘱𝘰.*')
    }

    if (!esAdmin(metadata, sender)) {
        return enviar('*𝘚𝘰𝘭𝘰 𝘭𝘰𝘴 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳𝘦𝘴 𝘱𝘶𝘦𝘥𝘦𝘯 𝘶𝘴𝘢𝘳 𝘦𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰.*')
    }

    const encontrado = obtenerMedia(msg)
    const db = cargarDB()
    const config = db[chat] || {}

    // Si hay archivo, se configura el archivo multimedia.
    if (encontrado) {
        const { message, media } = encontrado
        const type = tipoMedia(media.mimetype)
        const extension = extensionMedia(media.mimetype)

        if (!type || !extension) {
            return enviar('*𝘌𝘴𝘵𝘦 𝘧𝘰𝘳𝘮𝘢𝘵𝘰 𝘥𝘦 𝘢𝘳𝘤𝘩𝘪𝘷𝘰 𝘯𝘰 𝘦𝘴 𝘷𝘢́𝘭𝘪𝘥𝘰.*')
        }

        try {
            const buffer = await downloadMediaMessage(
                message,
                'buffer',
                {},
                { logger: console }
            )

            fs.mkdirSync(MEDIA_DIR, { recursive: true })

            const file = `welcome-${chat.replace(/[^a-zA-Z0-9]/g, '_')}.${extension}`
            const filePath = path.join(MEDIA_DIR, file)

            fs.writeFileSync(filePath, buffer)

            config.welcomeMedia = {
                path: filePath,
                type,
                mimetype: media.mimetype,
                gif: media.mimetype.includes('gif')
            }

            db[chat] = config
            guardarDB(db)

            return enviar('*𝘌𝘭 𝘢𝘳𝘤𝘩𝘪𝘷𝘰 𝘥𝘦 𝘣𝘪𝘦𝘯𝘷𝘦𝘯𝘪𝘥𝘢 𝘴𝘦 𝘨𝘶𝘢𝘳𝘥𝘰́ 𝘤𝘰𝘳𝘳𝘦𝘤𝘵𝘢𝘮𝘦𝘯𝘵𝘦.*')
        } catch (error) {
            console.error('[SETWELCOME] Error:', error)
            return enviar('*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘨𝘶𝘢𝘳𝘥𝘢𝘳 𝘦𝘭 𝘢𝘳𝘤𝘩𝘪𝘷𝘰.*')
        }
    }

    // Si no hay archivo, guardar el texto personalizado.
    const rawText = msg.message?.conversation ||
        msg.message?.extendedTextMessage?.text || ''

    const texto = rawText.replace(/^\s*\.setwelcome\b/i, '').trim()

    if (!texto) {
        return enviar(
            `*𝑺𝑬𝑻𝑾𝑬𝑳𝑪𝑶𝑴𝑬*

Puedes configurarlo de estas formas:

> .setwelcome Tu texto personalizado

O responde a una imagen, GIF, audio o video con:

> .setwelcome

Variables:
@user
@group
@desc`
        )
    }

    config.welcome = texto
    config.welcomeMedia = null

    db[chat] = config
    guardarDB(db)

    return enviar('*𝘌𝘭 𝘵𝘦𝘹𝘵𝘰 𝘥𝘦 𝘣𝘪𝘦𝘯𝘷𝘦𝘯𝘪𝘥𝘢 𝘴𝘦 𝘢𝘤𝘵𝘶𝘢𝘭𝘪𝘻𝘰́ 𝘤𝘰𝘳𝘳𝘦𝘤𝘵𝘢𝘮𝘦𝘯𝘵𝘦.*')
}

handler.command = ['setwelcome']
handler.help = ['setwelcome']
handler.tags = ['grupo']
handler.group = true
handler.menu = true

export default handler