
import { downloadContentFromMessage } from '@whiskeysockets/baileys'

function limpiarJid(jid = '') {
    return String(jid).replace(/:\d+@/, '@').trim()
}

function obtenerMensaje(m) {
    let message = m?.message || {}

    while (message.ephemeralMessage || message.documentWithCaptionMessage) {
        message =
            message.ephemeralMessage?.message ||
            message.documentWithCaptionMessage?.message ||
            {}
    }

    return message
}

const handler = async (sock, m, { chat, rawText = '' } = {}) => {
    chat = chat || m.key.remoteJid

    const enviar = (contenido, opciones = {}) =>
        sock.sendMessage(chat, contenido, { ...opciones, quoted: m })

    if (!chat?.endsWith('@g.us')) {
        return enviar({
            text: '*𝘌𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰 𝘴𝘰𝘭𝘰 𝘧𝘶𝘯𝘤𝘪𝘰𝘯𝘢 𝘦𝘯 𝘨𝘳𝘶𝘱𝘰𝘴.*'
        })
    }

    let metadata

    try {
        metadata = await sock.groupMetadata(chat)
    } catch (error) {
        console.error('[N] Error:', error)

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
    ].filter(Boolean).map(limpiarJid)

    const userInfo = participantes.find(p => {
        const ids = [
            p.id,
            p.jid,
            p.lid,
            p.phoneNumber
        ].filter(Boolean).map(limpiarJid)

        return ids.some(id => senderIds.includes(id))
    })

    const isAdmin =
        userInfo?.admin === 'admin' ||
        userInfo?.admin === 'superadmin'

    if (!esBot && !isAdmin) {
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
    const texto = original.replace(/^\.n[ \t]?/i, '')

    const contextInfo =
        message.extendedTextMessage?.contextInfo ||
        message.imageMessage?.contextInfo ||
        message.videoMessage?.contextInfo ||
        message.documentMessage?.contextInfo

    const quoted = contextInfo?.quotedMessage
    const nombreGrupo = metadata.subject || 'Grupo'
    const footer = `\n\n> ${nombreGrupo}`

    if (texto.trim().length) {
        return enviar({
            text: texto + footer,
            mentions
        })
    }

    if (quoted) {
        const quotedMessage = obtenerMensaje({ message: quoted })

        const contenido =
            quotedMessage.conversation ||
            quotedMessage.extendedTextMessage?.text

        if (contenido) {
            return enviar({
                text: contenido + footer,
                mentions
            })
        }

        const tipos = [
            'imageMessage',
            'videoMessage',
            'audioMessage',
            'stickerMessage',
            'documentMessage'
        ]

        for (const tipo of tipos) {
            const media = quotedMessage[tipo]
            if (!media) continue

            try {
                const stream = await downloadContentFromMessage(
                    media,
                    tipo.replace('Message', '')
                )

                let buffer = Buffer.alloc(0)

                for await (const chunk of stream) {
                    buffer = Buffer.concat([buffer, chunk])
                }

                const contenidoMedia = {
                    imageMessage: { image: buffer },
                    videoMessage: { video: buffer },
                    audioMessage: {
                        audio: buffer,
                        mimetype: media.mimetype || 'audio/mpeg',
                        ptt: media.ptt || false
                    },
                    stickerMessage: { sticker: buffer },
                    documentMessage: {
                        document: buffer,
                        mimetype: media.mimetype || 'application/octet-stream',
                        fileName: media.fileName || 'archivo'
                    }
                }[tipo]

                return enviar({
                    ...contenidoMedia,
                    caption: tipo === 'imageMessage' ||
                        tipo === 'videoMessage'
                        ? footer.trim()
                        : undefined,
                    mentions
                })
            } catch (error) {
                console.error('[N] Error multimedia:', error)
                return enviar({
                    text: '*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘳𝘦𝘦𝘯𝘷𝘪𝘢𝘳 𝘦𝘭 𝘢𝘳𝘤𝘩𝘪𝘷𝘰.*'
                })
            }
        }
    }

    return enviar({
        text: '*𝘜𝘴𝘢: .n texto o responde a un mensaje con .n*'
    })
}

handler.command = ['n']
handler.help = ['n <texto>']
handler.tags = ['grupo']
handler.menu = true
handler.group = true
handler.admin = true

export default handler
