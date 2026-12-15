
import { randomUUID } from 'node:crypto'

const API_AUDIO = 'https://api-faa.my.id/faa/ytplay?query='
const API_VIDEO = 'https://api-faa.my.id/faa/ytplayvid?q='

globalThis.vipPlayCache ||= new Map()
const cache = globalThis.vipPlayCache

const validUrl = value => {
    try {
        return new URL(value).protocol === 'https:'
    } catch {
        return false
    }
}

const getJson = async url => {
    const response = await fetch(url, {
        signal: AbortSignal.timeout(30000)
    })

    if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
    }

    return response.json()
}

const cleanFileName = value =>
    String(value || 'VIP-PLAY')
        .replace(/[\\/:*?"<>|]/g, '')
        .slice(0, 80)

const react = async (sock, msg, emoji) => {
    await sock.sendMessage(msg.key.remoteJid, {
        react: {
            text: emoji,
            key: msg.key
        }
    })
}

const sendError = async (sock, chat, msg, text) => {
    await sock.sendMessage(chat, {
        text
    }, { quoted: msg })
}

const handler = async (sock, msg, { chat, args, command }) => {
    try {
        const action = String(command || 'play').toLowerCase()

        if (action === 'playaudio') {
            const id = args?.[0]
            const song = cache.get(id)

            if (!song || Date.now() > song.expires) {
                cache.delete(id)
                await sendError(
                    sock,
                    chat,
                    msg,
                    '*𝘌𝘴𝘵𝘢 𝘣𝘶𝘴𝘲𝘶𝘦𝘥𝘢 𝘺𝘢 𝘦𝘹𝘱𝘪𝘳𝘰. 𝘉𝘶𝘴𝘤𝘢 𝘭𝘢 𝘤𝘢𝘯𝘤𝘪𝘰𝘯 𝘥𝘦 𝘯𝘶𝘦𝘷𝘰.*'
                )
                return
            }

            await react(sock, msg, '🎧')

            await sock.sendMessage(chat, {
                audio: { url: song.mp3 },
                mimetype: 'audio/mpeg',
                fileName: `${cleanFileName(song.title)}.mp3`,
                ptt: false
            }, { quoted: msg })

            await react(sock, msg, '✅')
            return
        }

        if (action === 'playvideo') {
            const id = args?.[0]
            const song = cache.get(id)

            if (!song || Date.now() > song.expires) {
                cache.delete(id)
                await sendError(
                    sock,
                    chat,
                    msg,
                    '*𝘌𝘴𝘵𝘢 𝘣𝘶𝘴𝘲𝘶𝘦𝘥𝘢 𝘺𝘢 𝘦𝘹𝘱𝘪𝘳𝘰. 𝘉𝘶𝘴𝘤𝘢 𝘭𝘢 𝘤𝘢𝘯𝘤𝘪𝘰𝘯 𝘥𝘦 𝘯𝘶𝘦𝘷𝘰.*'
                )
                return
            }

            await react(sock, msg, '🎬')

            const json = await getJson(
                API_VIDEO + encodeURIComponent(song.query)
            )

            const videoUrl = json.result?.download_url

            if (!json.status || !validUrl(videoUrl)) {
                throw new Error('La API no devolvió un video válido')
            }

            await sock.sendMessage(chat, {
                video: { url: videoUrl },
                mimetype: 'video/mp4',
                fileName: `${cleanFileName(song.title)}.mp4`,
                caption: `🎬 *VIP PLAY*\n\n${song.title}`
            }, { quoted: msg })

            await react(sock, msg, '✅')
            return
        }

        const query = args?.join(' ').trim()

        if (!query) {
            await sendError(
                sock,
                chat,
                msg,
                `*𝘌𝘴𝘤𝘳𝘪𝘣𝘦 𝘦𝘭 𝘯𝘰𝘮𝘣𝘳𝘦 𝘥𝘦 𝘶𝘯𝘢 𝘤𝘢𝘯𝘤𝘪𝘰𝘯.*\n\n\`𝘌𝘫𝘦𝘮𝘱𝘭𝘰: .𝘱𝘭𝘢𝘺 𝘎𝘳𝘶𝘱𝘰 𝘍𝘪𝘳𝘮𝘦\``
            )
            return
        }

        await react(sock, msg, '🔎')

        console.log('[VIP PLAY] Buscando:', query)

        const json = await getJson(
            API_AUDIO + encodeURIComponent(query)
        )

        if (!json.status || !json.result) {
            throw new Error('No se encontraron resultados')
        }

        const video = json.result

        if (!validUrl(video.mp3) || !validUrl(video.url)) {
            throw new Error('Enlaces de música inválidos')
        }

        const id = randomUUID().slice(0, 12)

        cache.set(id, {
            query,
            title: video.title || 'Sin título',
            mp3: video.mp3,
            url: video.url,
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
│ 📌 *Título:* ${video.title || 'No disponible'}
│ 👤 *Autor:* ${video.author || 'No disponible'}
│ ⏱️ *Duración:* ${video.duration_timestamp || 'No disponible'}
│ 👁️ *Vistas:* ${Number(video.views || 0).toLocaleString('es-MX')}
│ 🔗 *Enlace:* ${video.url}
╰──────────────────╯
`.trim()

        if (validUrl(video.thumbnail)) {
            await sock.sendMessage(chat, {
                image: { url: video.thumbnail },
                caption: result
            }, { quoted: msg })
        } else {
            await sock.sendMessage(chat, {
                text: result
            }, { quoted: msg })
        }

        await sock.sendMessage(chat, {
            text: '👇 *Selecciona qué deseas descargar:*'
        }, { quoted: msg })

        // Mensaje interactivo de botones nativos de Baileys
        await sock.sendMessage(chat, {
            text: '🎵 VIP PLAY',
            footer: 'VIP BOT',
            buttons: [
                {
                    buttonId: `.playaudio ${id}`,
                    buttonText: { displayText: '🎧 AUDIO' },
                    type: 1
                },
                {
                    buttonId: `.playvideo ${id}`,
                    buttonText: { displayText: '🎬 VIDEO' },
                    type: 1
                }
            ],
            headerType: 1
        }, { quoted: msg })

        await react(sock, msg, '✅')

    } catch (error) {
        console.error('[VIP PLAY ERROR]', error)

        await react(sock, msg, '❌')

        await sendError(
            sock,
            chat,
            msg,
            '*𝘖𝘤𝘶𝘳𝘳𝘪𝘰 𝘶𝘯 𝘦𝘳𝘳𝘰𝘳 𝘢𝘭 𝘱𝘳𝘰𝘤𝘦𝘴𝘢𝘳 𝘝𝘐𝘗 𝘗𝘓𝘈𝘠.*'
        )
    }
}

handler.command = ['play', 'playaudio', 'playvideo']
handler.help = ['play']
handler.tags = ['descargas']

export default handler
