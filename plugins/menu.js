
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
    informacion: { nombre: 'INFORMACIÓN', emoji: '📄' },
    'on-off': { nombre: 'AJUSTES', emoji: '⚙️' },
    frases: { nombre: 'FRASES', emoji: '💘' },
    grupo: { nombre: 'GRUPOS', emoji: '🪼' },
    'free fire': { nombre: 'FREE FIRE', emoji: '🎰' },
    descargas: { nombre: 'DESCARGAS', emoji: '🩸' },
    buscador: { nombre: 'SEARCH', emoji: '🔍' },
    herramientas: { nombre: 'HERRAMIENTAS', emoji: '🛠️' },
    ia: { nombre: 'INTELIGENCIAS', emoji: '🤖' },
    juegos: { nombre: 'JUEGOS', emoji: '🎮' },
    rpg: { nombre: 'RPG', emoji: '💰' },
    ventas: { nombre: 'VENTAS', emoji: '💎' },
    owner: { nombre: 'OWNER', emoji: '💐' },
    stickers: { nombre: 'STICKER', emoji: '🏵️' },
    anime: { nombre: 'ANIME', emoji: '🌸' },
    subbots: { nombre: 'SUB-BOTS', emoji: '🤖' },
    otros: { nombre: 'OTROS', emoji: '✨' }
}

const inicio = '𓂃ෆ˚────୨ৎ────𐚁๋࣭⭑ֶָ֢'
const final = '˚₊‧✩ ˚₊‧꒰ა ໒꒱ ‧₊˚ ✩‧₊˚'

const handler = async (sock, msg, { chat }) => {
    try {
        const jid = msg.key.participant || msg.key.remoteJid
        const usuario = msg.pushName || jid.split('@')[0]

        const config = globalThis.config || {}
        const owner = config.OWNER_NAME || 'VIP BOT'
        const prefijo = config.PREFIX || '.'

        const hora = Number(new Intl.DateTimeFormat('es-MX', {
            timeZone: 'America/Mexico_City',
            hour: '2-digit',
            hourCycle: 'h23'
        }).format(new Date()))

        const saludo = hora >= 5 && hora < 12
            ? 'Buenos días'
            : hora >= 12 && hora < 19
                ? 'Buenas tardes'
                : 'Buenas noches'

        const lista = new Map()
        const vistos = new Set()
        const total = new Set()

        for (const plugin of globalThis.plugins.values()) {
            if (typeof plugin !== 'function' || vistos.has(plugin)) continue
            vistos.add(plugin)

            if (!Array.isArray(plugin.help)) continue

            const tag = String(
                plugin.tags?.[0] || 'otros'
            ).toLowerCase()

            // Omitir categorías de contenido sexual explícito
            if (['nsfw', 'gifs-nsfw'].includes(tag)) continue

            if (!lista.has(tag)) lista.set(tag, [])

            for (const item of plugin.help) {
                const comando = String(item).trim()

                if (!comando || /^(menu|help)$/i.test(comando)) continue
                if (/^doxear$/i.test(comando)) continue

                lista.get(tag).push(comando)
                total.add(comando)
            }
        }

        let texto = `¡Hola @${usuario}!

⊹ ࣪ ˖⤷💙 Dueño de ${config.BOT_NAME || 'VIP BOT'}

📞: ${owner}

${inicio}
                MENÚS

𖦹°‧★🔖${prefijo}menu
𖦹°‧★🔖${prefijo}help
${final}

`

        const ordenCompleto = [
            ...ordenTags,
            ...[...lista.keys()].filter(tag => !ordenTags.includes(tag))
        ]

        for (const tag of ordenCompleto) {
            const comandos = lista.get(tag)
            if (!comandos?.length) continue

            const info = categorias[tag] || {
                nombre: tag.toUpperCase(),
                emoji: '✨'
            }

            texto += `${inicio}
                ${info.nombre}

`

            for (const comando of comandos) {
                texto += `𖦹°‧★${info.emoji}${prefijo}${comando}\n`
            }

            texto += `${final}\n\n`
        }

        texto += `⊹ ࣪ ˖✧ Gracias por utilizar ${config.BOT_NAME || 'VIP BOT'} ✧`

        // Reacción al comando
        try {
            await sock.sendMessage(chat, {
                react: {
                    text: '💙',
                    key: msg.key
                }
            })
        } catch {}

        // Envío del vídeo MP4 de Catbox
        let enviado = false

        if (
            typeof GIF_MENU === 'string' &&
            GIF_MENU.startsWith('https://files.catbox.moe/') &&
            GIF_MENU.endsWith('.mp4') &&
            !GIF_MENU.includes('TU-VIDEO')
        ) {
            try {
                const response = await fetch(GIF_MENU)

                if (!response.ok) {
                    throw new Error(`HTTP ${response.status}`)
                }

                const buffer = Buffer.from(
                    await response.arrayBuffer()
                )

                await sock.sendMessage(chat, {
                    video: buffer,
                    mimetype: 'video/mp4',
                    gifPlayback: true,
                    caption: texto,
                    mentions: [jid]
                }, { quoted: msg })

                enviado = true

            } catch (error) {
                console.error('[MENU GIF]', error)
            }
        }

        if (!enviado) {
            await sock.sendMessage(chat, {
                text: texto,
                mentions: [jid]
            }, { quoted: msg })
        }

    } catch (error) {
        console.error('[MENU]', error)

        await sock.sendMessage(chat, {
            text: '❌ No se pudo generar el menú.'
        }, { quoted: msg })
    }
}

handler.command = ['menu', 'help']
handler.help = ['menu']
handler.tags = ['informacion']
handler.menu = true

export default handler
