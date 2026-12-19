
import axios from 'axios'
import sharp from 'sharp'

const AUDIO_CATBOX = 'https://files.catbox.moe/h483d8.mp4'

const handler = async (sock, msg, { chat, sender, args }) => {
    try {
        const normalizarJid = jid =>
            jid ? String(jid).replace(/:\d+@/, '@') : ''

        const mensaje = msg.message || {}

        const contextInfo =
            mensaje.extendedTextMessage?.contextInfo ||
            mensaje.imageMessage?.contextInfo ||
            mensaje.videoMessage?.contextInfo ||
            mensaje.documentMessage?.contextInfo ||
            {}

        const menciones = contextInfo.mentionedJid || []

        let objetivo = menciones.find(jid =>
            normalizarJid(jid) !== normalizarJid(sender)
        )

        if (!objetivo && contextInfo.participant) {
            objetivo = contextInfo.participant
        }

        if (!objetivo && args?.length) {
            const numero = args.join('').replace(/\D/g, '')
            if (numero) objetivo = `${numero}@s.whatsapp.net`
        }

        if (!objetivo) {
            return sock.sendMessage(chat, {
                text: '𝘔𝘦𝘯𝘤𝘪𝘰𝘯𝘢 𝘢 𝘢𝘭𝘨𝘶𝘪𝘦𝘯 𝘰 𝘳𝘦𝘴𝘱𝘰𝘯𝘥𝘦 𝘢 𝘴𝘶 𝘮𝘦𝘯𝘴𝘢𝘫𝘦.'
            }, { quoted: msg })
        }

        let fotoUrl

        try {
            fotoUrl = await sock.profilePictureUrl(objetivo, 'image')
        } catch {
            return sock.sendMessage(chat, {
                text: '𝘕𝘰 𝘱𝘶𝘥𝘦 𝘰𝘣𝘵𝘦𝘯𝘦𝘳 𝘴𝘶 𝘧𝘰𝘵𝘰 𝘥𝘦 𝘱𝘦𝘳𝘧𝘪𝘭.'
            }, { quoted: msg })
        }

        const respuesta = await axios.get(fotoUrl, {
            responseType: 'arraybuffer',
            timeout: 20000
        })

        const foto = Buffer.from(respuesta.data)

        const base = await sharp(foto)
            .rotate()
            .resize(900, 900, {
                fit: 'inside',
                withoutEnlargement: true
            })
            .png()
            .toBuffer()

        const metadata = await sharp(base).metadata()
        const width = metadata.width
        const height = metadata.height

        const filtro = `
        <svg width="${width}" height="${height}"
        xmlns="http://www.w3.org/2000/svg">
            <defs>
                <linearGradient id="rainbow"
                x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#ff0000"/>
                    <stop offset="17%" stop-color="#ff9900"/>
                    <stop offset="34%" stop-color="#ffff00"/>
                    <stop offset="51%" stop-color="#00ff00"/>
                    <stop offset="68%" stop-color="#0099ff"/>
                    <stop offset="85%" stop-color="#6633ff"/>
                    <stop offset="100%" stop-color="#ff00cc"/>
                </linearGradient>
            </defs>
            <rect width="100%" height="100%"
            fill="url(#rainbow)" opacity="0.38"/>
        </svg>`

        const imagenFinal = await sharp(base)
            .composite([{
                input: Buffer.from(filtro),
                blend: 'over'
            }])
            .jpeg({ quality: 90 })
            .toBuffer()

        const frases = [
            '🌈😂 ¡Tanto brillo y todavía no encuentras el interruptor!',
            '💅🤣 ¡Llegó la estrella del drama, apaguen las luces!',
            '😭✨ ¡El arcoíris ya te tiene en su lista de invitados!',
            '🏳️‍🌈😂 ¡Ni el filtro puede competir con tanto color!',
            '💃🤣 ¡Mucho espectáculo y todavía no empieza la función!',
            '👑💅 ¡La diva del grupo acaba de hacer su entrada triunfal!'
        ]

        const frase = frases[Math.floor(Math.random() * frases.length)]

        await sock.sendMessage(chat, {
            image: imagenFinal,
            caption: `${frase}\n\n🏳️‍🌈😂`,
            mentions: [objetivo]
        }, { quoted: msg })

        await sock.sendMessage(chat, {
            audio: { url: AUDIO_CATBOX },
            mimetype: 'audio/mp4',
            ptt: false
        }, { quoted: msg })

    } catch (error) {
        console.error('Error en gay2:', error.response?.data || error.message)

        await sock.sendMessage(chat, {
            text: '𝘖𝘤𝘶𝘳𝘳𝘪𝘰 𝘶𝘯 𝘦𝘳𝘳𝘰𝘳 𝘢𝘭 𝘦𝘫𝘦𝘤𝘶𝘵𝘢𝘳 𝘦𝘭 𝘤𝘰𝘮𝘢𝘯𝘥𝘰.'
        }, { quoted: msg })
    }
}

handler.command = ['gay2']
handler.help = ['gay2 @usuario']
handler.tags = ['juegos']
handler.group = true
handler.menu = true

export default handler
