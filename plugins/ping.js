
import os from 'node:os'

const handler = async (sock, msg, { botInfo }) => {
    const start = Date.now()

    const uptime = process.uptime()

    const formatTime = seconds => {
        const h = Math.floor(seconds / 3600)
        const m = Math.floor((seconds % 3600) / 60)
        const s = Math.floor(seconds % 60)

        return `${h}h ${m}m ${s}s`
    }

    const ping = Date.now() - start

    const text = `
╭━━〔 🏓 VIP BOT 〕━━╮

 ✦ Velocidad: ${ping} ms
 ✦ Uptime: ${formatTime(uptime)}
 ✦ Plataforma: ${os.platform()}
 ✦ Node.js: ${process.version}
 ✦ Bot: ${botInfo?.isPrincipal ? 'Principal' : 'Sub Bot'}

╰━━━━━━━━━━━━━━━━━━╯
`.trim()

    await sock.sendMessage(
        msg.key.remoteJid,
        { text },
        { quoted: msg }
    )
}

handler.command = ['p', 'ping']
handler.help = ['p']
handler.tags = ['informacion']

export default handler
