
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

        const cerrado = command === 'cerrar'

        await sock.groupSettingUpdate(
            chat,
            cerrado ? 'announcement' : 'not_announcement'
        )

        const texto = cerrado
            ? `🔒 *𝘎𝘙𝘜𝘗𝘖 𝘊𝘌𝘙𝘙𝘈𝘋𝘖*\n\n> 𝘚𝘰𝘭𝘰 𝘭𝘰𝘴 𝘢𝘥𝘮𝘪𝘯𝘴 𝘱𝘶𝘦𝘥𝘦𝘯 𝘦𝘯𝘷𝘪𝘢𝘳 𝘮𝘦𝘯𝘴𝘢𝘫𝘦𝘴.\n\n> 𝘊𝘦𝘳𝘳𝘢𝘥𝘰 𝘱𝘰𝘳: @${sender.split('@')[0]}`
            : `🔓 *𝘎𝘙𝘜𝘗𝘖 𝘈𝘉𝘐𝘌𝘙𝘛𝘖*\n\n> 𝘛𝘰𝘥𝘰𝘴 𝘭𝘰𝘴 𝘮𝘪𝘦𝘮𝘣𝘳𝘰𝘴 𝘱𝘶𝘦𝘥𝘦𝘯 𝘦𝘯𝘷𝘪𝘢𝘳 𝘮𝘦𝘯𝘴𝘢𝘫𝘦𝘴.\n\n> 𝘈𝘣𝘪𝘦𝘳𝘵𝘰 𝘱𝘰𝘳: @${sender.split('@')[0]}`

        await sock.sendMessage(chat, {
            text: texto,
            mentions: [sender]
        }, { quoted: m })

        await sock.sendMessage(chat, {
            react: {
                text: cerrado ? '🔒' : '🔓',
                key: m.key
            }
        })

    } catch (error) {
        console.error('[CERRAR/ABRIR]', error)

        await sock.sendMessage(chat, {
            text: '❌ 𝘖𝘤𝘶𝘳𝘳𝘪𝘰́ 𝘶𝘯 𝘦𝘳𝘳𝘰𝘳 𝘢𝘭 𝘦𝘫𝘦𝘤𝘶𝘵𝘢𝘳 𝘦𝘭 𝘤𝘰𝘮𝘢𝘯𝘥𝘰.'
        }, { quoted: m }).catch(() => {})
    }
}

handler.command = ['cerrar', 'abrir']
handler.help = ['cerrar', 'abrir']
handler.tags = ['grupo']
handler.menu = true
handler.group = true
handler.admin = true

export default handler
