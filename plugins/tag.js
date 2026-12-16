
import { downloadContentFromMessage } from '@whiskeysockets/baileys'

function limpiarJid(jid = '') {
    return String(jid)
        .replace(/:\d+@/, '@')
        .trim()
}

function obtenerIds(...valores) {
    return valores
        .flat()
        .filter(Boolean)
        .map(limpiarJid)
}

function footer(nombreGrupo) {
    return `\n\n> ${nombreGrupo}`
}

function obtenerMensaje(m) {
    let message = m.message || {}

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

const handler = {}

handler.run = async (sock, m, args = []) => {
    const from = m.key.remoteJid

    if (!from?.endsWith('@g.us')) {
        return sock.sendMessage(
            from,
            {
                text: '*𝘌𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰 𝘴𝘰𝘭𝘰 𝘧𝘶𝘯𝘤𝘪𝘰𝘯𝘢 𝘦𝘯 𝘨𝘳𝘶𝘱𝘰𝘴.*'
            },
            { quoted: m }
        )
    }

    let metadata

    try {
        metadata = await sock.groupMetadata(from)
    } catch (error) {
        console.error('[N] Error obteniendo grupo:', error)

        return sock.sendMessage(
            from,
            {
                text: '*𝘕𝘰 𝘱𝘶𝘥𝘦 𝘰𝘣𝘵𝘦𝘯𝘦𝘳 𝘭𝘢 𝘪𝘯𝘧𝘰𝘳𝘮𝘢𝘤𝘪𝘰́𝘯 𝘥𝘦𝘭 𝘨𝘳𝘶𝘱𝘰.*'
            },
            { quoted: m }
        )
    }

    const participantes = metadata.participants || []

    // El propio bot o subbot puede ejecutar el comando.
    const esBot = Boolean(m.key.fromMe)

    // Identificar al usuario que ejecutó el comando.
    const senderIds = obtenerIds(
        m.key.participant,
        m.key.participantAlt,
        m.participant,
        m.sender,
        m.senderLid
    )

    const userInfo = participantes.find(p => {
        const ids = obtenerIds(
            p.id,
            p.jid,
            p.lid,
            p.phoneNumber
        )

        return ids.some(id => senderIds.includes(id))
    })

    const isAdmin =
        userInfo?.admin === 'admin' ||
        userInfo?.admin === 'superadmin'

    // Solo administradores humanos o el propio bot.
    if (!esBot && !isAdmin) {
        return sock.sendMessage(
            from,
            {
                text: '*𝘚𝘰𝘭𝘰 𝘭𝘰𝘴 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳𝘦𝘴 𝘱𝘶𝘦𝘥𝘦𝘯 𝘶𝘴𝘢𝘳 𝘦𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰.*'
            },
            { quoted: m }
        )
    }

    // Obtener participantes para las menciones.
    const mentions = participantes
        .map(p => limpiarJid(p.id || p.jid))
        .filter(Boolean)

    // Obtener contenido del mensaje.
    const message = obtenerMensaje(m)

    const body =
        message.conversation ||
        message.extendedTextMessage?.text ||
        message.imageMessage?.caption ||
        message.videoMessage?.caption ||
        message.documentMessage?.caption ||
        ''

    const text = body.replace(/^\.?n\s*/i, '').trim()

    // Mensaje citado.
    const quoted =
        message.extendedTextMessage
            ?.contextInfo
            ?.quotedMessage

    const nombreGrupo = metadata.subject || 'Grupo'

    // .n <texto>
    if (text) {
        return sock.sendMessage(
            from,
            {
                text: `${text}${footer(nombreGrupo)}`,
                mentions
            },
            { quoted: m }
        )
    }

    // .n respondiendo a un mensaje.
    if (quoted) {
        const quotedMsg = obtenerMensaje({
            message: quoted
        })

        const type = Object.keys(quotedMsg)[0]
        const contenido = quotedMsg[type]

        if (!type) {
            return sock.sendMessage(
                from,
                {
                    text: '*𝘕𝘰 𝘱𝘶𝘥𝘦 𝘪𝘥𝘦𝘯𝘵𝘪𝘧𝘪𝘤𝘢𝘳 𝘦𝘭 𝘮𝘦𝘯𝘴𝘢𝘫𝘦 𝘤𝘪𝘵𝘢𝘥𝘰.*'
                },
                { quoted: m }
            )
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
            ) + footer(nombreGrupo)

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

            const buffer = Buffer.concat(chunks)

            msg[mediaType] = buffer

            if (
                mediaType === 'image' ||
                mediaType === 'video' ||
                mediaType === 'document'
            ) {
                msg.caption = (
                    contenido?.caption || ''
                ) + footer(nombreGrupo)
            }

            if (mediaType === 'audio') {
                msg.ptt = contenido?.ptt || false
                msg.mimetype =
                    contenido?.mimetype || 'audio/mp4'
            }

            if (mediaType === 'document') {
                msg.fileName =
                    contenido?.fileName || 'archivo'

                msg.mimetype =
                    contenido?.mimetype ||
                    'application/octet-stream'
            }

            if (mediaType === 'sticker') {
                msg.mimetype = 'image/webp'
            }
        }

        msg.mentions = mentions

        return sock.sendMessage(
            from,
            msg,
            { quoted: m }
        )
    }

    return sock.sendMessage(
        from,
        {
            text: '*𝘜𝘴𝘢: .n texto o responde a un mensaje con .n*'
        },
        { quoted: m }
    )
}

handler.command = ['n']
handler.help = ['n <texto>']
handler.tags = ['grupo']
handler.menu = true
handler.group = true
handler.admin = true

export default handler
