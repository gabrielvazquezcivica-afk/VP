
import { crearSticker } from '../lib/stickers.js'

const handler = async (sock, msg, { chat }) => {
  try {
    const resultado = await crearSticker(msg)

    await sock.sendMessage(chat, {
      react: {
        text: resultado.tipo === 'image' ? '🖼️' : '🎞️',
        key: msg.key
      }
    })

    await sock.sendMessage(chat, {
      sticker: resultado.buffer
    }, { quoted: msg })

  } catch (error) {
    if (error.message === 'NO_MEDIA') {
      return sock.sendMessage(chat, {
        text: '*𝘙𝘦𝘴𝘱𝘰𝘯𝘥𝘦 𝘢 𝘶𝘯𝘢 𝘪𝘮𝘢𝘨𝘦𝘯 𝘰 𝘷𝘪𝘥𝘦𝘰 𝘱𝘢𝘳𝘢 𝘤𝘰𝘯𝘷𝘦𝘳𝘵𝘪𝘳𝘭𝘰 𝘦𝘯 𝘴𝘵𝘪𝘤𝘬𝘦𝘳.*'
      }, { quoted: msg })
    }

    console.error('Error en comando sticker:', error)

    await sock.sendMessage(chat, {
      text: '*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘤𝘳𝘦𝘢𝘳 𝘦𝘭 𝘴𝘵𝘪𝘤𝘬𝘦𝘳.*'
    }, { quoted: msg })
  }
}

handler.command = ['s', 'sticker']
handler.help = ['s']
handler.tags = ['herramientas']

export default handler
