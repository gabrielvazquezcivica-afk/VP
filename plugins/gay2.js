
import axios from 'axios'

const API_URL = 'https://api.evogb.org/generate/gay'
const API_KEY = 'evogb-R1Mofv5G'
const AUDIO_URL = 'https://files.catbox.moe/h483d8.mp4'

const FRASES_GAY2 = [
    '💅🏳️‍🌈 ¡Tanto brillo y todavía no te alcanza para pasar desapercibido! 😂',
    '😭✨ ¡El arcoíris te vio y dijo: ese es de los míos!',
    '💅👑 ¡Llegó la diva, escondan las coronas! 😂',
    '🏳️‍🌈🤣 ¡Ni Google Maps encuentra tanta pluma en un solo lugar!',
    '💃✨ ¡Camina con cuidado que se te cae el glamour!',
    '😭💅 ¡Tu nivel de diva necesita actualización!',
    '🌈😂 ¡El arcoíris acaba de reclamarte como familiar!',
    '👠💖 ¡Mucho estilo, pero ¿dónde dejaste la humildad?!',
    '💅🤣 ¡Hasta las pasarelas se ponen nerviosas cuando apareces!',
    '🏳️‍🌈😭 ¡No eres cualquier persona, eres edición brillante!',
    '✨💃 ¡Se activó el modo diva sin posibilidad de cancelación!',
    '😂👑 ¡La corona te queda grande, pero el drama te queda perfecto!',
    '🌈💅 ¡El arcoíris ya te tiene en favoritos!',
    '😭✨ ¡Tanta actitud y ni una pizca de discreción!'
]

const normalizarJid = jid => {
    if (!jid) return ''
    return String(jid).replace(/:\d+@/, '@').toLowerCase()
}

const handler = async (sock, msg, { chat, args }) => {
    try {
        const context =
            msg.message?.extendedTextMessage?.contextInfo ||
            msg.message?.imageMessage?.contextInfo ||
            msg.message?.videoMessage?.contextInfo ||
            {}

        let target =
            context.mentionedJid?.[0] ||
            context.participant ||
            null

        if (!target && args?.length) {
            const numero = args.join('').replace(/\D/g, '')
            if (numero) target = `${numero}@s.whatsapp.net`
        }

        if (!target) {
            return sock.sendMessage(chat, {
                text: '𝘔𝘦𝘯𝘤𝘪𝘰𝘯𝘢 𝘢 𝘶𝘯 𝘶𝘴𝘶𝘢𝘳𝘪𝘰 𝘰 𝘳𝘦𝘴𝘱𝘰𝘯𝘥𝘦 𝘢 𝘴𝘶 𝘮𝘦𝘯𝘴𝘢𝘫𝘦.'
            }, { quoted: msg })
        }

        let profileUrl

        try {
            profileUrl = await sock.profilePictureUrl(target, 'image')
        } catch {
            return sock.sendMessage(chat, {
                text: '𝘕𝘰 𝘱𝘶𝘥𝘦 𝘰𝘣𝘵𝘦𝘯𝘦𝘳 𝘭𝘢 𝘧𝘰𝘵𝘰 𝘥𝘦 𝘱𝘦𝘳𝘧𝘪𝘭 𝘥𝘦 𝘦𝘴𝘦 𝘶𝘴𝘶𝘢𝘳𝘪𝘰.'
            }, { quoted: msg })
        }

        const response = await axios.get(API_URL, {
            params: {
                method: 'local',
                url: profileUrl,
                mode: 'diagonal',
                resize: 'true'
            },
            headers: {
                'x-api-key': API_KEY,
                Accept: '*/*'
            },
            responseType: 'arraybuffer',
            timeout: 60000
        })

        const imageBuffer = Buffer.from(response.data)

        if (!imageBuffer.length) {
            throw new Error('La API no devolvió una imagen.')
        }

        const frase =
            FRASES_GAY2[
                Math.floor(Math.random() * FRASES_GAY2.length)
            ]

        await sock.sendMessage(chat, {
            image: imageBuffer,
            caption: `🏳️‍🌈 𝘎𝘈𝘠 𝘛𝘌𝘚𝘛 🏳️‍🌈\n\n${frase}`
        }, { quoted: msg })

        await sock.sendMessage(chat, {
            video: { url: AUDIO_URL },
            mimetype: 'video/mp4',
            caption: '😂🏳️‍🌈'
        }, { quoted: msg })

    } catch (error) {
        console.error(
            'Error en gay2:',
            error.response?.data || error.message
        )

        await sock.sendMessage(chat, {
            text: '𝘖𝘤𝘶𝘳𝘳𝘪𝘰 𝘶𝘯 𝘦𝘳𝘳𝘰𝘳 𝘢𝘭 𝘨𝘦𝘯𝘦𝘳𝘢𝘳 𝘭𝘢 𝘪𝘮𝘢𝘨𝘦𝘯.'
        }, { quoted: msg })
    }
}

handler.command = ['gay2']
handler.help = ['gay2 @usuario']
handler.tags = ['juegos']
handler.group = true
handler.menu = true

export default handler
