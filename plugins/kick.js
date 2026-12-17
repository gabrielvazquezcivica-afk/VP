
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

const handler = async (sock, m, { chat, args = [] }) => {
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
        console.error('[KICK] Error obteniendo grupo:', error)

        return sock.sendMessage(chat, {
            text: '*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘰𝘣𝘵𝘦𝘯𝘦𝘳 𝘭𝘢 𝘪𝘯𝘧𝘰𝘳𝘮𝘢𝘤𝘪𝘰́𝘯 𝘥𝘦𝘭 𝘨𝘳𝘶𝘱𝘰.*'
        }, { quoted: m })
    }

    const participantes = metadata.participants || []

    // Identificar al administrador que ejecutó el comando.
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
            p.lid
        )

        return ids.some(id => botIds.includes(id))
    })

    const botAdmin =
        botInfo?.admin === 'admin' ||
        botInfo?.admin === 'superadmin'

    if (!botAdmin) {
        return sock.sendMessage(chat, {
            text: '*𝘕𝘦𝘤𝘦𝘴𝘪𝘵𝘰 𝘴𝘦𝘳 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳 𝘱𝘢𝘳𝘢 𝘦𝘹𝘱𝘶𝘭𝘴𝘢𝘳 𝘶𝘴𝘶𝘢𝘳𝘪𝘰𝘴.*'
        }, { quoted: m })
    }

    // Obtener menciones y mensaje citado.
    const message = obtenerMensaje(m)

    const contextInfo =
        message.extendedTextMessage?.contextInfo ||
        message.imageMessage?.contextInfo ||
        message.videoMessage?.contextInfo ||
        message.documentMessage?.contextInfo ||
        {}

    const mencionados = contextInfo.mentionedJid || []

    const citado = contextInfo.participant || null

    // Combinar objetivos.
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

    // Comprobar que estén en el grupo.
    const expulsar = unicos.filter(jid =>
        participantes.some(p =>
            obtenerIds(p.id, p.jid, p.lid, p.phoneNumber)
                .includes(jid)
        )
    )

    if (!expulsar.length) {
        return sock.sendMessage(chat, {
            text:
                '*𝘜𝘴𝘢: .𝘬𝘪𝘤𝘬 @𝘶𝘴𝘶𝘢𝘳𝘪𝘰*\n\n' +
                '*𝘛𝘢𝘮𝘣𝘪𝘦́𝘯 𝘱𝘶𝘦𝘥𝘦𝘴 𝘮𝘦𝘯𝘤𝘪𝘰𝘯𝘢𝘳 𝘢 𝘷𝘢𝘳𝘪𝘰𝘴 𝘶𝘴𝘶𝘢𝘳𝘪𝘰𝘴 𝘰 𝘳𝘦𝘴𝘱𝘰𝘯𝘥𝘦𝘳 𝘢 𝘶𝘯 𝘮𝘦𝘯𝘴𝘢𝘫𝘦.*'
        }, { quoted: m })
    }

    // Evitar que el comando se use para expulsar al propio bot.
    const objetivosValidos = expulsar.filter(jid =>
        !botIds.includes(jid)
    )

    if (!objetivosValidos.length) {
        return sock.sendMessage(chat, {
            text: '*𝘕𝘰 𝘱𝘶𝘦𝘥𝘦𝘴 𝘦𝘹𝘱𝘶𝘭𝘴𝘢𝘳 𝘢𝘭 𝘱𝘳𝘰𝘱𝘪𝘰 𝘣𝘰𝘵.*'
        }, { quoted: m })
    }

    await sock.sendMessage(chat, {
        react: {
            text: '🗑️',
            key: m.key
        }
    })

    const resultados = []

    for (const jid of objetivosValidos) {
        try {
            await sock.groupParticipantsUpdate(
                chat,
                [jid],
                'remove'
            )

            resultados.push({
                jid,
                exito: true
            })
        } catch (error) {
            console.error(`[KICK] Error expulsando ${jid}:`, error)

            resultados.push({
                jid,
                exito: false
            })
        }
    }

    const exitosos = resultados.filter(r => r.exito)
    const fallidos = resultados.filter(r => !r.exito)

    // Identificar a quien ejecutó el comando.
    const actor = m.key.fromMe
        ? sock.user?.id
        : m.key.participant || m.participant || m.sender

    const actorLimpio = limpiarJid(actor)

    let texto = ''
    let mentions = []

    // Una sola expulsión.
    if (exitosos.length === 1) {
        const objetivo = exitosos[0].jid

        texto =
            `@${actorLimpio.split('@')[0]} ` +
            `𝘦𝘹𝘱𝘶𝘭𝘴𝘰́ 𝘤𝘰𝘳𝘳𝘦𝘤𝘵𝘢𝘮𝘦𝘯𝘵𝘦 𝘢 ` +
            `@${objetivo.split('@')[0]}.`

        mentions = [actor, objetivo]

    // Varias expulsiones.
    } else if (exitosos.length > 1) {
        const lista = exitosos.map((r, i) =>
            `${i + 1}. @${r.jid.split('@')[0]}`
        )

        texto =
            `@${actorLimpio.split('@')[0]} ` +
            `𝘦𝘹𝘱𝘶𝘭𝘴𝘰́ 𝘤𝘰𝘳𝘳𝘦𝘤𝘵𝘢𝘮𝘦𝘯𝘵𝘦 𝘢 𝘭𝘰𝘴 𝘴𝘪𝘨𝘶𝘪𝘦𝘯𝘵𝘦𝘴 𝘶𝘴𝘶𝘢𝘳𝘪𝘰𝘴:\n\n` +
            lista.join('\n')

        mentions = [
            actor,
            ...exitosos.map(r => r.jid)
        ]
    }

    // Mostrar expulsiones fallidas.
    if (fallidos.length) {
        texto +=
            '\n\n*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘦𝘹𝘱𝘶𝘭𝘴𝘢𝘳 𝘢:*\n' +
            fallidos
                .map(r => `• @${r.jid.split('@')[0]}`)
                .join('\n')

        mentions.push(...fallidos.map(r => r.jid))
    }

    if (texto) {
        await sock.sendMessage(chat, {
            text: texto,
            mentions: [...new Set(mentions)]
        }, { quoted: m })
    }

    await sock.sendMessage(chat, {
        react: {
            text: '✅',
            key: m.key
        }
    })
}

handler.command = ['kick']
handler.help = ['kick']
handler.tags = ['grupo']
handler.menu = true
handler.group = true
handler.admin = true

export default handler
