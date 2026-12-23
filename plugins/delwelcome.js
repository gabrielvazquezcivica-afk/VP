import fs from 'fs'
import path from 'path'

const DB_FILE = './database/welcome.json'
const MEDIA_DIR = './database/welcome-media'

function readDB() {
    fs.mkdirSync(MEDIA_DIR, { recursive: true })

    try {
        return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))
    } catch {
        return {}
    }
}

function writeDB(db) {
    fs.mkdirSync(path.dirname(DB_FILE), { recursive: true })
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2))
}

function cleanJid(jid = '') {
    if (typeof jid === 'object' && jid !== null) {
        jid = jid.id || jid.jid || jid.phoneNumber || ''
    }

    return typeof jid === 'string' ? jid.split(':')[0] : ''
}

async function isAdmin(sock, jid, sender) {
    try {
        const metadata = await sock.groupMetadata(jid)

        const participant = metadata.participants.find(p =>
            [p.id, p.jid, p.lid].filter(Boolean).some(
                id => cleanJid(id) === cleanJid(sender)
            )
        )

        return !!participant?.admin
    } catch {
        return false
    }
}

const handler = async (sock, msg, { chat, sender, isGroup }) => {
    if (!isGroup) {
        return sock.sendMessage(chat, {
            text: 'Este comando solamente funciona en grupos.'
        }, { quoted: msg })
    }

    if (!await isAdmin(sock, chat, sender)) {
        return sock.sendMessage(chat, {
            text: '*𝘚𝘰𝘭𝘰 𝘭𝘰𝘴 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳𝘦𝘴 𝘱𝘶𝘦𝘥𝘦𝘯 𝘶𝘴𝘢𝘳 𝘦𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰.*'
        }, { quoted: msg })
    }

    const db = readDB()
    const config = db[chat]

    if (!config) {
        return sock.sendMessage(chat, {
            text: 'La bienvenida ya está en su configuración predeterminada.'
        }, { quoted: msg })
    }

    // Eliminar multimedia personalizada
    const mediaPath = config.welcomeMedia?.path

    if (mediaPath && fs.existsSync(mediaPath)) {
        try {
            fs.unlinkSync(mediaPath)
        } catch (error) {
            console.error('Error eliminando multimedia welcome:', error)
        }
    }

    // Eliminar personalización
    delete config.welcome
    delete config.welcomeMedia

    writeDB(db)

    return sock.sendMessage(chat, {
        text: '✓ Bienvenida personalizada eliminada.\n\nSe restauró el mensaje y la configuración predeterminada.'
    }, { quoted: msg })
}

handler.command = ['delwelcome']
handler.help = ['delwelcome']
handler.tags = ['grupo']
handler.group = true
handler.menu = true

export default handler