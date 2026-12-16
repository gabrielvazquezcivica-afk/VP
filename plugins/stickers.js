
import { downloadContentFromMessage } from '@whiskeysockets/baileys'
import { toSticker } from '../lib/stickers.js'

async function descargar(contenido, tipo) {
    const stream = await downloadContentFromMessage(contenido, tipo)
    const chunks = []

    for await (const chunk of stream) {
        chunks.push(chunk)
    }

    return Buffer.concat(chunks)
}

function obtenerMedia(msg) {
    const m = msg.message || {}
    const contexto = m.extendedTextMessage?.contextInfo
    const citado = contexto?.quotedMessage

    if (citado?.imageMessage) {
        return { contenido: citado.imageMessage, tipo: 'image' }
    }

    if (citado?.videoMessage) {
        return { contenido: citado.videoMessage, tipo: 'video' }
    }

    if (m.imageMessage) {
        return { contenido: m.imageMessage, tipo: 'image' }
    }

    if (m.videoMessage) {
        return { contenido: m.videoMessage, tipo: 'video' }
    }

    return null
}

const handler = async (sock, msg, { chat }) => {
    try {
        const media = obtenerMedia(msg)

        if (!media) {
            return sock.sendMessage(chat, {
                text: '*𝘙𝘦𝘴𝘱𝘰𝘯𝘥𝘦 𝘢 𝘶𝘯𝘢 𝘪𝘮𝘢𝘨𝘦𝘯 𝘰 𝘷𝘪𝘥𝘦𝘰 𝘱𝘢𝘳𝘢 𝘤𝘰𝘯𝘷𝘦𝘳𝘵𝘪𝘳𝘭𝘰 𝘦𝘯 𝘴𝘵𝘪𝘤𝘬𝘦𝘳.*'
            }, { quoted: msg })
        }

        await sock.sendMessage(chat, {
            react: {
                text: media.tipo === 'image' ? '🖼️' : '🎞️',
                key: msg.key
            }
        })

        const buffer = await descargar(media.contenido, media.tipo)
        const sticker = await toSticker(buffer, media.tipo === 'video')

        const participante = msg.key.participant || msg.key.remoteJid
        const numero = participante.split('@')[0]

        let nombre = msg.pushName || 'Usuario'

        if (sock.getName) {
            const nombreWhatsApp = await sock.getName(participante)
            if (nombreWhatsApp) nombre = nombreWhatsApp
        }

        await sock.sendMessage(chat, {
            sticker,
            packname: 'VIP BOT',
            author: nombre
        }, { quoted: msg })

        await sock.sendMessage(chat, {
            react: {
                text: '✅',
                key: msg.key
            }
        })

    } catch (error) {
        console.error('Error en .s:', error)

        await sock.sendMessage(chat, {
            text: '*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘤𝘳𝘦𝘢𝘳 𝘦𝘭 𝘴𝘵𝘪𝘤𝘬𝘦𝘳. 𝘐𝘯𝘵𝘦𝘯𝘵𝘢 𝘥𝘦 𝘯𝘶𝘦𝘷𝘰.*'
        }, { quoted: msg })
    }
}

handler.command = ['s', 'sticker']
handler.help = ['s']
handler.tags = ['stickers']

export default handler
