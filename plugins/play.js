
import { sendButtons } from 'baileys-buttons'
import { randomUUID } from 'node:crypto'

const API_AUDIO = 'https://api-faa.my.id/faa/ytplay?query='
const API_VIDEO = 'https://api-faa.my.id/faa/ytplayvid?q='

globalThis.vipPlayCache ||= new Map()

const cache = globalThis.vipPlayCache

async function getJSON(url) {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`API respondió ${response.status}`)
    return response.json()
}

function getResult(data) {
    return data?.result || data?.data || data
}

function formatViews(views) {
    const number = Number(views)
    return Number.isFinite(number) ? number.toLocaleString('es-MX') : 'No disponible'
}

const handler = async (sock, msg, { chat, args, command }) => {
    try {
        if (command === 'play') {
            const query = args.join(' ').trim()

            if (!query) {
                return sock.sendMessage(chat, {
                    text: '🎵 Escribe el nombre de una canción.\n\nEjemplo: .play Table Dance'
                }, { quoted: msg })
            }

            await sock.sendMessage(chat, {
                react: { text: '🔎', key: msg.key }
            })

            const data = getResult(await getJSON(
                API_AUDIO + encodeURIComponent(query)
            ))

            if (!data?.mp3 || !data?.title) {
                throw new Error('No se encontró una canción disponible.')
            }

            const id = randomUUID()

            cache.set(id, {
                title: data.title,
                author: typeof data.author === 'object'
                    ? data.author?.name || 'Desconocido'
                    : data.author || 'Desconocido',
                url: data.url,
                mp3: data.mp3,
                thumbnail: data.thumbnail
            })

            setTimeout(() => cache.delete(id), 10 * 60 * 1000)

            const video = cache.get(id)

            const ficha = `╭─[ *VIP PLAY* ]─╮
│
│ 📌 *Título:* ${video.title}
│ 👤 *Autor:* ${video.author}
│ ⏱️ *Duración:* ${data.duration || data.duration_timestamp || 'No disponible'}
│ 👁️ *Vistas:* ${formatViews(data.views)}
│ 🔗 *Enlace:* ${video.url || 'No disponible'}
│
╰──────────────────╯

> Selecciona lo que deseas descargar.`

            await sendButtons(sock, chat, {
                text: ficha,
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

            await sock.sendMessage(chat, {
                react: { text: '✅', key: msg.key }
            })

            return
        }

        if (command === 'playaudio') {
            const id = args[0]
            const song = cache.get(id)

            if (!song) {
                return sock.sendMessage(chat, {
                    text: '❌ La búsqueda expiró. Vuelve a usar .play.'
                }, { quoted: msg })
            }

            await sock.sendMessage(chat, {
                react: { text: '🎧', key: msg.key }
            })

            await sock.sendMessage(chat, {
                audio: { url: song.mp3 },
                mimetype: 'audio/mpeg',
                fileName: `${song.title}.mp3`,
                ptt: false
            }, { quoted: msg })

            return
        }

        if (command === 'playvideo') {
            const id = args[0]
            const song = cache.get(id)

            if (!song) {
                return sock.sendMessage(chat, {
                    text: '❌ La búsqueda expiró. Vuelve a usar .play.'
                }, { quoted: msg })
            }

            await sock.sendMessage(chat, {
                react: { text: '🎬', key: msg.key }
            })

            const data = getResult(await getJSON(
                API_VIDEO + encodeURIComponent(song.title)
            ))

            const videoUrl = data?.download_url

            if (!videoUrl) {
                throw new Error('No se encontró el video.')
            }

            await sock.sendMessage(chat, {
                video: { url: videoUrl },
                mimetype: 'video/mp4',
                fileName: `${song.title}.mp4`,
                caption: `🎬 *${song.title}*`
            }, { quoted: msg })

            return
        }

    } catch (error) {
        console.error('[VIP PLAY]', error)

        await sock.sendMessage(chat, {
            text: `❌ Error en VIP PLAY:\n${error.message}`
        }, { quoted: msg })
    }
}

handler.command = ['play', 'playaudio', 'playvideo']
handler.help = ['play']
handler.tags = ['descargas']

export default handler
