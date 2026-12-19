
import fs from 'node:fs'
import path from 'node:path'

const DB_DIR = './database'
const DB_FILE = path.join(DB_DIR, 'antilink.json')

if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true })
}

function cargarConfig() {
    try {
        if (!fs.existsSync(DB_FILE)) return {}
        return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))
    } catch {
        return {}
    }
}

function guardarConfig(data) {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2))
}

function normalizarJid(jid = '') {
    return String(jid).replace(/:\d+@/, '@').trim()
}

function obtenerIds(...ids) {
    return ids
        .filter(Boolean)
        .map(normalizarJid)
}

function coinciden(a = [], b = []) {
    return a.some(id => b.includes(id))
}

function obtenerTexto(msg) {
    const m = msg.message || {}

    return (
        m.conversation ||
        m.extendedTextMessage?.text ||
        m.imageMessage?.caption ||
        m.videoMessage?.caption ||
        m.documentMessage?.caption ||
        m.documentWithCaptionMessage?.message?.documentMessage?.caption ||
        ''
    )
}

function contieneLink(texto = '') {
    const regex = /(?:https?:\/\/|www\.)[^\s]+|(?:[a-z0-9-]+\.)+[a-z]{2,}(?:\/[^\s]*)?/i
    return regex.test(texto)
}

async function revisarAntiLink(sock, msg) {
    try {
        if (!msg?.message || msg.key?.fromMe) return

        const chat = msg.key.remoteJid
        if (!chat?.endsWith('@g.us')) return

        const config = cargarConfig()
        if (!config[chat]) return

        const texto = obtenerTexto(msg)
        if (!contieneLink(texto)) return

        const sender =
            msg.key.participant ||
            msg.key.participantAlt ||
            msg.participant

        if (!sender) return

        const metadata = await sock.groupMetadata(chat)
        const participantes = metadata.participants || []

        const usuarioIds = obtenerIds(sender)

        const usuario = participantes.find(p =>
            coinciden(
                obtenerIds(p.id, p.jid, p.lid, p.phoneNumber),
                usuarioIds
            )
        )

        const esAdmin =
            usuario?.admin === 'admin' ||
            usuario?.admin === 'superadmin'

        // Los administradores pueden enviar enlaces.
        if (esAdmin) return

        const botIds = obtenerIds(
            sock.user?.id,
            sock.user?.jid,
            sock.user?.lid
        )

        const bot = participantes.find(p =>
            coinciden(
                obtenerIds(p.id, p.jid, p.lid, p.phoneNumber),
                botIds
            )
        )

        const botEsAdmin =
            bot?.admin === 'admin' ||
            bot?.admin === 'superadmin'

        if (!botEsAdmin) return

        // Elimina el mensaje sin citarlo ni mostrar su contenido.
        await sock.sendMessage(chat, {
            delete: msg.key
        })

        // Aviso nuevo: únicamente menciona al usuario.
        await sock.sendMessage(chat, {
            text: `⚠️ *𝘈𝘕𝘛𝘐𝘓𝘐𝘕𝘒*\n\n> @${sender.split('@')[0]} 𝘕𝘰 𝘵𝘪𝘦𝘯𝘦 𝘱𝘦𝘳𝘮𝘪𝘴𝘰 𝘥𝘦 𝘦𝘯𝘷𝘪𝘢𝘳 𝘦𝘯𝘭𝘢𝘤𝘦𝘴 𝘦𝘯 𝘦𝘴𝘵𝘦 𝘨𝘳𝘶𝘱𝘰.`,
            mentions: [sender]
        })

    } catch (error) {
        console.error('Error en antilink:', error)
    }
}

// Revisión de mensajes normales y comandos.
globalThis.checkAntiLink = revisarAntiLink

const handler = async (sock, msg, { chat, args }) => {
    chat = chat || msg.key.remoteJid

    if (!chat?.endsWith('@g.us')) {
        return sock.sendMessage(chat, {
            text: '⚠️ 𝘌𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰 𝘴𝘰𝘭𝘰 𝘧𝘶𝘯𝘤𝘪𝘰𝘯𝘢 𝘦𝘯 𝘨𝘳𝘶𝘱𝘰𝘴.'
        }, { quoted: msg })
    }

    const metadata = await sock.groupMetadata(chat)
    const participantes = metadata.participants || []

    const sender =
        msg.key.participant ||
        msg.key.participantAlt ||
        msg.participant

    const usuario = participantes.find(p =>
        coinciden(
            obtenerIds(p.id, p.jid, p.lid, p.phoneNumber),
            obtenerIds(sender)
        )
    )

    const esAdmin =
        usuario?.admin === 'admin' ||
        usuario?.admin === 'superadmin'

    if (!esAdmin) {
        return sock.sendMessage(chat, {
            text: '⛔ 𝘚𝘰𝘭𝘢𝘮𝘦𝘯𝘵𝘦 𝘭𝘰𝘴 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳𝘦𝘴 𝘱𝘶𝘦𝘥𝘦𝘯 𝘤𝘰𝘯𝘧𝘪𝘨𝘶𝘳𝘢𝘳 𝘦𝘭 𝘢𝘯𝘵𝘪𝘭𝘪𝘯𝘬.'
        }, { quoted: msg })
    }

    const opcion = String(args?.[0] || '').toLowerCase()
    const config = cargarConfig()

    if (opcion === 'on') {
        if (config[chat]) {
            return sock.sendMessage(chat, {
                text: '⚠️ 𝘌𝘭 𝘢𝘯𝘵𝘪𝘭𝘪𝘯𝘬 𝘺𝘢 𝘦𝘴𝘵𝘢́ 𝘢𝘤𝘵𝘪𝘷𝘢𝘥𝘰.'
            }, { quoted: msg })
        }

        config[chat] = true
        guardarConfig(config)

        return sock.sendMessage(chat, {
            text: '✅ *𝘈𝘕𝘛𝘐𝘓𝘐𝘕𝘒 𝘈𝘊𝘛𝘐𝘝𝘈𝘋𝘖*\n\n> 𝘓𝘰𝘴 𝘦𝘯𝘭𝘢𝘤𝘦𝘴 𝘥𝘦 𝘭𝘰𝘴 𝘮𝘪𝘦𝘮𝘣𝘳𝘰𝘴 𝘴𝘦𝘳𝘢́𝘯 𝘦𝘭𝘪𝘮𝘪𝘯𝘢𝘥𝘰𝘴.\n> 𝘓𝘰𝘴 𝘢𝘥𝘮𝘪𝘯𝘴 𝘴𝘪́ 𝘱𝘶𝘦𝘥𝘦𝘯 𝘦𝘯𝘷𝘪𝘢𝘳 𝘦𝘯𝘭𝘢𝘤𝘦𝘴.'
        }, { quoted: msg })
    }

    if (opcion === 'off') {
        if (!config[chat]) {
            return sock.sendMessage(chat, {
                text: '⚠️ 𝘌𝘭 𝘢𝘯𝘵𝘪𝘭𝘪𝘯𝘬 𝘺𝘢 𝘦𝘴𝘵𝘢́ 𝘥𝘦𝘴𝘢𝘤𝘵𝘪𝘷𝘢𝘥𝘰.'
            }, { quoted: msg })
        }

        delete config[chat]
        guardarConfig(config)

        return sock.sendMessage(chat, {
            text: '🔕 *𝘈𝘕𝘛𝘐𝘓𝘐𝘕𝘒 𝘋𝘌𝘚𝘈𝘊𝘛𝘐𝘝𝘈𝘋𝘖*\n\n> 𝘓𝘢 𝘱𝘳𝘰𝘵𝘦𝘤𝘤𝘪𝘰́𝘯 𝘥𝘦 𝘦𝘯𝘭𝘢𝘤𝘦𝘴 𝘩𝘢 𝘴𝘪𝘥𝘰 𝘥𝘦𝘴𝘢𝘤𝘵𝘪𝘷𝘢𝘥𝘢.'
        }, { quoted: msg })
    }

    return sock.sendMessage(chat, {
        text: '*𝘈𝘕𝘛𝘐𝘓𝘐𝘕𝘒*\n\n> .antilink on\n𝘈𝘤𝘵𝘪𝘷𝘢𝘳 𝘱𝘳𝘰𝘵𝘦𝘤𝘤𝘪𝘰́𝘯.\n\n> .antilink off\n𝘋𝘦𝘴𝘢𝘤𝘵𝘪𝘷𝘢𝘳 𝘱𝘳𝘰𝘵𝘦𝘤𝘤𝘪𝘰́𝘯.'
    }, { quoted: msg })
}

handler.command = ['antilink']
handler.help = ['antilink on', 'antilink off']
handler.tags = ['grupo']
handler.menu = true
handler.group = true

export default handler
