
const GIF_MENU = 'https://i.postimg.cc/vBbMnxrf/adworker-gif-9cb9d094-0501-4305-bccf-efad7a10e9e5.gif'

function negrita(texto) {
    const letras = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'
    const estilo = '𝗔𝗕𝗖𝗗𝗘𝗙𝗚𝗛𝗜𝗝𝗞𝗟𝗠𝗡𝗢𝗣𝗤𝗥𝗦𝗧𝗨𝗩𝗪𝗫𝗬𝗭'

    return [...String(texto).toUpperCase()].map(letra => {
        const i = letras.indexOf(letra)
        return i === -1 ? letra : estilo[i]
    }).join('')
}

function cursiva(texto) {
    const letras = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz'
    const estilo = '𝘈𝘉𝘊𝘋𝘌𝘍𝘎𝘏𝘐𝘑𝘒𝘓𝘔𝘕𝘖𝘗𝘘𝘙𝘚𝘛𝘜𝘝𝘞𝘟𝘠𝘡𝘢𝘣𝘤𝘥𝘦𝘧𝘨𝘩𝘪𝘫𝘬𝘭𝘮𝘯𝘰𝘱𝘲𝘳𝘴𝘵𝘶𝘷𝘸𝘹𝘺𝘻'

    return [...String(texto)].map(letra => {
        const i = letras.indexOf(letra)
        return i === -1 ? letra : estilo[i]
    }).join('')
}

const handler = async (sock, msg, { chat }) => {
    try {
        const jid = msg.key.participant || msg.key.remoteJid
        const numero = jid.split('@')[0]

        const hora = Number(new Intl.DateTimeFormat('es-MX', {
            timeZone: 'America/Mexico_City',
            hour: '2-digit',
            hourCycle: 'h23'
        }).format(new Date()))

        const saludo = hora >= 5 && hora < 12
            ? 'buenos días'
            : hora >= 12 && hora < 19
                ? 'buenas tardes'
                : 'buenas noches'

        const nombres = {
            informacion: 'INFORMACIÓN',
            'on-off': 'ACTIVAR / DESACTIVAR',
            frases: 'FRASES',
            grupo: 'GRUPOS',
            'free fire': 'FREE FIRE',
            descargas: 'DESCARGAS',
            buscador: 'BUSCADORES',
            herramientas: 'HERRAMIENTAS',
            ia: 'INTELIGENCIA ARTIFICIAL',
            juegos: 'JUEGOS',
            rpg: 'RPG',
            ventas: 'VENTAS',
            owner: 'PROPIETARIO',
            stickers: 'STICKERS',
            nsfw: 'NSFW',
            anime: 'ANIME',
            subbots: 'SUB-BOT',
            otros: 'OTROS'
        }

        const categorias = new Map()
        const vistos = new Set()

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
            }
        }

        let texto = `✦ *𝙑𝙄𝙋 𝘽𝙊𝙏* ✦

Hola @${numero}, ¡${saludo}! 👋
Soy *VIP BOT* y estos son mis comandos.

`

        for (const [categoria, comandos] of categorias) {
            if (!comandos.length) continue

            texto += `*${negrita(nombres[categoria] || categoria)}*\n`

            for (const comando of comandos) {
                texto += `› ${cursiva(comando)}\n`
            }

            texto += '\n'
        }

        texto += `✧ 𝘿𝙄𝙎𝙁𝙍𝙐𝙏𝘼 𝘿𝙀 𝙑𝙄𝙋 𝘽𝙊𝙏 ✧`

        const gifValido = typeof GIF_MENU === 'string' &&
            /^https?:\/\//i.test(GIF_MENU) &&
            !GIF_MENU.includes('TU-ENLACE-DIRECTO')

        if (gifValido) {
            await sock.sendMessage(chat, {
                video: { url: GIF_MENU },
                gifPlayback: true,
                caption: texto,
                mentions: [jid]
            }, { quoted: msg })
        } else {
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
