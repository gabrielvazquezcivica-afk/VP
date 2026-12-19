
import axios from 'axios'
import { toSticker } from '../lib/stickers.js'

const API_URL = 'https://api.evogb.org/tools/brat'
const API_KEY = 'evogb-R1Mofv5G'

function desenvolverMensaje(message = {}) {
    while (
        message.ephemeralMessage ||
        message.documentWithCaptionMessage
    ) {
        message =
            message.ephemeralMessage?.message ||
            message.documentWithCaptionMessage?.message ||
            message
    }

    return message
}

function obtenerTextoCitado(msg) {
    const contenido = desenvolverMensaje(msg.message || {})

    const contexto =
        contenido.extendedTextMessage?.contextInfo ||
        contenido.imageMessage?.contextInfo ||
        contenido.videoMessage?.contextInfo ||
        contenido.documentMessage?.contextInfo

    if (!contexto?.quotedMessage) return ''

    const citado = desenvolverMensaje(contexto.quotedMessage)

    return (
        citado.conversation ||
        citado.extendedTextMessage?.text ||
        citado.imageMessage?.caption ||
        citado.videoMessage?.caption ||
        citado.documentMessage?.caption ||
        ''
    ).trim()
}

const handler = async (
    sock,
    msg,
    { chat, args, command, sender, userName }
) => {
    try {
        const texto = args.join(' ').trim() ||
            obtenerTextoCitado(msg)

        if (!texto) {
            return sock.sendMessage(chat, {
                text: `*🟢 𝘉𝘙𝘈𝘛 𝘚𝘛𝘐𝘊𝘒𝘌𝘙𝘚*

> Escribe un texto o responde a un mensaje que contenga texto.

*Ejemplos:*
> .brat Hola mundo
> .bratv Hola mundo`
            }, { quoted: msg })
        }

        const animado = command === 'bratv'

        await sock.sendMessage(chat, {
            react: {
                text: '⏳',
                key: msg.key
            }
        })

        // Consultar API
        const response = await axios.get(API_URL, {
            params: {
                text: texto,
                animated: animado ? 'true' : 'false'
            },
            headers: {
                'x-api-key': API_KEY,
                Accept: '*/*'
            },
            responseType: 'arraybuffer',
            timeout: 60000
        })

        const buffer = Buffer.from(response.data)

        if (!buffer.length) {
            throw new Error('La API devolvió un archivo vacío.')
        }

        // Obtener nombre del creador
        const participante =
            sender ||
            msg.key.participant ||
            msg.key.remoteJid

        let nombre =
            userName ||
            msg.pushName ||
            'Usuario'

        if (sock.getName && participante) {
            const nombreWhatsApp = await sock.getName(participante)
            if (nombreWhatsApp) nombre = nombreWhatsApp
        }

        // Convertir usando el sistema del bot
        const sticker = await toSticker(buffer, animado)

        // Enviar sticker
        await sock.sendMessage(chat, {
            sticker,
            packname: 'VIP BOT',
            author: nombre
        }, {
            quoted: msg
        })

        await sock.sendMessage(chat, {
            react: {
                text: '✅',
                key: msg.key
            }
        })

    } catch (error) {
        console.error('[BRAT ERROR]', error)

        await sock.sendMessage(chat, {
            text: '*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘤𝘳𝘦𝘢𝘳 𝘦𝘭 𝘴𝘵𝘪𝘤𝘬𝘦𝘳. 𝘐𝘯𝘵𝘦𝘯𝘵𝘢 𝘥𝘦 𝘯𝘶𝘦𝘷𝘰.*'
        }, { quoted: msg })

        await sock.sendMessage(chat, {
            react: {
                text: '❌',
                key: msg.key
            }
        })
    }
}

handler.command = ['brat', 'bratv']
handler.help = ['brat <texto>', 'bratv <texto>']
handler.tags = ['stickers']
handler.menu = true

export default handler
