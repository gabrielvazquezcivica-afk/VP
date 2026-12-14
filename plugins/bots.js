
import { getSubBots, getPendingBots } from '../lib/subbots.js'

const handler = async (sock, msg, { botInfo, chat }) => {
    if (!botInfo?.isPrincipal) return

    const connected = getSubBots()
    const pending = getPendingBots()

    let text = `╭━━〔 *VIP BOT - SUBBOTS* 〕━━╮\n\n`

    text += `🟢 Conectados: ${connected.length}\n`
    text += `🟡 Pendientes: ${pending.length}\n\n`

    if (connected.length) {
        text += `╭─〔 *CONECTADOS* 〕\n`

        for (const bot of connected) {
            text += `│ 📱 ${bot.id}\n`
            text += `│ Estado: ${bot.status}\n`
        }

        text += `╰━━━━━━━━━━━━━━\n\n`
    }

    if (pending.length) {
        text += `╭─〔 *PENDIENTES* 〕\n`

        for (const bot of pending) {
            text += `│ 📱 ${bot.id}\n`
            text += `│ Estado: ${bot.status}\n`
        }

        text += `╰━━━━━━━━━━━━━━\n`
    }

    if (!connected.length && !pending.length) {
        text += 'No hay subbots registrados.'
    }

    await sock.sendMessage(chat, { text }, { quoted: msg })
}

handler.command = ['bots', 'subbots']
handler.help = ['bots']
handler.tags = ['subbots']

export default handler
