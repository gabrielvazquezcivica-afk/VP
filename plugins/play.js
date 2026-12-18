
const API_AUDIO = 'https://api-faa.my.id/faa/ytplay'
const API_VIDEO = 'https://api-faa.my.id/faa/ytplayvid'

// Cola global compartida entre los sockets
globalThis.playQueue ||= Promise.resolve()

async function consultar(url) {
    const controller = new AbortController()
    const timeout = setTimeout(() => controller.abort(), 25000)

    try {
        const response = await fetch(url, {
            method: 'GET',
            headers: {
                Accept: 'application/json'
            },
            signal: controller.signal
        })

        const contenido = await response.text()

        if (!response.ok) {
            throw new Error(
                `HTTP ${response.status}: ${contenido.slice(0, 500)}`
            )
        }

        try {
            return JSON.parse(contenido)
        } catch {
            throw new Error(
                `La API no devolvió JSON válido: ${contenido.slice(0, 300)}`
            )
        }

    } catch (error) {
        if (error.name === 'AbortError') {
            throw new Error('La API tardó demasiado en responder')
        }

        throw error
    } finally {
        clearTimeout(timeout)
    }
}

// Ejecuta una consulta a la vez
function consultarEnCola(url) {
    const tarea = globalThis.playQueue.then(async () => {
        await new Promise(resolve => setTimeout(resolve, 1500))
        return await consultar(url)
    })

    globalThis.playQueue = tarea.catch(() => {})

    return tarea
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
        ? '*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘰𝘣𝘵𝘦𝘯𝘦𝘳 𝘭𝘢 𝘤𝘢𝘯𝘤𝘪𝘰́𝘯.*\n\n𝘐𝘯𝘵𝘦𝘯𝘵𝘢 𝘥𝘦 𝘯𝘶𝘦𝘷𝘰 𝘮𝘢́𝘴 𝘵𝘢𝘳𝘥𝘦.'
        : '*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘰𝘣𝘵𝘦𝘯𝘦𝘳 𝘦𝘭 𝘷𝘪́𝘥𝘦𝘰.*\n\n𝘐𝘯𝘵𝘦𝘯𝘵𝘢 𝘥𝘦 𝘯𝘶𝘦𝘷𝘰 𝘮𝘢́𝘴 𝘵𝘢𝘳𝘥𝘦.'
}

const handler = async (sock, msg, { chat, args, command }) => {
    chat = chat || msg.key.remoteJid

    const query = args.join(' ').trim()
    const isVideo = command === 'playvid'
    const tipo = isVideo ? 'video' : 'audio'

    if (!query) {
        const aviso = isVideo
            ? '*𝘌𝘴𝘤𝘳𝘪𝘣𝘦 𝘦𝘭 𝘯𝘰𝘮𝘣𝘳𝘦 𝘥𝘦 𝘶𝘯 𝘷𝘪́𝘥𝘦𝘰.*\n\n`𝘌𝘫𝘦𝘮𝘱𝘭𝘰: .𝘱𝘭𝘢𝘺𝘷𝘪𝘥 𝘎𝘳𝘶𝘱𝘰 𝘍𝘪𝘳𝘮𝘦`'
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

        const endpoint = isVideo
            ? `${API_VIDEO}?q=${encodeURIComponent(query)}`
            : `${API_AUDIO}?query=${encodeURIComponent(query)}`

        console.log(`[${command}] En cola: ${endpoint}`)

        // Consulta usando la cola compartida
        const data = await consultarEnCola(endpoint)
        const result = obtenerResultado(data)

        if (!result || result.success === false) {
            throw new Error(
                result?.message ||
                result?.error ||
                'La API no devolvió resultados'
            )
        }

        if (isVideo) {
            const videoUrl = result.download_url

            if (!videoUrl) {
                throw new Error(
                    `No se encontró download_url. Respuesta: ${JSON.stringify(result).slice(0, 500)}`
                )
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
                throw new Error(
                    `No se encontró mp3. Respuesta: ${JSON.stringify(result).slice(0, 500)}`
                )
            }

            const titulo = result.title || query
            const autor = result.author || 'Desconocido'
            const duracion =
                result.duration ||
                result.duration_timestamp ||
                'No disponible'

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
        console.error(`[${command}] Error:`, error)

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

handler.command = ['play', 'playvid']
handler.help = ['play <canción>', 'playvid <video>']
handler.tags = ['descargas']
handler.menu = true

export default handler
