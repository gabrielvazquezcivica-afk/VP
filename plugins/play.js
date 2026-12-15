
const API_AUDIO = 'https://api-faa.my.id/faa/ytplay?query='

const validUrl = value => {
    try {
        return new URL(value).protocol === 'https:'
    } catch {
        return false
    }
}

const handler = async (sock, msg, { chat, args }) => {
    try {
        const query = args?.join(' ').trim()

        if (!query) {
            await sock.sendMessage(chat, {
                text: `*𝘌𝘴𝘤𝘳𝘪𝘣𝘦 𝘦𝘭 𝘯𝘰𝘮𝘣𝘳𝘦 𝘥𝘦 𝘶𝘯𝘢 𝘤𝘢𝘯𝘤𝘪𝘰𝘯.*\n\n\`𝘌𝘫𝘦𝘮𝘱𝘭𝘰: .𝘱𝘭𝘢𝘺 𝘎𝘳𝘶𝘱𝘰 𝘍𝘪𝘳𝘮𝘦\``
            }, { quoted: msg })
            return
        }

        await sock.sendMessage(chat, {
            react: { text: '🔎', key: msg.key }
        })

        console.log('[VIP PLAY] Buscando:', query)

        const response = await fetch(
            API_AUDIO + encodeURIComponent(query),
            { signal: AbortSignal.timeout(30000) }
        )

        if (!response.ok) {
            throw new Error(`HTTP ${response.status}`)
        }

        const json = await response.json()

        if (!json.status || !json.result) {
            throw new Error('No se encontraron resultados')
        }

        const video = json.result

        if (!validUrl(video.mp3)) {
            throw new Error('Enlace de audio inválido')
        }

        const result = `
╭─[ *VIP PLAY* ]─╮
│
│ 📌 *Título:* ${video.title || 'No disponible'}
│ 👤 *Autor:* ${video.author || 'No disponible'}
│ ⏱️ *Duración:* ${video.duration_timestamp || 'No disponible'}
│ 👁️ *Vistas:* ${Number(video.views || 0).toLocaleString('es-MX')}
│ 🔗 *Enlace:* ${video.url || 'No disponible'}
╰──────────────────╯
`.trim()

        await sock.sendMessage(chat, {
            image: validUrl(video.thumbnail)
                ? { url: video.thumbnail }
                : undefined,
            caption: result
        }, { quoted: msg })

        await sock.sendMessage(chat, {
            audio: { url: video.mp3 },
            mimetype: 'audio/mpeg',
            fileName: 'VIP-PLAY.mp3',
            ptt: false
        }, { quoted: msg })

        await sock.sendMessage(chat, {
            react: { text: '✅', key: msg.key }
        })

    } catch (error) {
        console.error('[VIP PLAY ERROR]', error)

        await sock.sendMessage(chat, {
            react: { text: '❌', key: msg.key }
        })

        await sock.sendMessage(chat, {
            text: '*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘱𝘳𝘰𝘤𝘦𝘴𝘢𝘳 𝘭𝘢 𝘤𝘢𝘯𝘤𝘪𝘰𝘯. 𝘐𝘯𝘵𝘦𝘯𝘵𝘢 𝘥𝘦 𝘯𝘶𝘦𝘷𝘰.*'
        }, { quoted: msg })
    }
}

handler.command = ['play']
handler.help = ['play']
handler.tags = ['descargas']

export default handler
