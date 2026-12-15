
const GIF_MENU = 'https://i.postimg.cc/vBbMnxrf/adworker-gif-9cb9d094-0501-4305-bccf-efad7a10e9e5.gif'

const nombres = {
    informacion: '📌 INFORMACIÓN',
    'on-off': '🔌 ON / OFF',
    frases: '☁️ FRASES',
    grupo: '👥 GRUPO',
    'free fire': '🎮 FREE FIRE',
    descargas: '📥 DESCARGAS',
    buscador: '🔎 BUSCADOR',
    herramientas: '🛠️ HERRAMIENTAS',
    ia: '🤖 INTELIGENCIA ARTIFICIAL',
    juegos: '🎮 JUEGOS',
    rpg: '⚔️ RPG',
    ventas: '💰 VENTAS',
    owner: '👑 OWNER',
    stickers: '🎨 STICKERS',
    nsfw: '🌙 NSFW',
    anime: '🌸 ANIME',
    subbots: '🤖 SUB-BOT',
    otros: '📂 OTROS'
}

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

        const saludo = hora >= 5 && hora < 12
            ? '¡Buenos días!'
            : hora >= 12 && hora < 19
                ? '¡Buenas tardes!'
                : '¡Buenas noches!'

        const categorias = new Map()
        const vistos = new Set()
        const comandosTotales = new Set()

        for (const plugin of globalThis.plugins.values()) {
            if (typeof plugin !== 'function' || vistos.has(plugin)) continue
            vistos.add(plugin)

            if (!Array.isArray(plugin.help)) continue

            const categoria = String(plugin.tags?.[0] || 'otros').toLowerCase()

            if (!categorias.has(categoria)) {
                categorias.set(categoria, [])
            }

            for (const comando of plugin.help) {
                const nombre = String(comando).trim()

                if (!nombre || /^(menu|help)$/i.test(nombre)) continue

                categorias.get(categoria).push(nombre)
                comandosTotales.add(nombre)
            }
        }

        let texto = `╭━━━〔 VIP BOT 〕━━━╮
│
│ ${saludo}
│
│ 🇦🇱 USUARIO
│ ${usuario}
│
│ 🇦🇱 Owner: ${owner}
│ 🇦🇱 Prefijo: ${prefijo}
│ 🇦🇱 Comandos: ${comandosTotales.size}
│
╰━━━━━━━━━━━━━━━━━━╯

       ✧ LISTA DE COMANDOS ✧

`

        for (const [categoria, comandos] of categorias) {
            if (!comandos.length) continue

            const titulo = nombres[categoria] || categoria.toUpperCase()

            texto += `╭━━〔 ${titulo} 〕━━╮\n`

            for (const comando of comandos) {
                texto += `│ 🇦🇱 ${prefijo}${comando}\n`
            }

            texto += `╰━━━━━━━━━━━━━━━━━━╯\n\n`
        }

        texto += `       ✧ VIP BOT ✧
   Gracias por utilizar el bot.`

        // Reacción al comando del usuario
        try {
            await sock.sendMessage(chat, {
                react: {
                    text: '🇦🇱',
                    key: msg.key
                }
            })
        } catch {}

        // Intentar enviar la animación MP4
        let enviado = false

        if (
            typeof GIF_MENU === 'string' &&
            /^https?:\/\//i.test(GIF_MENU) &&
            !GIF_MENU.includes('TU-ENLACE-DIRECTO')
        ) {
            try {
                const response = await fetch(GIF_MENU)

                if (!response.ok) {
                    throw new Error(`HTTP ${response.status}`)
                }

                const tipo = response.headers.get('content-type') || ''

                if (!tipo.includes('video/mp4')) {
                    throw new Error('El enlace no contiene un MP4')
                }

                const buffer = Buffer.from(await response.arrayBuffer())

                await sock.sendMessage(chat, {
                    video: buffer,
                    mimetype: 'video/mp4',
                    gifPlayback: true,
                    caption: texto,
                    mentions: [jid]
                }, { quoted: msg })

                enviado = true
            } catch (error) {
                console.error('[MENU GIF]', error.message)
            }
        }

        // Si falla el GIF, enviar el menú como texto
        if (!enviado) {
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
