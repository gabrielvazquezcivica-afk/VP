
let handler = {}

function normalizarJid(jid = '') {
    return String(jid).replace(/:\d+@/, '@').trim()
}

function obtenerIds(p = {}) {
    return [
        p.id,
        p.jid,
        p.lid,
        p.phoneNumber
    ]
        .filter(Boolean)
        .map(normalizarJid)
}

function coinciden(idsA = [], idsB = []) {
    return idsA.some(id => idsB.includes(id))
}

handler.run = async (sock, m) => {
    const chat = m.key.remoteJid

    if (!chat?.endsWith('@g.us')) {
        return sock.sendMessage(chat, {
            text: '*𝘌𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰 𝘴𝘰𝘭𝘰 𝘧𝘶𝘯𝘤𝘪𝘰𝘯𝘢 𝘦𝘯 𝘨𝘳𝘶𝘱𝘰𝘴.*'
        }, { quoted: m })
    }

    try {
        const metadata = await sock.groupMetadata(chat)
        const participantes = metadata.participants || []

        const sender = m.key.participant || m.participant || ''

        const usuarioInfo = participantes.find(p =>
            obtenerIds(p).includes(normalizarJid(sender))
        )

        const esAdmin =
            usuarioInfo?.admin === 'admin' ||
            usuarioInfo?.admin === 'superadmin'

        if (!esAdmin) {
            return sock.sendMessage(chat, {
                text: '*𝘚𝘰𝘭𝘰 𝘭𝘰𝘴 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳𝘦𝘴 𝘱𝘶𝘦𝘥𝘦𝘯 𝘶𝘴𝘢𝘳 𝘦𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰.*'
            }, { quoted: m })
        }

        // Identificar al bot.
        const idsBot = [
            sock.user?.id,
            sock.user?.jid,
            sock.user?.lid
        ]
            .filter(Boolean)
            .map(normalizarJid)

        const botInfo = participantes.find(p =>
            coinciden(obtenerIds(p), idsBot)
        )

        if (!botInfo) {
            return sock.sendMessage(chat, {
                text: '*𝘕𝘰 𝘱𝘶𝘥𝘦 𝘪𝘥𝘦𝘯𝘵𝘪𝘧𝘪𝘤𝘢𝘳 𝘢𝘭 𝘣𝘰𝘵 𝘥𝘦𝘯𝘵𝘳𝘰 𝘥𝘦𝘭 𝘨𝘳𝘶𝘱𝘰.*'
            }, { quoted: m })
        }

        const botEsAdmin =
            botInfo.admin === 'admin' ||
            botInfo.admin === 'superadmin'

        if (!botEsAdmin) {
            return sock.sendMessage(chat, {
                text: '*𝘕𝘦𝘤𝘦𝘴𝘪𝘵𝘰 𝘴𝘦𝘳 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳 𝘱𝘢𝘳𝘢 𝘦𝘹𝘱𝘶𝘭𝘴𝘢𝘳 𝘱𝘢𝘳𝘵𝘪𝘤𝘪𝘱𝘢𝘯𝘵𝘦𝘴.*'
            }, { quoted: m })
        }

        // Identificar al creador.
        const creadorJid = metadata.owner

        const creadorInfo = participantes.find(p =>
            creadorJid &&
            obtenerIds(p).includes(normalizarJid(creadorJid))
        ) || participantes.find(p =>
            p.admin === 'superadmin'
        )

        const idsCreador = [
            ...(creadorJid ? [normalizarJid(creadorJid)] : []),
            ...obtenerIds(creadorInfo || {})
        ]

        const idsDelBot = obtenerIds(botInfo)

        // Excluir al creador y al bot.
        const objetivos = participantes
            .filter(p => {
                const ids = obtenerIds(p)

                const esCreador = coinciden(ids, idsCreador)
                const esBot = coinciden(ids, idsDelBot)

                return !esCreador && !esBot
            })
            .map(p => p.id || p.jid)
            .filter(Boolean)

        if (!objetivos.length) {
            return sock.sendMessage(chat, {
                text: '*𝘕𝘰 𝘩𝘢𝘺 𝘱𝘢𝘳𝘵𝘪𝘤𝘪𝘱𝘢𝘯𝘵𝘦𝘴 𝘥𝘪𝘴𝘱𝘰𝘯𝘪𝘣𝘭𝘦𝘴 𝘱𝘢𝘳𝘢 𝘦𝘹𝘱𝘶𝘭𝘴𝘢𝘳.*'
            }, { quoted: m })
        }

        await sock.sendMessage(chat, {
            react: {
                text: '🗑️',
                key: m.key
            }
        })

        // Aviso de inicio.
        await sock.sendMessage(chat, {
            text:
                '*⚠️ 𝙆𝙄𝘾𝙆𝘼𝙇𝙇 𝙄𝙉𝙄𝘾𝙄𝘼𝘿𝙊*\n\n' +
                `> 👥 𝘗𝘢𝘳𝘵𝘪𝘤𝘪𝘱𝘢𝘯𝘵𝘦𝘴 𝘴𝘦𝘭𝘦𝘤𝘤𝘪𝘰𝘯𝘢𝘥𝘰𝘴: ${objetivos.length}`
        }, { quoted: m })

        let aceptados = 0
        let fallidos = 0

        for (const jid of objetivos) {
            try {
                const resultado = await sock.groupParticipantsUpdate(
                    chat,
                    [jid],
                    'remove'
                )

                if (Array.isArray(resultado)) {
                    const correcto = resultado.some(r =>
                        String(r.status) === '200' ||
                        String(r.status) === '201'
                    )

                    if (correcto) aceptados++
                    else fallidos++
                } else {
                    aceptados++
                }

            } catch (error) {
                console.error(`[KICKALL] Error con ${jid}:`, error)
                fallidos++
            }
        }

        // Resultado final.
        await sock.sendMessage(chat, {
            text:
                '*✅ 𝙆𝙄𝘾𝙆𝘼𝙇𝙇 𝙁𝙄𝙉𝘼𝙇𝙄𝙕𝘼𝘿𝙊*\n\n' +
                `> 👥 𝘗𝘢𝘳𝘵𝘪𝘤𝘪𝘱𝘢𝘯𝘵𝘦𝘴 𝘴𝘦𝘭𝘦𝘤𝘤𝘪𝘰𝘯𝘢𝘥𝘰𝘴: ${objetivos.length}\n` +
                `> ✅ 𝘚𝘰𝘭𝘪𝘤𝘪𝘵𝘶𝘥𝘦𝘴 𝘢𝘤𝘦𝘱𝘵𝘢𝘥𝘢𝘴: ${aceptados}\n` +
                `> ❌ 𝘌𝘳𝘳𝘰𝘳𝘦𝘴 𝘳𝘦𝘱𝘰𝘳𝘵𝘢𝘥𝘰𝘴: ${fallidos}`
        }, { quoted: m })

        await sock.sendMessage(chat, {
            react: {
                text: aceptados > 0 ? '✅' : '❌',
                key: m.key
            }
        })

    } catch (error) {
        console.error('[KICKALL]', error)

        await sock.sendMessage(chat, {
            text: '*𝘖𝘤𝘶𝘳𝘳𝘪𝘰́ 𝘶𝘯 𝘦𝘳𝘳𝘰𝘳 𝘢𝘭 𝘦𝘫𝘦𝘤𝘶𝘵𝘢𝘳 𝘬𝘪𝘤𝘬𝘢𝘭𝘭. 𝘊𝘰𝘮𝘱𝘳𝘶𝘦𝘣𝘢 𝘭𝘰𝘴 𝘱𝘦𝘳𝘮𝘪𝘴𝘰𝘴 𝘥𝘦𝘭 𝘣𝘰𝘵.*'
        }, { quoted: m })

        await sock.sendMessage(chat, {
            react: {
                text: '❌',
                key: m.key
            }
        }).catch(() => {})
    }
}

handler.command = [
    'kickall',
    'eliminaratodos',
    'sacaratodos'
]

handler.help = ['kickall']
handler.tags = ['grupo']
handler.menu = true
handler.group = true
handler.admin = true

export default handler
