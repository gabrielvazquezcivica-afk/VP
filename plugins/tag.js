
import { downloadContentFromMessage } from '@whiskeysockets/baileys'

function limpiarJid(jid = '') {
    return String(jid).replace(/:\d+@/, '@').trim()
}

function obtenerMensaje(m) {
    let message = m?.message || {}

    while (
        message.ephemeralMessage ||
        message.viewOnceMessage ||
        message.viewOnceMessageV2 ||
        message.viewOnceMessageV2Extension ||
        message.documentWithCaptionMessage
    ) {
        message =
            message.ephemeralMessage?.message ||
            message.viewOnceMessage?.message ||
            message.viewOnceMessageV2?.message ||
            message.viewOnceMessageV2Extension?.message ||
            message.documentWithCaptionMessage?.message ||
            {}
    }

    return message
}

const handler = async (sock, m, { chat, rawText = '' } = {}) => {
    chat = chat || m.key.remoteJid

    if (!chat?.endsWith('@g.us')) {
        return sock.sendMessage(chat, {
            text: '*𝘌𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰 𝘴𝘰𝘭𝘰 𝘧𝘶𝘯𝘤𝘪𝘰𝘯𝘢 𝘦𝘯 𝘨𝘳𝘶𝘱𝘰𝘴.*'
        }, { quoted: m })
    }

    let metadata

    try {
        metadata = await sock.groupMetadata(chat)
    } catch (error) {
        console.error('[N] Error:', error)

        return sock.sendMessage(chat, {
            text: '*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘰𝘣𝘵𝘦𝘯𝘦𝘳 𝘭𝘢 𝘪𝘯𝘧𝘰𝘳𝘮𝘢𝘤𝘪𝘰́𝘯 𝘥𝘦𝘭 𝘨𝘳𝘶𝘱𝘰.*'
        }, { quoted: m })
    }

    const participantes = metadata.participants || []

    const esBot = m.key.fromMe === true

    const senderIds = [
        m.key.participant,
        m.key.participantAlt,
        m.participant,
        m.sender,
        m.senderLid
    ]
        .filter(Boolean)
        .map(limpiarJid)

    const userInfo = participantes.find(p => {
        const ids = [
            p.id,
            p.jid,
            p.lid,
            p.phoneNumber
        ]
            .filter(Boolean)
            .map(limpiarJid)

        return ids.some(id => senderIds.includes(id))
    })

    const isAdmin =
        userInfo?.admin === 'admin' ||
        userInfo?.admin === 'superadmin'

    if (!esBot && !isAdmin) {
        return sock.sendMessage(chat, {
            text: '*𝘚𝘰𝘭𝘰 𝘭𝘰𝘴 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳𝘦𝘴 𝘱𝘶𝘦𝘥𝘦𝘯 𝘶𝘴𝘢𝘳 𝘦𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰.*'
        }, { quoted: m })
    }

    const mentions = participantes
        .map(p => p.id || p.jid)
        .filter(Boolean)

    const message = obtenerMensaje(m)

    const body =
        message.conversation ||
        message.extendedTextMessage?.text ||
        message.imageMessage?.caption ||
        message.videoMessage?.caption ||
        message.documentMessage?.caption ||
        ''

    // Obtener el texto original sin reconstruirlo con args
    const original = rawText || body

    // Quitar solamente el comando y un espacio separador
    const texto = original.replace(/^\.n[ \t]?/i, '')

    const quoted =
        message.extendedTextMessage
            ?.contextInfo
            ?.quotedMessage

    const nombreGrupo = metadata.subject || 'Grupo'
    const footer = `\n\n> ${nombreGrupo}`

    // .n texto
    if (texto.trim().length) {
        return sock.sendMessage(chat, {
            text: texto + footer,
            mentions
        }, { quoted: m })
    }

    // .n respondiendo a un mensaje
    if (quoted) {
        const quotedMsg = obtenerMensaje({
            message: quoted
        })

        const type = Object.keys(quotedMsg)[0]
        const contenido = quotedMsg[type]

        if (!type) {
            return sock.sendMessage(chat, {
                text: '*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘪𝘥𝘦𝘯𝘵𝘪𝘧𝘪𝘤𝘢𝘳 𝘦𝘭 𝘮𝘦𝘯𝘴𝘢𝘫𝘦.*'
            }, { quoted: m })
        }

        let msg = {}

        if (
            type === 'conversation' ||
            type === 'extendedTextMessage'
        ) {
            msg.text = (
                quotedMsg.conversation ||
                quotedMsg.extendedTextMessage?.text ||
                ''
            ) + footer
        } else {
            const mediaType = type.replace('Message', '')

            const stream = await downloadContentFromMessage(
                contenido,
                mediaType
            )

            const chunks = []

            for await (const chunk of stream) {
                chunks.push(chunk)
            }

            msg[mediaType] = Buffer.concat(chunks)

            if (
                ['image', 'video', 'document'].includes(mediaType)
            ) {
                msg.caption = (contenido?.caption || '') + footer
            }

            if (mediaType === 'audio') {
                msg.ptt = contenido?.ptt || false
                msg.mimetype = contenido?.mimetype || 'audio/mp4'
            }

            if (mediaType === 'document') {
                msg.fileName = contenido?.fileName || 'archivo'
                msg.mimetype =
                    contenido?.mimetype ||
                    'application/octet-stream'
            }

            if (mediaType === 'sticker') {
                msg.mimetype = 'image/webp'
            }
        }

        msg.mentions = mentions

        return sock.sendMessage(chat, msg, {
            quoted: m
        })
    }

    return sock.sendMessage(chat, {
        text: '*𝘜𝘴𝘢: .n texto o responde a un mensaje con .n*'
    }, { quoted: m })
}

handler.command = ['n']
handler.help = ['n <texto>']
handler.tags = ['grupo']
handler.menu = true
handler.group = true
handler.admin = true

export default handler
