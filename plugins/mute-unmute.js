
import fs from 'node:fs'
import path from 'node:path'

const DB_DIR = './database'
const DB_FILE = path.join(DB_DIR, 'mutedUsers.json')

const handler = {}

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

function coinciden(a = [], b = []) {
    return a.some(id => b.includes(id))
}

function cargarDB() {
    try {
        if (!fs.existsSync(DB_DIR)) {
            fs.mkdirSync(DB_DIR, { recursive: true })
        }

        if (!fs.existsSync(DB_FILE)) {
            fs.writeFileSync(DB_FILE, '{}')
        }

        return JSON.parse(
            fs.readFileSync(DB_FILE, 'utf8')
        )
    } catch (error) {
        console.error('[MUTE DATABASE]', error)
        return {}
    }
}

function guardarDB(db) {
    fs.mkdirSync(DB_DIR, { recursive: true })

    fs.writeFileSync(
        DB_FILE,
        JSON.stringify(db, null, 2)
    )
}

handler.run = async (sock, m, { chat, sender, command }) => {
    try {
        if (!chat.endsWith('@g.us')) {
            await sock.sendMessage(chat, {
                text: '❌ 𝘌𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰 𝘴𝘰𝘭𝘰 𝘧𝘶𝘯𝘤𝘪𝘰𝘯𝘢 𝘦𝘯 𝘨𝘳𝘶𝘱𝘰𝘴.'
            }, { quoted: m })
            return
        }

        const metadata = await sock.groupMetadata(chat)
        const participantes = metadata.participants || []

        const usuarioInfo = participantes.find(p =>
            obtenerIds(p).includes(normalizarJid(sender))
        )

        const esAdmin =
            usuarioInfo?.admin === 'admin' ||
            usuarioInfo?.admin === 'superadmin'

        if (!esAdmin) {
            await sock.sendMessage(chat, {
                text: '🥶 𝘚𝘰𝘭𝘰 𝘭𝘰𝘴 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳𝘦𝘴 𝘱𝘶𝘦𝘥𝘦𝘯 𝘶𝘴𝘢𝘳 𝘦𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰.'
            }, { quoted: m })

            await sock.sendMessage(chat, {
                react: { text: '🥶', key: m.key }
            })
            return
        }

        const idsBot = [
            sock.user?.id,
            sock.user?.jid,
            sock.user?.lid
        ].filter(Boolean).map(normalizarJid)

        const botInfo = participantes.find(p =>
            coinciden(obtenerIds(p), idsBot)
        )

        const botEsAdmin =
            botInfo?.admin === 'admin' ||
            botInfo?.admin === 'superadmin'

        if (!botEsAdmin) {
            await sock.sendMessage(chat, {
                text: '🌵 𝘕𝘦𝘤𝘦𝘴𝘪𝘵𝘰 𝘴𝘦𝘳 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳 𝘱𝘢𝘳𝘢 𝘱𝘰𝘥𝘦𝘳 𝘦𝘫𝘦𝘤𝘶𝘵𝘢𝘳 𝘦𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰.'
            }, { quoted: m })

            await sock.sendMessage(chat, {
                react: { text: '🌵', key: m.key }
            })
            return
        }

        const contexto =
            m.message?.extendedTextMessage?.contextInfo ||
            m.message?.imageMessage?.contextInfo ||
            m.message?.videoMessage?.contextInfo ||
            {}

        const target =
            contexto.mentionedJid?.[0] ||
            contexto.participant

        if (!target) {
            await sock.sendMessage(chat, {
                text: '❌ 𝘌𝘵𝘪𝘲𝘶𝘦𝘵𝘢 𝘢 𝘶𝘯 𝘶𝘴𝘶𝘢𝘳𝘪𝘰 𝘰 𝘳𝘦𝘴𝘱𝘰𝘯𝘥𝘦 𝘢 𝘴𝘶 𝘮𝘦𝘯𝘴𝘢𝘫𝘦.'
            }, { quoted: m })
            return
        }

        const targetNormalizado = normalizarJid(target)

        const targetInfo = participantes.find(p =>
            obtenerIds(p).includes(targetNormalizado)
        )

        if (!targetInfo) {
            await sock.sendMessage(chat, {
                text: '❌ 𝘕𝘰 𝘴𝘦 𝘦𝘯𝘤𝘰𝘯𝘵𝘳𝘰́ 𝘢 𝘦𝘴𝘦 𝘶𝘴𝘶𝘢𝘳𝘪𝘰 𝘦𝘯 𝘦𝘭 𝘨𝘳𝘶𝘱𝘰.'
            }, { quoted: m })
            return
        }

        const idsTarget = obtenerIds(targetInfo)

        const idsBotTarget = [
            sock.user?.id,
            sock.user?.jid,
            sock.user?.lid
        ].filter(Boolean).map(normalizarJid)

        if (coinciden(idsTarget, idsBotTarget)) {
            await sock.sendMessage(chat, {
                text: '❌ 𝘕𝘰 𝘱𝘶𝘦𝘥𝘦𝘴 𝘴𝘪𝘭𝘦𝘯𝘤𝘪𝘢𝘳 𝘢𝘭 𝘣𝘰𝘵.'
            }, { quoted: m })
            return
        }

        const db = cargarDB()
        const lista = db[chat] || []

        const yaSilenciado = lista.some(id =>
            idsTarget.includes(normalizarJid(id))
        )

        if (command === 'mute') {
            if (yaSilenciado) {
                await sock.sendMessage(chat, {
                    text: '🔕 𝘌𝘴𝘵𝘦 𝘶𝘴𝘶𝘢𝘳𝘪𝘰 𝘺𝘢 𝘦𝘴𝘵𝘢́ 𝘴𝘪𝘭𝘦𝘯𝘤𝘪𝘢𝘥𝘰.'
                }, { quoted: m })
                return
            }

            db[chat] = [...new Set([...lista, ...idsTarget])]
            guardarDB(db)

            await sock.sendMessage(chat, {
                text: `🔕 *𝘜𝘚𝘜𝘈𝘙𝘐𝘖 𝘚𝘐𝘓𝘌𝘕𝘊𝘐𝘈𝘋𝘖*\n\n> 𝘜𝘴𝘶𝘢𝘳𝘪𝘰: @${target.split('@')[0]}\n> 𝘚𝘪𝘭𝘦𝘯𝘤𝘪𝘢𝘥𝘰 𝘱𝘰𝘳: @${sender.split('@')[0]}`,
                mentions: [target, sender]
            }, { quoted: m })

            await sock.sendMessage(chat, {
                react: { text: '🔕', key: m.key }
            })

        } else if (command === 'unmute') {
            if (!yaSilenciado) {
                await sock.sendMessage(chat, {
                    text: '🔔 𝘌𝘴𝘵𝘦 𝘶𝘴𝘶𝘢𝘳𝘪𝘰 𝘯𝘰 𝘦𝘴𝘵𝘢́ 𝘴𝘪𝘭𝘦𝘯𝘤𝘪𝘢𝘥𝘰.'
                }, { quoted: m })
                return
            }

            db[chat] = lista.filter(id =>
                !idsTarget.includes(normalizarJid(id))
            )

            guardarDB(db)

            await sock.sendMessage(chat, {
                text: `🔔 *𝘚𝘐𝘓𝘌𝘕𝘊𝘐𝘖 𝘙𝘌𝘛𝘐𝘙𝘈𝘋𝘖*\n\n> 𝘜𝘴𝘶𝘢𝘳𝘪𝘰: @${target.split('@')[0]}\n> 𝘈𝘤𝘤𝘪𝘰́𝘯 𝘳𝘦𝘢𝘭𝘪𝘻𝘢𝘥𝘢 𝘱𝘰𝘳: @${sender.split('@')[0]}`,
                mentions: [target, sender]
            }, { quoted: m })

            await sock.sendMessage(chat, {
                react: { text: '🔔', key: m.key }
            })
        }

    } catch (error) {
        console.error('[MUTE]', error)

        await sock.sendMessage(chat, {
            text: '❌ 𝘖𝘤𝘶𝘳𝘳𝘪𝘰́ 𝘶𝘯 𝘦𝘳𝘳𝘰𝘳 𝘢𝘭 𝘦𝘫𝘦𝘤𝘶𝘵𝘢𝘳 𝘦𝘭 𝘤𝘰𝘮𝘢𝘯𝘥𝘰.'
        }, { quoted: m }).catch(() => {})
    }
}

handler.command = ['mute', 'unmute']
handler.help = ['mute @usuario', 'unmute @usuario']
handler.tags = ['grupo']
handler.menu = true
handler.group = true
handler.admin = true

export default handler
