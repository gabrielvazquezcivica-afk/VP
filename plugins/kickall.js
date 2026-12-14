
const handler = async (sock, msg, { chat, sender, isGroup }) => {
    if (!isGroup) return

    const react = async (emoji) => {
        await sock.sendMessage(chat, {
            react: {
                text: emoji,
                key: msg.key
            }
        })
    }

    const normalize = (jid = '') => {
        return jid.split(':')[0]
    }

    try {
        const metadata = await sock.groupMetadata(chat)
        const participants = metadata.participants || []

        const senderJid = normalize(sender)
        const botJid = normalize(sock.user?.id || '')
        const groupOwner = normalize(metadata.owner || '')

        // Comprobar si quien ejecuta es administrador
        const senderParticipant = participants.find(
            p => normalize(p.id) === senderJid
        )

        const isAdmin = ['admin', 'superadmin'].includes(
            senderParticipant?.admin
        )

        // Si no es administrador, solamente reacciona
        if (!isAdmin) {
            await react('🎅🏻')
            return
        }

        // Comprobar que el bot sea administrador
        const botParticipant = participants.find(
            p => normalize(p.id) === botJid
        )

        const botIsAdmin = ['admin', 'superadmin'].includes(
            botParticipant?.admin
        )

        if (!botIsAdmin) {
            await react('❌')
            return
        }

        // Todos son expulsables excepto el creador y el bot
        const toKick = participants
            .filter(p => {
                const jid = normalize(p.id)

                return jid !== groupOwner && jid !== botJid
            })
            .map(p => p.id)

        if (!toKick.length) {
            await react('🎅🏻')
            return
        }

        await sock.groupParticipantsUpdate(
            chat,
            toKick,
            'remove'
        )

        await react('✅')

    } catch (error) {
        console.error('[KICKALL]', error)
        await react('❌')
    }
}

handler.command = [
    'kickall',
    'eliminaratodos',
    'sacaratodos'
]

handler.help = ['kickall']
handler.tags = ['grupo']
handler.group = true

export default handler
