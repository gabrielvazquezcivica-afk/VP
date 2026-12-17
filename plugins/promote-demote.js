
function limpiarJid(jid = '') {
    return String(jid)
        .replace(/:\d+@/, '@')
        .trim()
}

function obtenerMensaje(m) {
    let message = m?.message || {}

    while (
        message.ephemeralMessage ||
        message.viewOnceMessage ||
        message.viewOnceMessageV2 ||
        message.viewOnceMessageV2Extension ||
        message.documentWithCaptionMessage
    ) {
        message =
            message.ephemeralMessage?.message ||
            message.viewOnceMessage?.message ||
            message.viewOnceMessageV2?.message ||
            message.viewOnceMessageV2Extension?.message ||
            message.documentWithCaptionMessage?.message ||
            {}
    }

    return message
}

function obtenerIds(...valores) {
    return valores
        .flat()
        .filter(Boolean)
        .map(limpiarJid)
}

const handler = async (sock, m, { chat, args = [], command }) => {
    chat = chat || m.key.remoteJid

    const reaccion = async (emoji) => {
        await sock.sendMessage(chat, {
            react: {
                text: emoji,
                key: m.key
            }
        }).catch(() => {})
    }

    try {
        if (!chat?.endsWith('@g.us')) {
            await reaccion('❌')
            return sock.sendMessage(chat, {
                text: '*𝘌𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰 𝘴𝘰𝘭𝘰 𝘧𝘶𝘯𝘤𝘪𝘰𝘯𝘢 𝘦𝘯 𝘨𝘳𝘶𝘱𝘰𝘴.*'
            }, { quoted: m })
        }

        const metadata = await sock.groupMetadata(chat)
        const participantes = metadata.participants || []

        // Identificar al usuario que ejecutó el comando.
        const senderIds = obtenerIds(
            m.key.participant,
            m.key.participantAlt,
            m.participant,
            m.sender,
            m.senderLid
        )

        const usuario = participantes.find(p => {
            const ids = obtenerIds(
                p.id,
                p.jid,
                p.lid,
                p.phoneNumber
            )

            return ids.some(id => senderIds.includes(id))
        })

        const esAdmin =
            usuario?.admin === 'admin' ||
            usuario?.admin === 'superadmin'

        if (!esAdmin) {
            await reaccion('❌')
            return sock.sendMessage(chat, {
                text: '*𝘚𝘰𝘭𝘰 𝘭𝘰𝘴 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳𝘦𝘴 𝘱𝘶𝘦𝘥𝘦𝘯 𝘶𝘴𝘢𝘳 𝘦𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰.*'
            }, { quoted: m })
        }

        // Comprobar que el bot sea administrador.
        const botIds = obtenerIds(
            sock.user?.id,
            sock.user?.lid
        )

        const botInfo = participantes.find(p => {
            const ids = obtenerIds(
                p.id,
                p.jid,
                p.lid,
                p.phoneNumber
            )

            return ids.some(id => botIds.includes(id))
        })

        const botAdmin =
            botInfo?.admin === 'admin' ||
            botInfo?.admin === 'superadmin'

        if (!botAdmin) {
            await reaccion('❌')
            return sock.sendMessage(chat, {
                text: '*𝘕𝘦𝘤𝘦𝘴𝘪𝘵𝘰 𝘴𝘦𝘳 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳 𝘱𝘢𝘳𝘢 𝘮𝘰𝘥𝘪𝘧𝘪𝘤𝘢𝘳 𝘭𝘰𝘴 𝘱𝘦𝘳𝘮𝘪𝘴𝘰𝘴.*'
            }, { quoted: m })
        }

        // Obtener menciones y usuario citado.
        const message = obtenerMensaje(m)

        const contextInfo =
            message.extendedTextMessage?.contextInfo ||
            message.imageMessage?.contextInfo ||
            message.videoMessage?.contextInfo ||
            message.documentMessage?.contextInfo ||
            {}

        const mencionados = contextInfo.mentionedJid || []
        const citado = contextInfo.participant || null

        const objetivos = [
            ...mencionados,
            ...args.filter(arg => arg.includes('@')),
            ...(citado ? [citado] : [])
        ]

        const unicos = [
            ...new Set(
                objetivos
                    .filter(Boolean)
                    .map(limpiarJid)
            )
        ]

        // Buscar los usuarios reales dentro del grupo.
        const usuariosObjetivo = unicos
            .map(jid => participantes.find(p =>
                obtenerIds(
                    p.id,
                    p.jid,
                    p.lid,
                    p.phoneNumber
                ).includes(jid)
            ))
            .filter(Boolean)

        const usuariosUnicos = [
            ...new Map(
                usuariosObjetivo.map(p => [p.id, p])
            ).values()
        ]

        if (!usuariosUnicos.length) {
            await reaccion('❌')
            return sock.sendMessage(chat, {
                text:
                    '*𝘜𝘴𝘰:*\n' +
                    '• .promote @usuario\n' +
                    '• .demote @usuario\n\n' +
                    '*𝘛𝘢𝘮𝘣𝘪𝘦́𝘯 𝘱𝘶𝘦𝘥𝘦𝘴 𝘳𝘦𝘴𝘱𝘰𝘯𝘥𝘦𝘳 𝘢 𝘶𝘯 𝘮𝘦𝘯𝘴𝘢𝘫𝘦.*'
            }, { quoted: m })
        }

        const accion = command === 'demote' ? 'demote' : 'promote'

        await reaccion('⏳')

        const exitosos = []
        const fallidos = []

        for (const participante of usuariosUnicos) {
            const jid = participante.id

            const yaEsAdmin =
                participante.admin === 'admin' ||
                participante.admin === 'superadmin'

            if (
                (accion === 'promote' && yaEsAdmin) ||
                (accion === 'demote' && !yaEsAdmin)
            ) {
                fallidos.push(jid)
                continue
            }

            try {
                await sock.groupParticipantsUpdate(
                    chat,
                    [jid],
                    accion
                )

                exitosos.push(jid)
            } catch (error) {
                console.error(`[${accion.toUpperCase()}] Error con ${jid}:`, error)
                fallidos.push(jid)
            }
        }

        // Identificar al ejecutor.
        const actor = m.key.fromMe
            ? sock.user?.id
            : m.key.participant || m.key.participantAlt || m.participant || m.sender

        const actorLimpio = limpiarJid(actor)

        let texto = ''
        let mentions = []

        const esPromote = accion === 'promote'

        if (exitosos.length === 1) {
            const objetivo = exitosos[0]

            texto =
                `@${actorLimpio.split('@')[0]} ` +
                `${esPromote
                    ? '𝘢𝘴𝘪𝘨𝘯𝘰́ 𝘤𝘰𝘳𝘳𝘦𝘤𝘵𝘢𝘮𝘦𝘯𝘵𝘦 𝘤𝘰𝘮𝘰 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳 𝘢'
                    : '𝘳𝘦𝘵𝘪𝘳𝘰́ 𝘤𝘰𝘳𝘳𝘦𝘤𝘵𝘢𝘮𝘦𝘯𝘵𝘦 𝘭𝘰𝘴 𝘱𝘦𝘳𝘮𝘪𝘴𝘰𝘴 𝘥𝘦 𝘢𝘥𝘮𝘪𝘯 𝘢'} ` +
                `@${objetivo.split('@')[0]}.`

            mentions = [actor, objetivo]

        } else if (exitosos.length > 1) {
            texto =
                `@${actorLimpio.split('@')[0]} ` +
                `${esPromote
                    ? '𝘢𝘴𝘪𝘨𝘯𝘰́ 𝘤𝘰𝘮𝘰 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳𝘦𝘴 𝘢 𝘭𝘰𝘴 𝘴𝘪𝘨𝘶𝘪𝘦𝘯𝘵𝘦𝘴 𝘶𝘴𝘶𝘢𝘳𝘪𝘰𝘴:'
                    : '𝘳𝘦𝘵𝘪𝘳𝘰́ 𝘭𝘰𝘴 𝘱𝘦𝘳𝘮𝘪𝘴𝘰𝘴 𝘥𝘦 𝘢𝘥𝘮𝘪𝘯 𝘢 𝘭𝘰𝘴 𝘴𝘪𝘨𝘶𝘪𝘦𝘯𝘵𝘦𝘴 𝘶𝘴𝘶𝘢𝘳𝘪𝘰𝘴:'}\n\n` +
                exitosos.map((jid, i) =>
                    `${i + 1}. @${jid.split('@')[0]}`
                ).join('\n')

            mentions = [actor, ...exitosos]
        }

        if (fallidos.length) {
            texto +=
                `${texto ? '\n\n' : ''}` +
                `*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘱𝘳𝘰𝘤𝘦𝘴𝘢𝘳 𝘢:*\n` +
                fallidos.map((jid, i) =>
                    `${i + 1}. @${jid.split('@')[0]}`
                ).join('\n')

            mentions.push(...fallidos)
        }

        if (texto) {
            await sock.sendMessage(chat, {
                text: texto,
                mentions: [...new Set(mentions.filter(Boolean))]
            }, { quoted: m })
        }

        await reaccion(exitosos.length ? '✅' : '❌')

    } catch (error) {
        console.error('[PROMOTE/DEMOTE]', error)
        await reaccion('❌')

        await sock.sendMessage(chat, {
            text: '*𝘖𝘤𝘶𝘳𝘳𝘪𝘰́ 𝘶𝘯 𝘦𝘳𝘳𝘰𝘳 𝘢𝘭 𝘮𝘰𝘥𝘪𝘧𝘪𝘤𝘢𝘳 𝘭𝘰𝘴 𝘱𝘦𝘳𝘮𝘪𝘴𝘰𝘴.*'
        }, { quoted: m })
    }
}

handler.command = ['promote', 'demote']
handler.help = ['promote', 'demote']
handler.tags = ['grupo']
handler.menu = true
handler.group = true
handler.admin = true

export default handler
