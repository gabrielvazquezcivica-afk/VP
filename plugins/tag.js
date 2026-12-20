
import { downloadContentFromMessage } from '@whiskeysockets/baileys'

function limpiarJid(jid = '') {
    return String(jid).replace(/:\d+@/, '@').trim()
}

function obtenerMensaje(m) {
    let message = m?.message || {}

    while (
        message.ephemeralMessage ||
        message.documentWithCaptionMessage
    ) {
        message =
            message.ephemeralMessage?.message ||
            message.documentWithCaptionMessage?.message ||
            {}
    }

    return message
}

const ejecutarN = async (sock, m, {
    chat,
    rawText = '',
    esPlus = false
} = {}) => {
    chat = chat || m.key.remoteJid

    const enviar = (contenido, opciones = {}) =>
        sock.sendMessage(chat, contenido, {
            ...opciones,
            quoted: m
        })

    if (!chat?.endsWith('@g.us')) {
        if (esPlus) return

        return enviar({
            text: '*𝘌𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰 𝘴𝘰𝘭𝘰 𝘧𝘶𝘯𝘤𝘪𝘰𝘯𝘢 𝘦𝘯 𝘨𝘳𝘶𝘱𝘰𝘴.*'
        })
    }

    let metadata

    try {
        metadata = await sock.groupMetadata(chat)
    } catch (error) {
        console.error('[N] Error:', error)

        if (esPlus) return

        return enviar({
            text: '*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘰𝘣𝘵𝘦𝘯𝘦𝘳 𝘭𝘢 𝘪𝘯𝘧𝘰𝘳𝘮𝘢𝘤𝘪𝘰́𝘯 𝘥𝘦𝘭 𝘨𝘳𝘶𝘱𝘰.*'
        })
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
        if (esPlus) return

        return enviar({
            text: '*𝘚𝘰𝘭𝘰 𝘭𝘰𝘴 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳𝘦𝘴 𝘱𝘶𝘦𝘥𝘦𝘯 𝘶𝘴𝘢𝘳 𝘦𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰.*'
        })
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

    const original = rawText || body

    const texto = esPlus
    ? original.trim()
    : original.replace(/^\.n[ \t]?/i, '').trim()

    const contextInfo =
        message.extendedTextMessage?.contextInfo ||
        message.imageMessage?.contextInfo ||
        message.videoMessage?.contextInfo ||
        message.documentMessage?.contextInfo

    const quoted = contextInfo?.quotedMessage

    const nombreGrupo = metadata.subject || 'Grupo'
    const footer = `\n\n> ${nombreGrupo}`

    // .n texto
    if (texto.trim().length) {
        return enviar({
            text: texto + footer,
            mentions
        })
    }

    // .n o +n respondiendo a un mensaje
    if (quoted) {
        const quotedMsg = obtenerMensaje({
            message: quoted
        })

        const type = Object.keys(quotedMsg)[0]
        const contenido = quotedMsg[type]

        if (!type) {
            return enviar({
                text: '*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘪𝘥𝘦𝘯𝘵𝘪𝘧𝘪𝘤𝘢𝘳 𝘦𝘭 𝘮𝘦𝘯𝘴𝘢𝘫𝘦.*'
            })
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

        return enviar(msg)
    }

    // Aviso de uso: solamente para .n
    if (!esPlus) {
        return enviar({
            text: '*𝘜𝘴𝘢: .n texto o responde a un mensaje con .n*'
        })
    }
}

const handler = async (sock, m, {
    chat,
    rawText = ''
} = {}) => {
    return ejecutarN(sock, m, {
        chat,
        rawText,
        esPlus: false
    })
}

// Disparadores +1, +2, +3...
globalThis.processNPlus = async (sock, m, {
    chat,
    rawText = ''
} = {}) => {
    const disparador = rawText.trim()

    if (!/^\+\d+$/.test(disparador)) return

    return ejecutarN(sock, m, {
        chat,
        rawText: disparador,
        esPlus: true
    })
}

handler.command = ['n']
handler.help = ['n <texto>']
handler.tags = ['grupo']
handler.menu = true
handler.group = true
handler.admin = true

export default handler
