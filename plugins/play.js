
const API_AUDIO = 'https://api-faa.my.id/faa/ytplay'
const API_VIDEO = 'https://api-faa.my.id/faa/ytplayvid'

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

function avisoError(tipo) {
    return tipo === 'audio'
        ? '*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘰𝘣𝘵𝘦𝘯𝘦𝘳 𝘭𝘢 𝘤𝘢𝘯𝘤𝘪𝘰́𝘯.*\n\n𝘐𝘯𝘵𝘦𝘯𝘵𝘢 𝘥𝘦 𝘯𝘶𝘦𝘷𝘰 𝘤𝘰𝘯 𝘰𝘵𝘳𝘰 𝘯𝘰𝘮𝘣𝘳𝘦.'
        : '*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘰𝘣𝘵𝘦𝘯𝘦𝘳 𝘦𝘭 𝘷𝘪́𝘥𝘦𝘰.*\n\n𝘐𝘯𝘵𝘦𝘯𝘵𝘢 𝘥𝘦 𝘯𝘶𝘦𝘷𝘰 𝘤𝘰𝘯 𝘰𝘵𝘳𝘢 𝘣𝘶́𝘴𝘲𝘶𝘦𝘥𝘢.'
}

const handler = async (sock, msg, { chat, args, command }) => {
    const query = args.join(' ').trim()
    const isVideo = command === 'playvid'
    const tipo = isVideo ? 'video' : 'audio'

    if (!query) {
        const aviso = isVideo
            ? '*𝘌𝘴𝘤𝘳𝘪𝘣𝘦 𝘦𝘭 𝘯𝘰𝘮𝘣𝘳𝘦 𝘥𝘦 𝘶𝘯 𝘷𝘪́𝘥𝘦𝘰.*\n\n`𝘌𝘫𝘦𝘮𝘱𝘭𝘰: .𝘱𝘭𝘢𝘺2 𝘎𝘳𝘶𝘱𝘰 𝘍𝘪𝘳𝘮𝘦`'
            : '*𝘌𝘴𝘤𝘳𝘪𝘣𝘦 𝘦𝘭 𝘯𝘰𝘮𝘣𝘳𝘦 𝘥𝘦 𝘶𝘯𝘢 𝘤𝘢𝘯𝘤𝘪𝘰́𝘯.*\n\n`𝘌𝘫𝘦𝘮𝘱𝘭𝘰: .𝘱𝘭𝘢𝘺 𝘎𝘳𝘶𝘱𝘰 𝘍𝘪𝘳𝘮𝘦`'

        return sock.sendMessage(chat, {
            text: aviso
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
            ? '*𝘉𝘶𝘴𝘤𝘢𝘯𝘥𝘰 𝘵𝘶 𝘷𝘪́𝘥𝘦𝘰...*\n\n𝘌𝘴𝘱𝘦𝘳𝘢 𝘶𝘯 𝘮𝘰𝘮𝘦𝘯𝘵𝘰.'
            : '*𝘉𝘶𝘴𝘤𝘢𝘯𝘥𝘰 𝘵𝘶 𝘤𝘢𝘯𝘤𝘪𝘰́𝘯...*\n\n𝘌𝘴𝘱𝘦𝘳𝘢 𝘶𝘯 𝘮𝘰𝘮𝘦𝘯𝘵𝘰.'

        await sock.sendMessage(chat, {
            text: aviso
        }, { quoted: msg })

        const endpoint = isVideo
            ? `${API_VIDEO}?q=${encodeURIComponent(query)}`
            : `${API_AUDIO}?query=${encodeURIComponent(query)}`

        const data = await consultar(endpoint)
        const result = obtenerResultado(data)

        if (!result) {
            throw new Error('La API no devolvió resultados')
        }

        if (isVideo) {
            const videoUrl = result.download_url

            if (!videoUrl) {
                throw new Error('No se encontró el enlace del video')
            }

            const titulo = result.searched_title || query

            const ficha = `🎬 *𝙑𝙄𝘿𝙀𝙊 𝙋𝙇𝘼𝙔𝙀𝙍*

▌➥ 𝙏𝙞́𝙩𝙪𝙡𝙤: ${titulo}
▌➥ 𝙁𝙤𝙧𝙢𝙖𝙩𝙤: ${result.format || 'MP4'}
▌➥ 𝙀𝙨𝙩𝙖𝙙𝙤: Preparando video...

╰─ 𝙑𝙄𝘿𝙀𝙊 𝙇𝙄𝙎𝙏𝙊 ✓`

            await sock.sendMessage(chat, {
                text: ficha
            }, { quoted: msg })

            await sock.sendMessage(chat, {
                video: { url: videoUrl },
                mimetype: 'video/mp4',
                fileName: `${limpiarNombre(titulo)}.mp4`,
                caption: `🎬 *𝙑𝙄𝘿𝙀𝙊 𝙇𝙄𝙎𝙏𝙊 ✓*\n\n${titulo}`
            }, { quoted: msg })

        } else {
            const audioUrl = result.mp3

            if (!audioUrl) {
                throw new Error('No se encontró el enlace del audio')
            }

            const titulo = result.title || query
            const autor = result.author || 'Desconocido'
            const duracion = result.duration || result.duration_timestamp || 'No disponible'

            const ficha = `🎧 *𝙈𝙐𝙎𝙄𝘾 𝙋𝙇𝘼𝙔𝙀𝙍*

▌➥ 𝙏𝙞́𝙩𝙪𝙡𝙤: ${titulo}
▌➥ 𝘼𝙧𝙩𝙞𝙨𝙩𝙖: ${autor}
▌➥ 𝘿𝙪𝙧𝙖𝙘𝙞𝙤́𝙣: ${duracion}
▌➥ 𝙑𝙞𝙨𝙩𝙖𝙨: ${result.views || 'No disponible'}

╰─ 𝘼𝙐𝘿𝙄𝙊 𝙇𝙄𝙎𝙏𝙊 ✓`

            if (result.thumbnail) {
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
            text: avisoError(tipo)
        }, { quoted: msg })

        await sock.sendMessage(chat, {
            react: {
                text: '❌',
                key: msg.key
            }
        })
    }
}

handler.command = ['play', 'play2']
handler.help = ['play <canción>', 'playvid <video>']
handler.tags = ['descargas']
handler.menu = true

export default handler
