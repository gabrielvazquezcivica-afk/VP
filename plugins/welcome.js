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

if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true })
}

if (!fs.existsSync(MEDIA_DIR)) {
    fs.mkdirSync(MEDIA_DIR, { recursive: true })
}

function readDB() {
    try {
        if (!fs.existsSync(DB_FILE)) {
            fs.writeFileSync(DB_FILE, '{}')
        }

        return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))
    } catch {
        return {}
    }
}

function saveDB(db) {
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

        saveDB(db)
    }

    return db[jid]
}

function cleanJid(value = '') {
    if (typeof value === 'string') {
        return value.split(':')[0]
    }

    if (!value || typeof value !== 'object') {
        return ''
    }

    const candidate =
        value.id ||
        value.jid ||
        value.phoneNumber ||
        value.participant ||
        value.lid ||
        ''

    if (typeof candidate !== 'string') {
        return ''
    }

    return candidate.split(':')[0]
}

async function getProfilePicture(sock, jid) {
    try {
        return await sock.profilePictureUrl(jid, 'image')
    } catch {
        return null
    }
}

async function sendEvent(sock, jid, user, config, type) {
    try {
        const isWelcome = type === 'welcome'

        const media = isWelcome
            ? config.welcomeMedia
            : config.byeMedia

        let message = isWelcome
            ? config.welcome
            : config.bye

        if (!message) {
            message = isWelcome ? DEFAULT_WELCOME : DEFAULT_BYE
        }

        const metadata = await sock.groupMetadata(jid).catch(() => null)
        const groupName = metadata?.subject || 'este grupo'
        const description = metadata?.desc || ''

        message = message
            .replace(/@user/g, `@${user.split('@')[0]}`)
            .replace(/@group/g, groupName)
            .replace(/@desc/g, description)

        const mentions = [user]

        // Multimedia personalizada
        if (media?.path && fs.existsSync(media.path)) {
            const buffer = fs.readFileSync(media.path)

            if (media.type === 'image') {
                await sock.sendMessage(jid, {
                    image: buffer,
                    caption: message,
                    mentions
                })
                return
            }

            if (media.type === 'video') {
                await sock.sendMessage(jid, {
                    video: buffer,
                    caption: message,
                    gifPlayback: Boolean(media.gifPlayback),
                    mentions
                })
                return
            }
        }

        // Imagen de perfil del usuario
        let imageUrl = await getProfilePicture(sock, user)

        // Si no tiene, intentar foto del grupo
        if (!imageUrl) {
            imageUrl = await getProfilePicture(sock, jid)
        }

        // Si tampoco hay, intentar foto del bot
        if (!imageUrl) {
            const botJid = sock.user?.id?.split(':')[0]
            if (botJid) {
                imageUrl = await getProfilePicture(sock, botJid)
            }
        }

        // Enviar imagen automática
        if (imageUrl) {
            await sock.sendMessage(jid, {
                image: { url: imageUrl },
                caption: message,
                mentions
            })
            return
        }

        // Si no hay ninguna foto, enviar solo texto
        await sock.sendMessage(jid, {
            text: message,
            mentions
        })

    } catch (error) {
        console.error('Error enviando welcome/bye:', error)
    }
}

globalThis.processWelcome = async (sock, update) => {
    try {
        const jid = update?.id

        if (typeof jid !== 'string' || !jid.endsWith('@g.us')) {
            return
        }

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
            const user = cleanJid(participant)

            if (!user) continue

            await sendEvent(sock, jid, user, config, type)
        }

    } catch (error) {
        console.error('Error en welcome/bye:', error)
    }
}

const handler = async (sock, msg, {
    command,
    args,
    chat,
    isGroup,
    isAdmin,
    sender
}) => {
    if (!isGroup) {
        return sock.sendMessage(chat, {
            text: 'Este comando solo funciona en grupos.'
        }, { quoted: msg })
    }

    if (!isAdmin) {
        return sock.sendMessage(chat, {
            text: '*𝘚𝘰𝘭𝘰 𝘭𝘰𝘴 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳𝘦𝘴 𝘱𝘶𝘦𝘥𝘦𝘯 𝘶𝘴𝘢𝘳 𝘦𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰.*'
        }, { quoted: msg })
    }

    const option = args[0]?.toLowerCase()
    const db = readDB()

    if (!db[chat]) {
        db[chat] = {
            enabled: true,
            welcome: DEFAULT_WELCOME,
            bye: DEFAULT_BYE,
            welcomeMedia: null,
            byeMedia: null
        }
    }

    if (option === 'on') {
        db[chat].enabled = true
        saveDB(db)

        return sock.sendMessage(chat, {
            text: '*「✓」Bienvenidas y despedidas activadas.*'
        }, { quoted: msg })
    }

    if (option === 'off') {
        db[chat].enabled = false
        saveDB(db)

        return sock.sendMessage(chat, {
            text: '*「✓」Bienvenidas y despedidas desactivadas.*'
        }, { quoted: msg })
    }

    return sock.sendMessage(chat, {
        text: `*CONFIGURACIÓN DE WELCOME*

> .welcome on
Activa las bienvenidas y despedidas.

> .welcome off
Desactiva las bienvenidas y despedidas.`
    }, { quoted: msg })
}

handler.command = ['welcome']
handler.help = ['welcome on/off']
handler.tags = ['grupo']
handler.group = true
handler.menu = true

export default handler