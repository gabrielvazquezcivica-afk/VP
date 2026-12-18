
function obtenerCitado(m) {
    const msg = m.message

    if (!msg) return null

    const tipos = [
        msg.extendedTextMessage,
        msg.imageMessage,
        msg.videoMessage,
        msg.documentMessage,
        msg.buttonsResponseMessage,
        msg.listResponseMessage
    ]

    for (const tipo of tipos) {
        if (tipo?.contextInfo?.quotedMessage) {
            return tipo.contextInfo.quotedMessage
        }
    }

    return null
}

function obtenerViewOnce(message) {
    if (!message) return null

    if (message.viewOnceMessage?.message) {
        return obtenerViewOnce(message.viewOnceMessage.message)
    }

    if (message.viewOnceMessageV2?.message) {
        return obtenerViewOnce(message.viewOnceMessageV2.message)
    }

    if (message.viewOnceMessageV2Extension?.message) {
        return obtenerViewOnce(message.viewOnceMessageV2Extension.message)
    }

    if (message.ephemeralMessage?.message) {
        return obtenerViewOnce(message.ephemeralMessage.message)
    }

    if (message.documentWithCaptionMessage?.message) {
        return obtenerViewOnce(message.documentWithCaptionMessage.message)
    }

    if (message.imageMessage?.viewOnce === true) {
        return { tipo: 'image' }
    }

    if (message.videoMessage?.viewOnce === true) {
        return { tipo: 'video' }
    }

    return null
}

let handler = {}

handler.run = async (sock, m) => {
    const from = m.key.remoteJid
    const quoted = obtenerCitado(m)

    if (!quoted) {
        return sock.sendMessage(
            from,
            {
                text:
`👁️ *𝑽𝑬𝑹 𝑼𝑵𝑨 𝑽𝑬𝒁*

𝘙𝘦𝘴𝘱𝘰𝘯𝘥𝘦 𝘥𝘪𝘳𝘦𝘤𝘵𝘢𝘮𝘦𝘯𝘵𝘦 𝘢 𝘶𝘯𝘢 𝘧𝘰𝘵𝘰 𝘰 𝘷𝘪𝘥𝘦𝘰 𝘱𝘢𝘳𝘢 𝘪𝘥𝘦𝘯𝘵𝘪𝘧𝘪𝘤𝘢𝘳 𝘴𝘪 𝘦𝘴 𝘥𝘦 𝘷𝘪𝘴𝘶𝘢𝘭𝘪𝘻𝘢𝘤𝘪𝘰́𝘯 𝘶́𝘯𝘪𝘤𝘢.

> *.ver*

🐸 *𝑽𝑰𝑷 𝑩𝑶𝑻*`
            },
            { quoted: m }
        )
    }

    const viewOnce = obtenerViewOnce(quoted)

    if (!viewOnce) {
        return sock.sendMessage(
            from,
            {
                text:
`❌ *𝑪𝑶𝑵𝑻𝑬𝑵𝑰𝑫𝑶 𝑵𝑶 𝑫𝑬𝑻𝑬𝑪𝑻𝑨𝑫𝑶*

𝘕𝘰 𝘥𝘦𝘵𝘦𝘤𝘵𝘦́ 𝘶𝘯𝘢 𝘧𝘰𝘵𝘰 𝘰 𝘷𝘪𝘥𝘦𝘰 𝘥𝘦 𝘷𝘪𝘴𝘶𝘢𝘭𝘪𝘻𝘢𝘤𝘪𝘰́𝘯 𝘶́𝘯𝘪𝘤𝘢.

𝘙𝘦𝘴𝘱𝘰𝘯𝘥𝘦 𝘥𝘪𝘳𝘦𝘤𝘵𝘢𝘮𝘦𝘯𝘵𝘦 𝘢𝘭 𝘮𝘦𝘯𝘴𝘢𝘫𝘦.

🐸 *𝑽𝑰𝑷 𝑩𝑶𝑻*`
            },
            { quoted: m }
        )
    }

    return sock.sendMessage(
        from,
        {
            text:
`🔒 *𝑽𝑬𝑹 𝑼𝑵𝑨 𝑽𝑬𝒁 𝑫𝑬𝑻𝑬𝑪𝑻𝑨𝑫𝑶*

𝘌𝘭 𝘮𝘦𝘯𝘴𝘢𝘫𝘦 𝘤𝘰𝘯𝘵𝘪𝘦𝘯𝘦 𝘮𝘶𝘭𝘵𝘪𝘮𝘦𝘥𝘪𝘢 𝘥𝘦 𝘷𝘪𝘴𝘶𝘢𝘭𝘪𝘻𝘢𝘤𝘪𝘰́𝘯 𝘶́𝘯𝘪𝘤𝘢.

𝘗𝘢𝘳𝘢 𝘤𝘰𝘮𝘱𝘢𝘳𝘵𝘪𝘳𝘭𝘰 𝘯𝘶𝘦𝘷𝘢𝘮𝘦𝘯𝘵𝘦, 𝘴𝘰𝘭𝘪𝘤𝘪𝘵𝘢 𝘢𝘭 𝘳𝘦𝘮𝘪𝘵𝘦𝘯𝘵𝘦 𝘲𝘶𝘦 𝘭𝘰 𝘦𝘯𝘷𝘪́𝘦 𝘤𝘰𝘮𝘰 𝘢𝘳𝘤𝘩𝘪𝘷𝘰 𝘯𝘰𝘳𝘮𝘢𝘭.

🐸 *𝑽𝑰𝑷 𝑩𝑶𝑻*`
        },
        { quoted: m }
    )
}

handler.command = ['ver']
handler.help = ['ver']
handler.tags = ['herramientas']
handler.menu = true

export default handler
