
import { sendButtons } from 'baileys-buttons'
import { randomUUID } from 'node:crypto'

const API_AUDIO = 'https://api-faa.my.id/faa/ytplay'
const API_VIDEO = 'https://api-faa.my.id/faa/ytplayvid'

globalThis.vipPlayCache ||= new Map()

const cache = globalThis.vipPlayCache

async function consultar(url) {
    const response = await fetch(url)

    if (!response.ok) {
        throw new Error(`Error de API: ${response.status}`)
    }

    return response.json()
}

function resultado(data) {
    return data?.result || data?.data || data
}

const handler = async (sock, m, { chat, args, command }) => {
    try {
        // BUSCAR CANCIÓN
        if (command === 'play') {
            const query = args.join(' ').trim()

            if (!query) {
                return sock.sendMessage(chat, {
                    text: '🎵 Escribe el nombre de la canción.\n\nEjemplo: .play Table Dance'
                }, { quoted: m })
            }

            await sock.sendMessage(chat, {
                react: { text: '🔎', key: m.key }
            }).catch(() => {})

            const data = resultado(await consultar(
                `${API_AUDIO}?query=${encodeURIComponent(query)}`
            ))

            if (!data?.mp3 || !data?.title) {
                throw new Error('No se encontraron resultados.')
            }

            const id = randomUUID()

            const cancion = {
                title: data.title,
                author: typeof data.author === 'object'
                    ? data.author?.name || 'Desconocido'
                    : data.author || 'Desconocido',
                url: data.url || '',
                mp3: data.mp3,
                thumbnail: data.thumbnail || '',
                duration: data.duration || 'Desconocida',
                views: data.views || 'Desconocidas'
            }

            cache.set(id, cancion)

            setTimeout(() => cache.delete(id), 10 * 60 * 1000)

            const ficha =
`*VIP PLAY*

🎵 *Título:* ${cancion.title}
👤 *Autor:* ${cancion.author}
⏱️ *Duración:* ${cancion.duration}
👁️ *Vistas:* ${cancion.views}

🎧 Selecciona el formato que deseas recibir.`

            const buttons = [
                {
                    id: `.playaudio ${id}`,
                    displayText: '🎧 AUDIO'
                },
                {
                    id: `.playvideo ${id}`,
                    displayText: '🎬 VIDEO'
                }
            ]

            await sendButtons(sock, chat, {
                title: 'VIP BOT',
                text: ficha,
                footer: 'VIP BOT • PLAY',
                buttons,
                quoted: m
            })

            await sock.sendMessage(chat, {
                react: { text: '✅', key: m.key }
            }).catch(() => {})

            return
        }

        // DESCARGAR AUDIO
        if (command === 'playaudio') {
            const id = args[0]
            const cancion = cache.get(id)

            if (!cancion) {
                return sock.sendMessage(chat, {
                    text: '⚠️ La búsqueda expiró. Utiliza .play nuevamente.'
                }, { quoted: m })
            }

            await sock.sendMessage(chat, {
                react: { text: '🎧', key: m.key }
            }).catch(() => {})

            await sock.sendMessage(chat, {
                audio: { url: cancion.mp3 },
                mimetype: 'audio/mpeg',
                fileName: `${cancion.title}.mp3`,
                ptt: false
            }, { quoted: m })

            return
        }

        // DESCARGAR VIDEO
        if (command === 'playvideo') {
            const id = args[0]
            const cancion = cache.get(id)

            if (!cancion) {
                return sock.sendMessage(chat, {
                    text: '⚠️ La búsqueda expiró. Utiliza .play nuevamente.'
                }, { quoted: m })
            }

            await sock.sendMessage(chat, {
                react: { text: '🎬', key: m.key }
            }).catch(() => {})

            const data = resultado(await consultar(
                `${API_VIDEO}?q=${encodeURIComponent(cancion.title)}`
            ))

            const videoUrl = data?.download_url

            if (!videoUrl) {
                throw new Error('No se encontró el enlace del video.')
            }

            await sock.sendMessage(chat, {
                video: { url: videoUrl },
                mimetype: 'video/mp4',
                fileName: `${cancion.title}.mp4`,
                caption: `🎬 *${cancion.title}*`
            }, { quoted: m })

            return
        }

    } catch (error) {
        console.error('[VIP PLAY]', error)

        await sock.sendMessage(chat, {
            text: `❌ Error en VIP PLAY:\n${error.message}`
        }, { quoted: m })
    }
}

handler.command = ['play', 'playaudio', 'playvideo']
handler.help = ['play <canción>']
handler.tags = ['descargas']
handler.menu = true

export default handler
