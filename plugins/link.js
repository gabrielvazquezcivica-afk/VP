
const handler = async (sock, m, { chat }) => {
    chat = chat || m.key.remoteJid

    if (!chat?.endsWith('@g.us')) {
        return sock.sendMessage(chat, {
            text: '*𝘌𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰 𝘴𝘰𝘭𝘰 𝘧𝘶𝘯𝘤𝘪𝘰𝘯𝘢 𝘦𝘯 𝘨𝘳𝘶𝘱𝘰𝘴.*'
        }, { quoted: m })
    }

    let metadata

    try {
        metadata = await sock.groupMetadata(chat)
    } catch (error) {
        console.error('[LINK] Error:', error)

        return sock.sendMessage(chat, {
            text: '*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘰𝘣𝘵𝘦𝘯𝘦𝘳 𝘭𝘢 𝘪𝘯𝘧𝘰𝘳𝘮𝘢𝘤𝘪𝘰́𝘯 𝘥𝘦𝘭 𝘨𝘳𝘶𝘱𝘰.*'
        }, { quoted: m })
    }

    const limpiar = jid =>
        String(jid || '').replace(/:\d+@/, '@').trim()

    const senderIds = [
        m.key.participant,
        m.key.participantAlt,
        m.participant,
        m.sender,
        m.senderLid
    ]
        .filter(Boolean)
        .map(limpiar)

    const usuario = (metadata.participants || []).find(p => {
        const ids = [
            p.id,
            p.jid,
            p.lid,
            p.phoneNumber
        ]
            .filter(Boolean)
            .map(limpiar)

        return ids.some(id => senderIds.includes(id))
    })

    const esAdmin =
        usuario?.admin === 'admin' ||
        usuario?.admin === 'superadmin'

    if (!esAdmin) {
        return sock.sendMessage(chat, {
            text: '*𝘚𝘰𝘭𝘰 𝘭𝘰𝘴 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳𝘦𝘴 𝘱𝘶𝘦𝘥𝘦𝘯 𝘶𝘴𝘢𝘳 𝘦𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰.*'
        }, { quoted: m })
    }

    try {
        await sock.sendMessage(chat, {
            react: {
                text: '🔗',
                key: m.key
            }
        })

        const codigo = await sock.groupInviteCode(chat)

        if (!codigo) {
            throw new Error('No se recibió el código de invitación.')
        }

        const enlace = `https://chat.whatsapp.com/${codigo}`

        await sock.sendMessage(chat, {
            text:
                `*𝘌𝘕𝘓𝘈𝘊𝘌 𝘋𝘌𝘓 𝘎𝘙𝘜𝘗𝘖*\n\n` +
                `> ${metadata.subject || 'Grupo'}\n\n` +
                `${enlace}\n\n` +
                `*𝘊𝘰𝘮𝘱𝘢𝘳𝘵𝘦 𝘦𝘴𝘵𝘦 𝘦𝘯𝘭𝘢𝘤𝘦 𝘱𝘢𝘳𝘢 𝘪𝘯𝘷𝘪𝘵𝘢𝘳 𝘯𝘶𝘦𝘷𝘰𝘴 𝘪𝘯𝘵𝘦𝘨𝘳𝘢𝘯𝘵𝘦𝘴.*`
        }, { quoted: m })

        await sock.sendMessage(chat, {
            react: {
                text: '✅',
                key: m.key
            }
        })

    } catch (error) {
        console.error('[LINK] Error obteniendo enlace:', error)

        await sock.sendMessage(chat, {
            text: '*𝘕𝘰 𝘱𝘶𝘥𝘦 𝘰𝘣𝘵𝘦𝘯𝘦𝘳 𝘦𝘭 𝘦𝘯𝘭𝘢𝘤𝘦. 𝘝𝘦𝘳𝘪𝘧𝘪𝘤𝘢 𝘲𝘶𝘦 𝘦𝘭 𝘣𝘰𝘵 𝘵𝘦𝘯𝘨𝘢 𝘱𝘦𝘳𝘮𝘪𝘴𝘰𝘴 𝘯𝘦𝘤𝘦𝘴𝘢𝘳𝘪𝘰𝘴.*'
        }, { quoted: m })
    }
}

handler.command = ['link']
handler.help = ['link']
handler.tags = ['grupo']
handler.menu = true
handler.group = true
handler.admin = true

export default handler
