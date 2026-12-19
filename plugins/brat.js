
import axios from 'axios'

const API_URL = 'https://api.evogb.org/tools/brat'
const API_KEY = 'evogb-R1Mofv5G'

const handler = async (sock, msg, { chat, args, command }) => {
    try {
        const texto = args.join(' ').trim()

        if (!texto) {
            return sock.sendMessage(chat, {
                text: `🟢 *𝘉𝘙𝘈𝘛 𝘎𝘌𝘕𝘌𝘙𝘈𝘛𝘖𝘙*\n\n> Escribe el texto que quieres convertir.\n\n*Ejemplos:*\n> .brat Hola mundo\n> .bratv Hola preciosa`
            }, { quoted: msg })
        }

        const animado = command === 'bratv'
        const tipo = animado ? 'GIF' : 'PNG'

        await sock.sendMessage(chat, {
            react: {
                text: '⏳',
                key: msg.key
            }
        })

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

        const archivo = Buffer.from(response.data)

        if (!archivo.length) {
            throw new Error('La API no devolvió ningún archivo.')
        }

        await sock.sendMessage(chat, {
            [animado ? 'video' : 'image']: archivo,
            mimetype: animado ? 'image/gif' : 'image/png',
            fileName: animado ? 'resultado.gif' : 'resultado.png',
            ...(animado ? { gifPlayback: true } : {}),
            caption: `🟢 *𝘉𝘙𝘈𝘛 ${tipo}*\n\n> ${texto}`
        }, { quoted: msg })

        await sock.sendMessage(chat, {
            react: {
                text: '✅',
                key: msg.key
            }
        })

    } catch (error) {
        console.error('[BRAT]', error.response?.data || error.message)

        await sock.sendMessage(chat, {
            text: `❌ *𝘌𝘙𝘙𝘖𝘙 𝘉𝘙𝘈𝘛*\n\n> No se pudo generar el archivo. Inténtalo nuevamente.`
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
