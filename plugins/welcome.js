import fs from 'fs'
import path from 'path'

const DB_DIR = './database'
const DB_FILE = path.join(DB_DIR, 'welcome.json')
const MEDIA_DIR = path.join(DB_DIR, 'welcome-media')

const DEFAULT_WELCOME = `┏━━━━━━━━━━━━━━━━━━┓
       𝑾𝑬𝑳𝑪𝑶𝑴𝑬
┗━━━━━━━━━━━━━━━━━━┛

୨୧ ¡Hola, @user!

Te damos la bienvenida a:
「 @group 」

✦ Esperamos que disfrutes tu estancia.
✦ Respeta a los integrantes.
✦ Diviértete y participa.

♡ ¡Que tengas una bonita experiencia! ♡`

const DEFAULT_BYE = `┏━━━━━━━━━━━━━━━━━━┓
       𝑮𝑶𝑶𝑫𝑩𝒀𝑬
┗━━━━━━━━━━━━━━━━━━┛

୨୧ ¡Hasta pronto, @user!

Has salido de:
「 @group 」

✦ Gracias por formar parte del grupo.
✦ Esperamos verte de nuevo.

♡ ¡Cuídate mucho! ♡`

function ensureDB() {
    fs.mkdirSync(DB_DIR, { recursive: true })
    fs.mkdirSync(MEDIA_DIR, { recursive: true })

    if (!fs.existsSync(DB_FILE)) {
        fs.writeFileSync(DB_FILE, '{}')
    }
}

function readDB() {
    ensureDB()

    try {
        return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))
    } catch {
        return {}
    }
}

function writeDB(db) {
    ensureDB()
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2))
}

function getConfig(jid) {
    const db = readDB()

    if (!db[jid]) {
        db[jid] = {
            enabled: true,
            welcome: DEFAULT_WELCOME,
            bye: DEFAULT_BYE,
            welcomeMedia: null,
            byeMedia: null
        }

        writeDB(db)
    }

    const config = db[jid]

    config.enabled ??= true
    config.welcome ??= DEFAULT_WELCOME
    config.bye ??= DEFAULT_BYE

    return config
}

function cleanJid(jid = '') {
    return jid.split(':')[0]
}

async function getPhoto(sock, jid) {
    if (!jid) return null

    try {
        return await sock.profilePictureUrl(jid, 'image')
    } catch {
        return null
    }
}

function replaceText(text, user, group, desc) {
    return String(text || '')
        .replace(/@user/g, `@${user.split('@')[0]}`)
        .replace(/@group/g, group || 'Grupo')
        .replace(/@desc/g, desc || 'Sin descripción')
}

async function sendEvent(sock, jid, user, config, type) {
    const media = type === 'welcome'
        ? config.welcomeMedia
        : config.byeMedia

    const template = type === 'welcome'
        ? config.welcome
        : config.bye

    let metadata

    try {
        metadata = await sock.groupMetadata(jid)
    } catch {
        metadata = null
    }

    const groupName = metadata?.subject || 'Grupo'
    const description = metadata?.desc || 'Sin descripción'

    const text = replaceText(template, user, groupName, description)
    const mentions = [user]

    // MULTIMEDIA PERSONALIZADA
    if (media?.path && fs.existsSync(media.path)) {
        const buffer = fs.readFileSync(media.path)

        if (media.type === 'image') {
            return sock.sendMessage(jid, {
                image: buffer,
                caption: text,
                mentions
            })
        }

        if (media.type === 'gif') {
            return sock.sendMessage(jid, {
                video: buffer,
                gifPlayback: true,
                caption: text,
                mentions
            })
        }

        if (media.type === 'video') {
            return sock.sendMessage(jid, {
                video: buffer,
                caption: text,
                mentions
            })
        }
    }

    // FOTO AUTOMÁTICA SI NO HAY MULTIMEDIA PERSONALIZADA
    const photo =
        await getPhoto(sock, user) ||
        await getPhoto(sock, jid) ||
        await getPhoto(sock, sock.user?.id)

    if (photo) {
        return sock.sendMessage(jid, {
            image: { url: photo },
            caption: text,
            mentions
        })
    }

    return sock.sendMessage(jid, {
        text,
        mentions
    })
}

// EVENTO DE BIENVENIDA Y DESPEDIDA
globalThis.processWelcome = async (sock, update) => {
    try {
        const jid = update.id

        if (!jid || !jid.endsWith('@g.us')) return

        const config = getConfig(jid)

        if (!config.enabled) return

        let type

        if (update.action === 'add') {
            type = 'welcome'
        } else if (update.action === 'remove') {
            type = 'bye'
        } else {
            return
        }

        for (const participant of update.participants || []) {
            await sendEvent(
                sock,
                jid,
                cleanJid(participant),
                config,
                type
            )
        }
    } catch (error) {
        console.error('Error en welcome/bye:', error)
    }
}

async function isAdmin(sock, jid, sender) {
    try {
        const metadata = await sock.groupMetadata(jid)

        const participant = metadata.participants.find(
            p => cleanJid(p.id) === cleanJid(sender)
        )

        return !!participant?.admin
    } catch {
        return false
    }
}

const handler = async (sock, msg, {
    args,
    chat,
    sender,
    isGroup
}) => {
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

    const option = String(args?.[0] || '').toLowerCase()
    const config = getConfig(chat)

    if (option !== 'on' && option !== 'off') {
        return sock.sendMessage(chat, {
            text: 'Usa:\n.welcome on\n.welcome off'
        }, { quoted: msg })
    }

    config.enabled = option === 'on'

    const db = readDB()
    db[chat] = config
    writeDB(db)

    return sock.sendMessage(chat, {
        text: config.enabled
            ? '✓ Bienvenidas y despedidas activadas.'
            : '✗ Bienvenidas y despedidas desactivadas.'
    }, { quoted: msg })
}

handler.command = ['welcome']
handler.help = ['welcome on/off']
handler.tags = ['grupo']
handler.group = true
handler.menu = true

export default handler