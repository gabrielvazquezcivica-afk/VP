
import fs from 'node:fs'
import path from 'node:path'

const DB_DIR = './database'
const DB_FILE = path.join(DB_DIR, 'privateModes.json')

function guardarEstado(botId, estado) {
    if (!fs.existsSync(DB_DIR)) {
        fs.mkdirSync(DB_DIR, { recursive: true })
    }

    let data = {}

    if (fs.existsSync(DB_FILE)) {
        try {
            data = JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))
        } catch {}
    }

    if (estado) {
        data[botId] = true
    } else {
        delete data[botId]
    }

    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2))
}

const handler = async (sock, msg, { chat, isOwner, privateMode, setPrivateMode, botInfo }) => {
    if (!isOwner) return

    const nuevoEstado = !privateMode
    const botId = botInfo?.id || 'principal'

    setPrivateMode(nuevoEstado)
    guardarEstado(botId, nuevoEstado)

    await sock.sendMessage(chat, {
        text: nuevoEstado
            ? '*𝘔𝘖𝘋𝘖 𝘗𝘙𝘐𝘝𝘈𝘋𝘖 𝘈𝘊𝘛𝘐𝘝𝘈𝘋𝘖*\n\n> 𝘚𝘰𝘭𝘰 𝘦𝘴𝘵𝘢 𝘴𝘦𝘴𝘪𝘰́𝘯 𝘱𝘰𝘥𝘳𝘢́ 𝘶𝘴𝘢𝘳 𝘭𝘰𝘴 𝘤𝘰𝘮𝘢𝘯𝘥𝘰𝘴.'
            : '*𝘔𝘖𝘋𝘖 𝘗𝘙𝘐𝘝𝘈𝘋𝘖 𝘋𝘌𝘚𝘈𝘊𝘛𝘐𝘝𝘈𝘋𝘖*\n\n> 𝘓𝘰𝘴 𝘶𝘴𝘶𝘢𝘳𝘪𝘰𝘴 𝘺𝘢 𝘱𝘶𝘦𝘥𝘦𝘯 𝘶𝘴𝘢𝘳 𝘭𝘰𝘴 𝘤𝘰𝘮𝘢𝘯𝘥𝘰𝘴.'
    }, { quoted: msg })
}

handler.command = ['modopv']
handler.help = ['modopv']
handler.tags = ['owner']

export default handler
