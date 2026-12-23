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
            type: 'image',
            message: content.imageMessage
        }
    }

    if (content.videoMessage) {
        return {
            type: content.videoMessage.gifPlayback ? 'gif' : 'video',
            message: content.videoMessage
        }
    }

    return null
}

function getCaption(message) {
    const content = unwrapMessage(message)

    return (
        content.imageMessage?.caption ||
        content.videoMessage?.caption ||
        ''
    )
}

function getQuoted(msg, chat, sender) {
    const content = unwrapMessage(msg.message)

    const context =
        content.extendedTextMessage?.contextInfo ||
        content.imageMessage?.contextInfo ||
        content.videoMessage?.contextInfo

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

function getCommandText(rawText, prefix, command) {
    const escaped = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const regex = new RegExp(`^${escaped}${command}(?:\\s+|$)`, 'i')

    return String(rawText || '').replace(regex, '').trim()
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
        welcomeMedia: null,
        byeMedia: null
    }

    const config = db[chat]

    const quoted = getQuoted(msg, chat, sender)
    const current = {
        key: msg.key,
        message: unwrapMessage(msg.message)
    }

    const media = getMedia(quoted?.message || current.message)

    const extraText = getCommandText(
        rawText,
        prefix,
        command || 'setwelcome'
    )

    // CONFIGURAR MULTIMEDIA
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
                text: 'No pude descargar ese archivo multimedia.'
            }, { quoted: msg })
        }

        const mimetype = media.message.mimetype || (
            media.type === 'image' ? 'image/jpeg' : 'video/mp4'
        )

        const extension = media.type === 'image'
            ? (mimetype.includes('png') ? 'png' : 'jpg')
            : 'mp4'

        const filename =
            `${cleanJid(chat).replace(/[^a-zA-Z0-9]/g, '_')}-welcome.${extension}`

        const filepath = path.join(MEDIA_DIR, filename)

        const oldMedia = config.welcomeMedia

        fs.writeFileSync(filepath, buffer)

        config.welcomeMedia = {
            path: filepath,
            type: media.type,
            mimetype,
            caption: getCaption(target.message)
        }

        if (
            oldMedia?.path &&
            oldMedia.path !== filepath &&
            fs.existsSync(oldMedia.path)
        ) {
            try {
                fs.unlinkSync(oldMedia.path)
            } catch {}
        }

        writeDB(db)

        return sock.sendMessage(chat, {
            text: `✓ Multimedia de bienvenida actualizada.\n\nTipo: ${media.type.toUpperCase()}\nEl texto de bienvenida se conservó.`
        }, { quoted: msg })
    }

    // CONFIGURAR TEXTO
    if (extraText) {
        config.welcome = extraText
        writeDB(db)

        return sock.sendMessage(chat, {
            text: '✓ Texto de bienvenida actualizado. La multimedia se conservó.'
        }, { quoted: msg })
    }

    return sock.sendMessage(chat, {
        text:
            'Responde a una imagen, GIF o video con .setwelcome para configurarlo.\n\n' +
            'También puedes escribir:\n.setwelcome Tu texto de bienvenida'
    }, { quoted: msg })
}

handler.command = ['setwelcome']
handler.help = ['setwelcome']
handler.tags = ['grupo']
handler.group = true
handler.menu = true

export default handler