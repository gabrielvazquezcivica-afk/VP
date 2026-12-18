
import fs from 'node:fs'
import path from 'node:path'

const DB_DIR = './database'
const DB_FILE = path.join(DB_DIR, 'modoadmin.json')

if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true })
}

if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, '{}')
}

function cargarModos() {
    try {
        return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))
    } catch {
        return {}
    }
}

function guardarModos(data) {
    fs.writeFileSync(
        DB_FILE,
        JSON.stringify(data, null, 2)
    )
}

function normalizarJid(jid = '') {
    return String(jid).replace(/:\d+@/, '@').trim()
}

function obtenerIds(p = {}) {
    return [
        p.id,
        p.jid,
        p.lid,
        p.phoneNumber
    ].filter(Boolean).map(normalizarJid)
}

const handler = {}

handler.run = async (sock, m, { chat, sender, args }) => {
    try {
        if (!chat.endsWith('@g.us')) {
            return sock.sendMessage(chat, {
                text: '𝘌𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰 𝘴𝘰𝘭𝘰 𝘧𝘶𝘯𝘤𝘪𝘰𝘯𝘢 𝘦𝘯 𝘨𝘳𝘶𝘱𝘰𝘴.'
            }, { quoted: m })
        }

        const metadata = await sock.groupMetadata(chat)

        const participante = metadata.participants.find(p =>
            obtenerIds(p).includes(normalizarJid(sender))
        )

        const esAdmin = [
            'admin',
            'superadmin'
        ].includes(participante?.admin)

        const citado = await globalThis.sistema(
            sock,
            chat,
            'VIP BOT 🇦🇱'
        )

        if (!esAdmin) {
            await sock.sendMessage(chat, {
                text: '🥶 𝘚𝘰𝘭𝘰 𝘭𝘰𝘴 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳𝘦𝘴 𝘱𝘶𝘦𝘥𝘦𝘯 𝘶𝘴𝘢𝘳 𝘦𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰.'
            }, { quoted: citado })

            return sock.sendMessage(chat, {
                react: { text: '🥶', key: m.key }
            })
        }

        const accion = String(args[0] || '').toLowerCase()

        if (!['on', 'off'].includes(accion)) {
            return sock.sendMessage(chat, {
                text: '*「 MODO ADMIN 」*\n\n> .modoadmin on\n> .modoadmin off'
            }, { quoted: citado })
        }

        const modos = cargarModos()
        const activar = accion === 'on'

        if (modos[chat] === activar) {
            return sock.sendMessage(chat, {
                text: activar
                    ? '🔒 𝘌𝘭 𝘮𝘰𝘥𝘰 𝘢𝘥𝘮𝘪𝘯 𝘺𝘢 𝘦𝘴𝘵𝘢́ 𝘢𝘤𝘵𝘪𝘷𝘢𝘥𝘰.'
                    : '🔓 𝘌𝘭 𝘮𝘰𝘥𝘰 𝘢𝘥𝘮𝘪𝘯 𝘺𝘢 𝘦𝘴𝘵𝘢́ 𝘥𝘦𝘴𝘢𝘤𝘵𝘪𝘷𝘢𝘥𝘰.'
            }, { quoted: citado })
        }

        if (activar) {
            modos[chat] = true
        } else {
            delete modos[chat]
        }

        guardarModos(modos)

        await sock.sendMessage(chat, {
    text: activar
        ? '🔒 Modo admin activado.'
        : '🔓 Modo admin desactivado.'
}, { quoted: citado })

        await sock.sendMessage(chat, {
            react: {
                text: activar ? '🔒' : '🔓',
                key: m.key
            }
        })

    } catch (error) {
        console.error('[MODOADMIN]', error)

        await sock.sendMessage(chat, {
            text: '𝘖𝘤𝘶𝘳𝘳𝘪𝘰́ 𝘶𝘯 𝘦𝘳𝘳𝘰𝘳 𝘢𝘭 𝘤𝘢𝘮𝘣𝘪𝘢𝘳 𝘦𝘭 𝘮𝘰𝘥𝘰 𝘢𝘥𝘮𝘪𝘯.'
        }, { quoted: m }).catch(() => {})
    }
}

handler.command = ['modoadmin']
handler.help = ['modoadmin on/off']
handler.tags = ['grupo']
handler.menu = true
handler.group = true
handler.admin = true

export default handler
