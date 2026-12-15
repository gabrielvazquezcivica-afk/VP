
const GIF_MENU = 'https://files.catbox.moe/3b7uhs.mp4'

const ordenTags = [
    'informacion',
    'on-off',
    'frases',
    'grupo',
    'free fire',
    'descargas',
    'buscador',
    'herramientas',
    'ia',
    'juegos',
    'rpg',
    'ventas',
    'owner',
    'stickers',
    'anime',
    'subbots',
    'otros'
]

const categorias = {
    informacion: {
        nombre: 'INFORMACIÓN',
        emoji: '🗂️'
    },
    'on-off': {
        nombre: 'AJUSTES',
        emoji: '⚙️'
    },
    frases: {
        nombre: 'FRASES',
        emoji: '💬'
    },
    grupo: {
        nombre: 'GRUPOS',
        emoji: '👥'
    },
    'free fire': {
        nombre: 'FREE FIRE',
        emoji: '🎮'
    },
    descargas: {
        nombre: 'DESCARGAS',
        emoji: '⬇️'
    },
    buscador: {
        nombre: 'BUSCADORES',
        emoji: '🔎'
    },
    herramientas: {
        nombre: 'HERRAMIENTAS',
        emoji: '🛠️'
    },
    ia: {
        nombre: 'INTELIGENCIA ARTIFICIAL',
        emoji: '🤖'
    },
    juegos: {
        nombre: 'JUEGOS',
        emoji: '🎯'
    },
    rpg: {
        nombre: 'RPG',
        emoji: '⚔️'
    },
    ventas: {
        nombre: 'VENTAS',
        emoji: '💰'
    },
    owner: {
        nombre: 'OWNER',
        emoji: '👑'
    },
    stickers: {
        nombre: 'STICKERS',
        emoji: '🎨'
    },
    anime: {
        nombre: 'ANIME',
        emoji: '🌌'
    },
    subbots: {
        nombre: 'SUB-BOTS',
        emoji: '🔗'
    },
    otros: {
        nombre: 'OTROS',
        emoji: '✦'
    }
}

const separador = '━━━━━━ ✦ ━━━━━━'

const handler = async (sock, msg, { chat }) => {
    try {
        const jid = msg.key.participant || msg.key.remoteJid
        const usuario = msg.pushName || jid.split('@')[0]

        const config = globalThis.config || {}

        const nombreBot = config.BOT_NAME || 'VIP BOT'
        const owner = config.OWNER_NAME || 'VIP BOT'
        const prefijo = config.PREFIX || '.'

        // Saludo según la hora de México
        const hora = Number(
            new Intl.DateTimeFormat('es-MX', {
                timeZone: 'America/Mexico_City',
                hour: '2-digit',
                hourCycle: 'h23'
            }).format(new Date())
        )

        let saludo
        let emojiHora

        if (hora >= 5 && hora < 12) {
            saludo = 'Buenos días'
            emojiHora = '🌅'
        } else if (hora >= 12 && hora < 19) {
            saludo = 'Buenas tardes'
            emojiHora = '☀️'
        } else {
            saludo = 'Buenas noches'
            emojiHora = '🌙'
        }

        // Obtener comandos de los plugins
        const lista = new Map()
        const vistos = new Set()
        const comandosTotales = new Set()

        for (const plugin of globalThis.plugins.values()) {
            if (
                typeof plugin !== 'function' ||
                vistos.has(plugin)
            ) continue

            vistos.add(plugin)

            if (!Array.isArray(plugin.help)) continue

            const tag = String(
                plugin.tags?.[0] || 'otros'
            ).toLowerCase()

            // Evitar categorías de contenido sexual explícito
            if (['nsfw', 'gifs-nsfw'].includes(tag)) continue

            if (!lista.has(tag)) {
                lista.set(tag, [])
            }

            for (const item of plugin.help) {
                const comando = String(item).trim()

                if (!comando) continue

                if (/^(menu|help)$/i.test(comando)) continue

                lista.get(tag).push(comando)
                comandosTotales.add(comando)
            }
        }

        // Encabezado
        let texto = `⟡━━━━━━━━━━━━━━━━━━⟡

◈ ¡Hola @${usuario}!

⤷ ${emojiHora} ${saludo}
⤷ Bienvenido a ${nombreBot}.

┌─〔 INFORMACIÓN 〕
│
│ ◈ Owner: ${owner}
│ ◈ Prefijo: ${prefijo}
│ ◈ Comandos: ${comandosTotales.size}
│
└────────────────

       ⌁ COMMANDS MENU

`

        // Ordenar categorías
        const ordenCompleto = [
            ...ordenTags,
            ...[...lista.keys()].filter(
                tag => !ordenTags.includes(tag)
            )
        ]

        for (const tag of ordenCompleto) {
            const comandos = lista.get(tag)

            if (!comandos?.length) continue

            const info = categorias[tag] || {
                nombre: tag.toUpperCase(),
                emoji: '✦'
            }

            texto += `◈ ${info.nombre}\n`
            texto += `╭──────────────────\n`

            for (const comando of comandos) {
                texto += `│ ⤷ ${info.emoji} ${prefijo}${comando}\n`
            }

            texto += `╰──────────────────\n`
            texto += `${separador}\n\n`
        }

        texto += `⟡━━━━━━━━━━━━━━━━━━⟡

✦ POWERED BY ${nombreBot} ✦
⌁ Gracias por utilizar nuestros servicios.`

        // Reaccionar al mensaje
        try {
            await sock.sendMessage(chat, {
                react: {
                    text: '✦',
                    key: msg.key
                }
            })
        } catch (error) {
            console.error('[MENU REACTION]', error.message)
        }

        // Enviar GIF / MP4 de Catbox
        let videoEnviado = false

        if (
            typeof GIF_MENU === 'string' &&
            GIF_MENU.startsWith('https://files.catbox.moe/') &&
            GIF_MENU.endsWith('.mp4') &&
            !GIF_MENU.includes('TU-VIDEO')
        ) {
            try {
                const response = await fetch(GIF_MENU)

                if (!response.ok) {
                    throw new Error(`Catbox HTTP ${response.status}`)
                }

                const buffer = Buffer.from(
                    await response.arrayBuffer()
                )

                if (!buffer.length) {
                    throw new Error('El vídeo está vacío')
                }

                // WhatsApp limita la longitud de las descripciones.
                // Si el menú es corto, se envía junto al vídeo.
                if (texto.length <= 1000) {
                    await sock.sendMessage(chat, {
                        video: buffer,
                        mimetype: 'video/mp4',
                        gifPlayback: true,
                        caption: texto,
                        mentions: [jid]
                    }, { quoted: msg })
                } else {
                    // Si es largo, se envía el vídeo y después el menú.
                    await sock.sendMessage(chat, {
                        video: buffer,
                        mimetype: 'video/mp4',
                        gifPlayback: true,
                        caption: `⟡ ${nombreBot}\n${saludo}, @${usuario}.\n✦ Aquí tienes mi menú de comandos.`,
                        mentions: [jid]
                    }, { quoted: msg })

                    await sock.sendMessage(chat, {
                        text: texto,
                        mentions: [jid]
                    })
                }

                videoEnviado = true

            } catch (error) {
                console.error('[MENU GIF]', error)
            }
        }

        // Si Catbox falla, enviar el menú normalmente
        if (!videoEnviado) {
            await sock.sendMessage(chat, {
                text: texto,
                mentions: [jid]
            }, { quoted: msg })
        }

    } catch (error) {
        console.error('[MENU]', error)

        await sock.sendMessage(chat, {
            text: '❌ Ocurrió un error al generar el menú.'
        }, { quoted: msg })
    }
}

handler.command = ['menu', 'help']
handler.help = ['menu']
handler.tags = ['informacion']
handler.menu = true

export default handler
