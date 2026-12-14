
const handler = async (sock, msg, { getSubBots }) => {
    try {
        const bots = getSubBots()

        if (!bots.length) {
            return sock.sendMessage(msg.key.remoteJid, {
                text: 'No hay sub bots registrados actualmente.'
            }, { quoted: msg })
        }

        let texto = `╭━━〔 🤖 VIP BOT - SUB BOTS 〕━━╮\n\n`

        bots.forEach((bot, index) => {
            texto += `✦ Bot ${index + 1}\n`
            texto += `├ Número: ${bot.id}\n`
            texto += `└ Estado: ${bot.status}\n\n`
        })

        texto += `╰━━━━━━━━━━━━━━━━━━━━╯`

        await sock.sendMessage(msg.key.remoteJid, {
            text: texto
        }, { quoted: msg })

    } catch (error) {
        console.error('Error consultando sub bots:', error)

        await sock.sendMessage(msg.key.remoteJid, {
            text: 'Ocurrió un error al consultar los sub bots.'
        }, { quoted: msg })
    }
}

handler.command = ['bots']
handler.help = ['bots']
handler.tags = ['owner']

export default handler
