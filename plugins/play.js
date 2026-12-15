
const API_AUDIO = 'https://api-faa.my.id/faa/ytplay'
const API_VIDEO = 'https://api-faa.my.id/faa/ytplayvid'

const DESIGN_AUDIO = `𝄃𝄃𝄂𝄂𝄀𝄁𝄃𝄂𝄂𝄃
⋮
🎧 𝙋 𝙇 𝘼 𝙔
⋮
𝄃𝄃𝄂𝄂𝄀𝄁𝄃𝄂𝄂𝄃`

const DESIGN_VIDEO = `𝄃𝄃𝄂𝄂𝄀𝄁𝄃𝄂𝄂𝄃
⋮
🎬 𝙋 𝙇 𝘼 𝙔 𝙑 𝙄 𝘿
⋮
𝄃𝄃𝄂𝄂𝄀𝄁𝄃𝄂𝄂𝄃`

async function consultar(url) {
    const response = await fetch(url)

    if (!response.ok) {
        throw new Error(`Error HTTP ${response.status}`)
    }

    return await response.json()
}

function obtenerResultado(data) {
    return data?.result || data?.data || data
}

function limpiarNombre(texto) {
    return String(texto || 'archivo')
        .replace(/[\\/:*?"<>|]/g, '')
        .slice(0, 80)
}

function duracion(info) {
    return info?.duration || info?.duration_timestamp || 'Desconocida'
}

function errorMensaje(tipo) {
    return tipo === 'audio'
        ? `*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘰𝘣𝘵𝘦𝘯𝘦𝘳 𝘭𝘢 𝘤𝘢𝘯𝘤𝘪𝘰́𝘯.*

𝘐𝘯𝘵𝘦𝘯𝘵𝘢 𝘥𝘦 𝘯𝘶𝘦𝘷𝘰 𝘤𝘰𝘯 𝘰𝘵𝘳𝘰 𝘯𝘰𝘮𝘣𝘳𝘦.`
        : `*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘰𝘣𝘵𝘦𝘯𝘦𝘳 𝘦𝘭 𝘷𝘪́𝘥𝘦𝘰.*

𝘐𝘯𝘵𝘦𝘯𝘵𝘢 𝘥𝘦 𝘯𝘶𝘦𝘷𝘰 𝘤𝘰𝘯 𝘰𝘵𝘳𝘢 𝘣𝘶́𝘴𝘲𝘶𝘦𝘥𝘢.`
}

const handler = async (sock, msg, { chat, args, command }) => {
    const query = args.join(' ').trim()
    const isVideo = command === 'playvid'
    const tipo = isVideo ? 'video' : 'audio'
    const design = isVideo ? DESIGN_VIDEO : DESIGN_AUDIO

    if (!query) {
        const aviso = isVideo
            ? `*𝘌𝘴𝘤𝘳𝘪𝘣𝘦 𝘦𝘭 𝘯𝘰𝘮𝘣𝘳𝘦 𝘥𝘦 𝘶𝘯 𝘷𝘪́𝘥𝘦𝘰.*

\`𝘌𝘫𝘦𝘮𝘱𝘭𝘰: .𝘱𝘭𝘢𝘺𝘷𝘪𝘥 𝘎𝘳𝘶𝘱𝘰 𝘍𝘪𝘳𝘮𝘦\``
            : `*𝘌𝘴𝘤𝘳𝘪𝘣𝘦 𝘦𝘭 𝘯𝘰𝘮𝘣𝘳𝘦 𝘥𝘦 𝘶𝘯𝘢 𝘤𝘢𝘯𝘤𝘪𝘰𝘯.*

\`𝘌𝘫𝘦𝘮𝘱𝘭𝘰: .𝘱𝘭𝘢𝘺 𝘎𝘳𝘶𝘱𝘰 𝘍𝘪𝘳𝘮𝘦\``

        return sock.sendMessage(chat, {
            text: `${design}\n\n${aviso}\n\n${design}`
        }, { quoted: msg })
    }

    try {
        await sock.sendMessage(chat, {
            react: {
                text: isVideo ? '🎬' : '🔎',
                key: msg.key
            }
        })

        const aviso = isVideo
            ? `*𝘉𝘶𝘴𝘤𝘢𝘯𝘥𝘰 𝘵𝘶 𝘷𝘪́𝘥𝘦𝘰...*\n\n𝘌𝘴𝘱𝘦𝘳𝘢 𝘶𝘯 𝘮𝘰𝘮𝘦𝘯𝘵𝘰.`
            : `*𝘉𝘶𝘴𝘤𝘢𝘯𝘥𝘰 𝘵𝘶 𝘤𝘢𝘯𝘤𝘪𝘰́𝘯...*\n\n𝘌𝘴𝘱𝘦𝘳𝘢 𝘶𝘯 𝘮𝘰𝘮𝘦𝘯𝘵𝘰.`

        await sock.sendMessage(chat, {
            text: `${design}\n\n${aviso}\n\n${design}`
        }, { quoted: msg })

        const endpoint = isVideo
            ? `${API_VIDEO}?q=${encodeURIComponent(query)}`
            : `${API_AUDIO}?query=${encodeURIComponent(query)}`

        const data = await consultar(endpoint)
        const result = obtenerResultado(data)

        if (isVideo) {
            const videoUrl = result?.download_url

            if (!videoUrl) {
                throw new Error('No se encontró el enlace del video')
            }

            const titulo = result?.searched_title || query

            const ficha = `${DESIGN_VIDEO}

🎥 *𝘝𝘐́𝘋𝘌𝘖 𝘌𝘕𝘊𝘖𝘕𝘛𝘙𝘈𝘋𝘖*

✦ 𝘛𝘪́𝘵𝘶𝘭𝘰: ${titulo}
✦ 𝘍𝘰𝘳𝘮𝘢𝘵𝘰: ${result?.format || 'MP4'}

⋮
*𝘗𝘳𝘦𝘱𝘢𝘳𝘢𝘯𝘥𝘰 𝘵𝘶 𝘷𝘪́𝘥𝘦𝘰...*
${DESIGN_VIDEO}`

            await sock.sendMessage(chat, {
                text: ficha
            }, { quoted: msg })

            await sock.sendMessage(chat, {
                video: { url: videoUrl },
                mimetype: 'video/mp4',
                fileName: `${limpiarNombre(titulo)}.mp4`,
                caption: `🎬 *𝘝𝘐́𝘋𝘌𝘖 𝘓𝘐𝘚𝘛𝘖*\n\n${titulo}\n\n${DESIGN_VIDEO}`
            }, { quoted: msg })

        } else {
            const audioUrl = result?.mp3

            if (!audioUrl) {
                throw new Error('No se encontró el enlace del audio')
            }

            const titulo = result?.title || query
            const autor = result?.author || 'Desconocido'

            const ficha = `${DESIGN_AUDIO}

🎧 *𝘊𝘈𝘕𝘊𝘐𝘖́𝘕 𝘌𝘕𝘊𝘖𝘕𝘛𝘙𝘈𝘋𝘈*

✦ 𝘛𝘪́𝘵𝘶𝘭𝘰: ${titulo}
✦ 𝘈𝘳𝘵𝘪𝘴𝘵𝘢: ${autor}
✦ 𝘋𝘶𝘳𝘢𝘤𝘪𝘰́𝘯: ${duracion(result)}
✦ 𝘝𝘪𝘴𝘵𝘢𝘴: ${result?.views || 'No disponible'}
✦ 𝘗𝘶𝘣𝘭𝘪𝘤𝘢𝘥𝘰: ${result?.published || 'No disponible'}

⋮
*𝘗𝘳𝘦𝘱𝘢𝘳𝘢𝘯𝘥𝘰 𝘵𝘶 𝘢𝘶𝘥𝘪𝘰...*
${DESIGN_AUDIO}`

            if (result?.thumbnail) {
                await sock.sendMessage(chat, {
                    image: { url: result.thumbnail },
                    caption: ficha
                }, { quoted: msg })
            } else {
                await sock.sendMessage(chat, {
                    text: ficha
                }, { quoted: msg })
            }

            await sock.sendMessage(chat, {
                audio: { url: audioUrl },
                mimetype: 'audio/mpeg',
                fileName: `${limpiarNombre(titulo)}.mp3`,
                ptt: false
            }, { quoted: msg })
        }

        await sock.sendMessage(chat, {
            react: {
                text: '✅',
                key: msg.key
            }
        })

    } catch (error) {
        console.error(`[${command}]`, error)

        await sock.sendMessage(chat, {
            text: `${design}\n\n${errorMensaje(tipo)}\n\n${design}`
        }, { quoted: msg })

        await sock.sendMessage(chat, {
            react: {
                text: '❌',
                key: msg.key
            }
        })
    }
}

handler.command = ['play', 'playvid']
handler.help = ['play <canción>', 'playvid <video>']
handler.tags = ['descargas']
handler.menu = true

export default handler
