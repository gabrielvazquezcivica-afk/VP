const normalizarJid = jid => {
    if (!jid) return ''
    return String(jid).replace(/:\d+@/, '@').toLowerCase()
}

const handler = async (sock, msg, {
    chat,
    isGroup,
    isAdmin
}) => {
    const aviso = texto => sock.sendMessage(chat, {
        text: texto
    }, { quoted: msg })

    if (!isGroup) {
        return aviso('𝘌𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰 𝘴𝘰𝘭𝘰 𝘧𝘶𝘯𝘤𝘪𝘰𝘯𝘢 𝘦𝘯 𝘨𝘳𝘶𝘱𝘰𝘴.')
    }

    if (!isAdmin) {
        return aviso('𝘚𝘰𝘭𝘰 𝘭𝘰𝘴 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳𝘦𝘴 𝘱𝘶𝘦𝘥𝘦𝘯 𝘶𝘴𝘢𝘳 𝘦𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰.')
    }

    const quoted = msg.message?.extendedTextMessage?.contextInfo

    if (!quoted?.stanzaId || !quoted?.participant) {
        return aviso('𝘙𝘦𝘴𝘱𝘰𝘯𝘥𝘦 𝘢𝘭 𝘮𝘦𝘯𝘴𝘢𝘫𝘦 𝘲𝘶𝘦 𝘥𝘦𝘴𝘦𝘢𝘴 𝘦𝘭𝘪𝘮𝘪𝘯𝘢𝘳 𝘺 𝘦𝘴𝘤𝘳𝘪𝘣𝘦 .𝘥𝘦𝘭.')
    }

    try {
        const metadata = await sock.groupMetadata(chat)

        const botIds = [
            sock.user?.id,
            sock.user?.lid
        ].filter(Boolean).map(normalizarJid)

        const botParticipant = metadata.participants.find(p => {
            const ids = [
                p.id,
                p.jid,
                p.lid,
                p.phoneNumber
            ].filter(Boolean).map(normalizarJid)

            return ids.some(id => botIds.includes(id))
        })

        const botAdmin = ['admin', 'superadmin'].includes(botParticipant?.admin)

        if (!botAdmin) {
            return aviso('𝘕𝘦𝘤𝘦𝘴𝘪𝘵𝘰 𝘴𝘦𝘳 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳 𝘱𝘢𝘳𝘢 𝘱𝘰𝘥𝘦𝘳 𝘦𝘭𝘪𝘮𝘪𝘯𝘢𝘳 𝘮𝘦𝘯𝘴𝘢𝘫𝘦𝘴.')
        }

        const participante = normalizarJid(quoted.participant)

        const quotedKey = {
            remoteJid: chat,
            fromMe: botIds.includes(participante),
            id: quoted.stanzaId,
            participant: quoted.participant
        }

        await sock.sendMessage(chat, {
            delete: quotedKey
        })

        await sock.sendMessage(chat, {
            delete: msg.key
        })

    } catch (error) {
        console.error('Error en comando del:', error)

        await aviso('𝘕𝘰 𝘱𝘶𝘥𝘦 𝘦𝘭𝘪𝘮𝘪𝘯𝘢𝘳 𝘦𝘴𝘦 𝘮𝘦𝘯𝘴𝘢𝘫𝘦. 𝘝𝘦𝘳𝘪𝘧𝘪𝘤𝘢 𝘲𝘶𝘦 𝘴𝘦𝘢 𝘱𝘰𝘴𝘪𝘣𝘭𝘦 𝘦𝘭𝘪𝘮𝘪𝘯𝘢𝘳𝘭𝘰.')
    }
}

handler.command = ['del']
handler.help = ['del']
handler.tags = ['grupo']
handler.group = true
handler.admin = true
handler.menu = true

export default handler