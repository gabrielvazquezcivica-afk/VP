
import { sendButtons } from 'baileys-buttons'
import { randomUUID } from 'node:crypto'

const API_AUDIO = 'https://api-faa.my.id/faa/ytplay?query='
const API_VIDEO = 'https://api-faa.my.id/faa/ytplayvid?q='

globalThis.vipPlayCache ||= new Map()
const cache = globalThis.vipPlayCache

const validUrl = value => {
    try {
        const url = new URL(value)
        return url.protocol === 'https:' 
    } catch {
        return false
    }
}

const cleanFileName = value =>
    String(value || 'VIP-PLAY')
        .replace(/[\\/:*?"<>|]/g, '')
        .slice(0, 80)

const getJson = async url => {
    const response = await fetch(url, {
        signal: AbortSignal.timeout(30000)
    })

    if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
    }

    return response.json()
}

const react = async (sock, chat, msg, emoji) => {
    await sock.sendMessage(chat, {
        react: {
            text: emoji,
            key: msg.key
        }
    })
}

const handler = async (sock, msg, { chat, args, command }) => {
    try {
        if (command === 'playaudio') {
            const id = args?.[0]
            const song = cache.get(id)

            if (!song || Date.now() > song.expires) {
                cache.delete(id)
                await react(sock, chat, msg, '⌛')
                await sock.sendMessage(chat, {
                    text: '*𝘌𝘭 𝘦𝘯𝘭𝘢𝘤𝘦 𝘥𝘦 𝘦𝘴𝘵𝘢 𝘤𝘢𝘯𝘤𝘪𝘰𝘯 𝘺𝘢 𝘦𝘹𝘱𝘪𝘳𝘰. 𝘉𝘶𝘴𝘤𝘢𝘭𝘢 𝘥𝘦 𝘯𝘶𝘦𝘷𝘰.*'
                }, { quoted: msg })
                return
            }

            await react(sock, chat, msg, '🎧')

            await sock.sendMessage(chat, {
                audio: { url: song.mp3 },
                mimetype: 'audio/mpeg',
                fileName: `${cleanFileName(song.title)}.mp3`,
                ptt: false
            }, { quoted: msg })

            return
        }

        if (command === 'playvideo') {
            const id = args?.[0]
            const song = cache.get(id)

            if (!song || Date.now() > song.expires) {
                cache.delete(id)
                await react(sock, chat, msg, '⌛')
                await sock.sendMessage(chat, {
                    text: '*𝘌𝘭 𝘦𝘯𝘭𝘢𝘤𝘦 𝘥𝘦 𝘦𝘴𝘵𝘢 𝘤𝘢𝘯𝘤𝘪𝘰𝘯 𝘺𝘢 𝘦𝘹𝘱𝘪𝘳𝘰. 𝘉𝘶𝘴𝘤𝘢𝘭𝘢 𝘥𝘦 𝘯𝘶𝘦𝘷𝘰.*'
                }, { quoted: msg })
                return
            }

            await react(sock, chat, msg, '🎬')

            const json = await getJson(
                API_VIDEO + encodeURIComponent(song.query)
            )

            const videoUrl = json.result?.download_url

            if (!json.status || !validUrl(videoUrl)) {
                throw new Error('No se encontró el video')
            }

            await sock.sendMessage(chat, {
                video: { url: videoUrl },
                mimetype: 'video/mp4',
                fileName: `${cleanFileName(song.title)}.mp4`,
                caption: `VIP PLAY\n\n${song.title}`
            }, { quoted: msg })

            return
        }

        const query = args?.join(' ').trim()

        if (!query) {
            await sock.sendMessage(chat, {
                text: `
*𝘌𝘴𝘤𝘳𝘪𝘣𝘦 𝘦𝘭 𝘯𝘰𝘮𝘣𝘳𝘦 𝘥𝘦 𝘶𝘯𝘢 𝘤𝘢𝘯𝘤𝘪𝘰𝘯.*

\`𝘌𝘫𝘦𝘮𝘱𝘭𝘰: .𝘱𝘭𝘢𝘺 𝘎𝘳𝘶𝘱𝘰 𝘍𝘪𝘳𝘮𝘦\`
`.trim()
            }, { quoted: msg })
            return
        }

        await react(sock, chat, msg, '🔎')

        const json = await getJson(
            API_AUDIO + encodeURIComponent(query)
        )

        if (!json.status || !json.result) {
            await react(sock, chat, msg, '❌')
            await sock.sendMessage(chat, {
                text: '*𝘕𝘰 𝘴𝘦 𝘦𝘯𝘤𝘰𝘯𝘵𝘳𝘰 𝘭𝘢 𝘤𝘢𝘯𝘤𝘪𝘰𝘯 𝘲𝘶𝘦 𝘣𝘶𝘴𝘤𝘢𝘴𝘵𝘦.*'
            }, { quoted: msg })
            return
        }

        const song = json.result

        const mp3 = validUrl(song.mp3) ? song.mp3 : null
        const youtube = validUrl(song.url) ? song.url : null
        const thumbnail = validUrl(song.thumbnail) ? song.thumbnail : null

        if (!mp3 || !youtube) {
            throw new Error('Enlaces de música inválidos')
        }

        const id = randomUUID().slice(0, 12)

        cache.set(id, {
            query,
            title: song.title || 'Desconocido',
            mp3,
            url: youtube,
            expires: Date.now() + 10 * 60 * 1000
        })

        for (const [key, value] of cache) {
            if (Date.now() > value.expires) {
                cache.delete(key)
            }
        }

        while (cache.size > 100) {
            cache.delete(cache.keys().next().value)
        }

        const result = `
╭─[ *VIP PLAY* ]─╮
│
│ 📌 *Título:* ${song.title || 'No disponible'}
│ 👤 *Autor:* ${song.author || 'No disponible'}
│ ⏱️ *Duración:* ${song.duration_timestamp || 'No disponible'}
│ 👁️ *Vistas:* ${Number(song.views || 0).toLocaleString('es-MX')}
│ 🔗 *Enlace:* ${youtube}
╰──────────────────╯
`.trim()

        if (thumbnail) {
            await sock.sendMessage(chat, {
                image: { url: thumbnail },
                caption: result
            }, { quoted: msg })
        } else {
            await sock.sendMessage(chat, {
                text: result
            }, { quoted: msg })
        }

        await sendButtons(sock, chat, {
            title: 'VIP PLAY',
            text: '𝘚𝘦𝘭𝘦𝘤𝘤𝘪𝘰𝘯𝘢 𝘭𝘰 𝘲𝘶𝘦 𝘥𝘦𝘴𝘦𝘢𝘴 𝘥𝘦𝘴𝘤𝘢𝘳𝘨𝘢𝘳:',
            footer: 'VIP BOT',
            buttons: [
                {
                    id: `.playaudio ${id}`,
                    displayText: '🎧 AUDIO'
                },
                {
                    id: `.playvideo ${id}`,
                    displayText: '🎬 VIDEO'
                }
            ],
            quoted: msg
        })

        await react(sock, chat, msg, '✅')

    } catch (error) {
        console.error('[VIP PLAY]', error)

        await react(sock, chat, msg, '❌')

        await sock.sendMessage(chat, {
            text: '*𝘖𝘤𝘶𝘳𝘳𝘪𝘰 𝘶𝘯 𝘦𝘳𝘳𝘰𝘳 𝘢𝘭 𝘱𝘳𝘰𝘤𝘦𝘴𝘢𝘳 𝘝𝘐𝘗 𝘗𝘓𝘈𝘠.*'
        }, { quoted: msg })
    }
}

handler.command = ['play', 'playaudio', 'playvideo']
handler.help = ['play']
handler.tags = ['descargas']

export default handler
