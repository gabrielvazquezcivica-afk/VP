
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
    'nsfw',
    'anime',
    'subbots',
    'otros'
]

const nombres = {
    informacion: 'INFORMACIÓN 📌',
    'on-off': 'ON / OFF 🔌',
    frases: 'FRASES 💭',
    grupo: 'GRUPOS 👥',
    'free fire': 'FREE FIRE 🎮',
    descargas: 'DESCARGAS 📥',
    buscador: 'BUSCADORES 🔎',
    herramientas: 'HERRAMIENTAS 🛠️',
    ia: 'INTELIGENCIA ARTIFICIAL 🤖',
    juegos: 'JUEGOS 🎮',
    rpg: 'RPG ⚔️',
    ventas: 'VENTAS 💰',
    owner: 'OWNER 👑',
    stickers: 'STICKERS 🎨',
    nsfw: 'NSFW 🔞',
    anime: 'ANIME 🌸',
    subbots: 'SUB-BOTS 🤖',
    otros: 'OTROS 📂'
}

const separador = '╰─────────★ ★ ★────────⬢'

const handler = async (sock, msg, { chat }) => {
    try {
        const jid = msg.key.participant || msg.key.remoteJid
        const usuario = msg.pushName || jid.split('@')[0]

        const config = globalThis.config || {}
        const prefijo = config.PREFIX || '.'
        const owner = config.OWNER_NAME || 'VIP BOT'

        const hora = Number(new Intl.DateTimeFormat('es-MX', {
            timeZone: 'America/Mexico_City',
            hour: '2-digit',
            hourCycle: 'h23'
        }).format(new Date()))

        let saludo
        let emoji

        if (hora >= 5 && hora < 12) {
            saludo = 'Buenos días'
            emoji = '🌅'
        } else if (hora >= 12 && hora < 19) {
            saludo = 'Buenas tardes'
            emoji = '☀️'
        } else {
            saludo = 'Buenas noches'
            emoji = '🌙'
        }

        const categorias = new Map()
        const vistos = new Set()
        const total = new Set()

        for (const plugin of globalThis.plugins.values()) {
            if (typeof plugin !== 'function' || vistos.has(plugin)) continue
            vistos.add(plugin)

            if (!Array.isArray(plugin.help)) continue

            const categoria = String(
                plugin.tags?.[0] || 'otros'
            ).toLowerCase()

            if (!categorias.has(categoria)) {
                categorias.set(categoria, [])
            }

            for (const comando of plugin.help) {
                const nombre = String(comando).trim()

                if (!nombre || /^(menu|help)$/i.test(nombre)) continue

                categorias.get(categoria).push(nombre)
                total.add(nombre)
            }
        }

        let texto = `╭━━━━━━━━━━━━━━━━━━
│
│ ${emoji} ¡${saludo}!
│
│ 👤 Usuario: ${usuario}
│ 👑 Owner: ${owner}
│ ⚙️ Prefijo: ${prefijo}
│ 📚 Comandos: ${total.size}
│
╰━━━━━━━━━━━━━━━━━━

       ✦ VIP BOT MENU ✦

`

        const ordenCompleto = [
            ...ordenTags,
            ...[...categorias.keys()].filter(
                tag => !ordenTags.includes(tag)
            )
        ]

        for (const categoria of ordenCompleto) {
            const comandos = categorias.get(categoria)

            if (!comandos?.length) continue

            const titulo = nombres[categoria] ||
                categoria.toUpperCase()

            texto += `╭─〔 ${titulo} 〕─⬢\n`

            for (const comando of comandos) {
                texto += `│ 🇦🇱 🎭 ${prefijo}${comando}\n`
            }

            texto += `${separador}\n\n`
        }

        texto += `✧ Gracias por utilizar VIP BOT ✧`

        // Reacción al comando
        try {
            await sock.sendMessage(chat, {
                react: {
                    text: '🇦🇱',
                    key: msg.key
                }
            })
        } catch (error) {
            console.error('[MENU REACTION]', error.message)
        }

        // Enviar vídeo MP4 de Catbox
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
                    throw new Error(`Error HTTP ${response.status}`)
                }

                const buffer = Buffer.from(
                    await response.arrayBuffer()
                )

                if (!buffer.length) {
                    throw new Error('El archivo está vacío')
                }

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

        // Si falla el vídeo, enviar el menú en texto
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
