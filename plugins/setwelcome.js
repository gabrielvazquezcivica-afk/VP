import fs from 'fs'
import path from 'path'
import pino from 'pino'
import { downloadMediaMessage } from '@whiskeysockets/baileys'

const DB_FILE = './database/welcome.json'
const MEDIA_DIR = './database/welcome-media'

function ensureDB() {
    fs.mkdirSync(MEDIA_DIR, { recursive: true })

    if (!fs.existsSync(DB_FILE)) {
        fs.writeFileSync(DB_FILE, '{}')
    }
}

function readDB() {
    ensureDB()

    try {
        return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))
    } catch {
        return {}
    }
}

function writeDB(db) {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2))
}

function cleanJid(jid = '') {
    return jid.split(':')[0]
}

async function isAdmin(sock, jid, sender) {
    try {
        const metadata = await sock.groupMetadata(jid)

        const participant = metadata.participants.find(
            p => cleanJid(p.id) === cleanJid(sender)
        )

        return !!participant?.admin
    } catch {
        return false
    }
}

function unwrapMessage(message) {
    let current = message

    while (current) {
        if (current.ephemeralMessage?.message) {
            current = current.ephemeralMessage.message
        } else if (current.viewOnceMessage?.message) {
            current = current.viewOnceMessage.message
        } else if (current.viewOnceMessageV2?.message) {
            current = current.viewOnceMessageV2.message
        } else if (current.documentWithCaptionMessage?.message) {
            current = current.documentWithCaptionMessage.message
        } else {
            break
        }
    }

    return current || {}
}

function getMedia(message) {
    const content = unwrapMessage(message)

    if (content.imageMessage) {
        return {
            key: 'visual',
            type: 'image',
            message: content.imageMessage
        }
    }

    if (content.videoMessage) {
        const video = content.videoMessage

        return {
            key: 'visual',
            type: video.gifPlayback ? 'gif' : 'video',
            message: video
        }
    }

    if (content.audioMessage) {
        return {
            key: 'audio',
            type: 'audio',
            message: content.audioMessage
        }
    }

    return null
}

function getCaption(message) {
    const content = unwrapMessage(message)

    return (
        content.imageMessage?.caption ||
        content.videoMessage?.caption ||
        content.documentMessage?.caption ||
        ''
    )
}

function getQuoted(msg, chat, sender) {
    const content = unwrapMessage(msg.message)
    const context =
        content.extendedTextMessage?.contextInfo ||
        content.imageMessage?.contextInfo ||
        content.videoMessage?.contextInfo ||
        content.audioMessage?.contextInfo

    if (!context?.quotedMessage) return null

    return {
        key: {
            remoteJid: chat,
            id: context.stanzaId,
            participant: context.participant || sender,
            fromMe: false
        },
        message: context.quotedMessage
    }
}

function getCommandText(rawText, prefix = '.', command = 'setwelcome') {
    const text = String(rawText || '').trim()

    const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const regex = new RegExp(`^${escaped}${command}(?:\\s+|$)`, 'i')

    return text.replace(regex, '').trim()
}

function getCurrentMedia(msg) {
    const content = unwrapMessage(msg.message)

    return {
        key: {
            remoteJid: msg.key.remoteJid,
            id: msg.key.id,
            participant: msg.key.participant,
            fromMe: msg.key.fromMe
        },
        message: content
    }
}

const handler = async (sock, msg, {
    chat,
    sender,
    isGroup,
    rawText,
    prefix = '.',
    command
}) => {
    if (!isGroup) {
        return sock.sendMessage(chat, {
            text: 'Este comando solamente funciona en grupos.'
        }, { quoted: msg })
    }

    if (!await isAdmin(sock, chat, sender)) {
        return sock.sendMessage(chat, {
            text: '*𝘚𝘰𝘭𝘰 𝘭𝘰𝘴 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳𝘦𝘴 𝘱𝘶𝘦𝘥𝘦𝘯 𝘶𝘴𝘢𝘳 𝘦𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰.*'
        }, { quoted: msg })
    }

    const db = readDB()

    db[chat] ??= {
        enabled: true,
        welcome: '',
        bye: '',
        welcomeMedia: { visual: null, audio: null },
        byeMedia: { visual: null, audio: null }
    }

    const config = db[chat]

    config.welcomeMedia ??= { visual: null, audio: null }

    const quoted = getQuoted(msg, chat, sender)
    const current = getCurrentMedia(msg)

    const media = getMedia(quoted?.message || current.message)

    const extraText = getCommandText(
        rawText || '',
        prefix,
        command || 'setwelcome'
    )

    if (media) {
        const target = quoted || current

        let buffer

        try {
            buffer = await downloadMediaMessage(
                target,
                'buffer',
                {},
                {
                    logger: pino({ level: 'silent' }),
                    reuploadRequest: sock.updateMediaMessage
                }
            )
        } catch (error) {
            console.error('Error descargando multimedia:', error)

            return sock.sendMessage(chat, {
                text: 'No pude descargar ese archivo multimedia. Inténtalo de nuevo.'
            }, { quoted: msg })
        }

        const mimetype = media.message.mimetype || (
            media.type === 'image'
                ? 'image/jpeg'
                : media.type === 'audio'
                    ? 'audio/mpeg'
                    : 'video/mp4'
        )

        const extension = media.type === 'image'
            ? (mimetype.includes('png') ? 'png' : 'jpg')
            : media.type === 'audio'
                ? (mimetype.includes('ogg') ? 'ogg' : 'mp3')
                : 'mp4'

        const filename = `${cleanJid(chat).replace(/[^a-zA-Z0-9]/g, '_')}-${media.key}.${extension}`
        const filepath = path.join(MEDIA_DIR, filename)

        const oldMedia = config.welcomeMedia[media.key]

        fs.writeFileSync(filepath, buffer)

        config.welcomeMedia[media.key] = {
            path: filepath,
            type: media.type,
            mimetype,
            caption: getCaption(target.message)
        }

        // Solo reemplaza el archivo del mismo espacio multimedia.
        // El audio y el contenido visual se conservan por separado.
        if (oldMedia?.path && oldMedia.path !== filepath && fs.existsSync(oldMedia.path)) {
            try {
                fs.unlinkSync(oldMedia.path)
            } catch {}
        }

        if (extraText) config.welcome = extraText

        writeDB(db)

        return sock.sendMessage(chat, {
            text:
                `✓ Configuración de bienvenida actualizada.\n\n` +
                `Archivo: ${media.type === 'gif' ? 'GIF' : media.type === 'image' ? 'Imagen' : media.type === 'video' ? 'Video' : 'Audio'}\n` +
                `El otro tipo de multimedia y el texto se conservarán.`
        }, { quoted: msg })
    }

    if (extraText) {
        config.welcome = extraText
        writeDB(db)

        return sock.sendMessage(chat, {
            text: '✓ El texto de bienvenida fue actualizado. Los archivos multimedia se conservaron.'
        }, { quoted: msg })
    }

    return sock.sendMessage(chat, {
        text:
            'Responde a una imagen, GIF, video o audio con .setwelcome para configurarlo.\n\n' +
            'También puedes escribir:\n.setwelcome Tu texto de bienvenida'
    }, { quoted: msg })
}

handler.command = ['setwelcome']
handler.help = ['setwelcome']
handler.tags = ['grupo']
handler.group = true
handler.menu = true

export default handler