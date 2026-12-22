import fs from 'node:fs'
import path from 'node:path'

const DB_DIR = './database'
const DB_FILE = path.join(DB_DIR, 'welcome.json')

const DEFAULT_WELCOME = `┏━━━━━━━━━━━━━━━┓
       𝑾𝑬𝑳𝑪𝑶𝑴𝑬
┗━━━━━━━━━━━━━━━┛

୨୧ 𝑯𝒆𝒚, @user !

𝑩𝒊𝒆𝒏𝒗𝒆𝒏𝒊𝒅𝒐/𝒂 𝒂𝒍 𝒈𝒓𝒖𝒑𝒐
「 @group 」

✧ Esperamos que te sientas
   cómodo/a y disfrutes tu estancia.

♡ 𝑷𝒂𝒔𝒂𝒍𝒂 𝒃𝒊𝒆𝒏 ♡`

const DEFAULT_BYE = `┏━━━━━━━━━━━━━━━┓
        𝑮𝑶𝑶𝑫𝑩𝒀𝑬
┗━━━━━━━━━━━━━━━┛

୨୧ 𝑨𝒅𝒊𝒐́𝒔, @user !

𝑯𝒂𝒔 𝒔𝒂𝒍𝒊𝒅𝒐 𝒅𝒆𝒍 𝒈𝒓𝒖𝒑𝒐
「 @group 」

✧ ¡Gracias por tu estancia!

♡ 𝑯𝒂𝒔𝒕𝒂 𝒑𝒓𝒐𝒏𝒕𝒐 ♡`

function cargarDB() {
    try {
        fs.mkdirSync(DB_DIR, { recursive: true })

        if (!fs.existsSync(DB_FILE)) {
            fs.writeFileSync(DB_FILE, '{}')
        }

        return JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))
    } catch (error) {
        console.error('[WELCOME] Error DB:', error)
        return {}
    }
}

function guardarDB(db) {
    fs.mkdirSync(DB_DIR, { recursive: true })
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2))
}

function obtenerConfig(groupId) {
    const db = cargarDB()

    return {
        enabled: false,
        welcome: DEFAULT_WELCOME,
        bye: DEFAULT_BYE,
        ...(db[groupId] || {})
    }
}

function actualizarConfig(groupId, cambios) {
    const db = cargarDB()
    const actual = obtenerConfig(groupId)

    db[groupId] = {
        ...actual,
        ...cambios
    }

    guardarDB(db)
    return db[groupId]
}

function limpiarJid(jid = '') {
    return String(jid).replace(/:\d+@/, '@').trim()
}

function esAdmin(metadata, sender) {
    const senderId = limpiarJid(sender)

    const participante = metadata.participants?.find(p => {
        const ids = [
            p.id,
            p.jid,
            p.lid,
            p.phoneNumber
        ].filter(Boolean).map(limpiarJid)

        return ids.includes(senderId)
    })

    return (
        participante?.admin === 'admin' ||
        participante?.admin === 'superadmin'
    )
}

const handler = async (sock, msg, { chat, command, rawText = '', sender } = {}) => {
    chat = chat || msg.key.remoteJid
    sender = sender || msg.key.participant || msg.key.remoteJid

    const enviar = texto =>
        sock.sendMessage(chat, { text: texto }, { quoted: msg })

    if (!chat?.endsWith('@g.us')) {
        return enviar('*𝘌𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰 𝘴𝘰𝘭𝘰 𝘧𝘶𝘯𝘤𝘪𝘰𝘯𝘢 𝘦𝘯 𝘨𝘳𝘶𝘱𝘰𝘴.*')
    }

    if (command !== 'welcome') return

    const argumento = rawText
        .replace(/^\s*\.welcome\b/i, '')
        .trim()
        .toLowerCase()

    if (!['on', 'off'].includes(argumento)) {
        const config = obtenerConfig(chat)

        return enviar(
            `┏━━━━━━━━━━━━━━━┓
       𝑾𝑬𝑳𝑪𝑶𝑴𝑬
┗━━━━━━━━━━━━━━━┛

Estado: ${config.enabled ? '🟢 Activado' : '🔴 Desactivado'}

Comandos:
> .welcome on
> .welcome off`
        )
    }

    let metadata

    try {
        metadata = await sock.groupMetadata(chat)
    } catch (error) {
        console.error('[WELCOME] Error al obtener administradores:', error)
        return enviar('*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘰𝘣𝘵𝘦𝘯𝘦𝘳 𝘭𝘢 𝘪𝘯𝘧𝘰𝘳𝘮𝘢𝘤𝘪𝘰́𝘯 𝘥𝘦𝘭 𝘨𝘳𝘶𝘱𝘰.*')
    }

    if (!esAdmin(metadata, sender)) {
        return enviar('*𝘚𝘰𝘭𝘰 𝘭𝘰𝘴 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳𝘦𝘴 𝘱𝘶𝘦𝘥𝘦𝘯 𝘶𝘴𝘢𝘳 𝘦𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰.*')
    }

    if (argumento === 'on') {
        actualizarConfig(chat, { enabled: true })
        return enviar('*𝘓𝘢𝘴 𝘣𝘪𝘦𝘯𝘷𝘦𝘯𝘪𝘥𝘢𝘴 𝘺 𝘥𝘦𝘴𝘱𝘦𝘥𝘪𝘥𝘢𝘴 𝘩𝘢𝘯 𝘴𝘪𝘥𝘰 𝘢𝘤𝘵𝘪𝘷𝘢𝘥𝘢𝘴.*')
    }

    actualizarConfig(chat, { enabled: false })
    return enviar('*𝘓𝘢𝘴 𝘣𝘪𝘦𝘯𝘷𝘦𝘯𝘪𝘥𝘢𝘴 𝘺 𝘥𝘦𝘴𝘱𝘦𝘥𝘪𝘥𝘢𝘴 𝘩𝘢𝘯 𝘴𝘪𝘥𝘰 𝘥𝘦𝘴𝘢𝘤𝘵𝘪𝘷𝘢𝘥𝘢𝘴.*')
}

handler.command = ['welcome']
handler.help = ['welcome on', 'welcome off']
handler.tags = ['grupo']
handler.group = true
handler.menu = true

export default handler

// Evento automático de bienvenida y despedida
globalThis.processWelcome = async (sock, update) => {
    try {
        const groupId = update.id

        if (!groupId?.endsWith('@g.us')) return

        const config = obtenerConfig(groupId)
        if (!config.enabled) return

        if (!['add', 'remove'].includes(update.action)) return

        const users = (update.participants || [])
            .map(p => typeof p === 'string' ? p : p.id || p.jid)
            .filter(Boolean)

        if (!users.length) return

        const metadata = await sock.groupMetadata(groupId)

        const template = update.action === 'add'
            ? config.welcome
            : config.bye

        for (const user of users) {
            const mensaje = template
                .replace(/@user/g, `@${user.split('@')[0]}`)
                .replace(/@group/g, metadata.subject || 'Grupo')
                .replace(/@desc/g, metadata.desc || 'Sin descripción')

            let foto = null

            // Foto del usuario
            try {
                foto = await sock.profilePictureUrl(user, 'image')
            } catch {}

            // Foto del grupo
            if (!foto) {
                try {
                    foto = await sock.profilePictureUrl(groupId, 'image')
                } catch {}
            }

            // Foto del bot
            if (!foto) {
                try {
                    const botId = sock.user?.id
                    if (botId) {
                        foto = await sock.profilePictureUrl(botId, 'image')
                    }
                } catch {}
            }

            if (foto) {
                await sock.sendMessage(groupId, {
                    image: { url: foto },
                    caption: mensaje,
                    mentions: [user]
                })
            } else {
                await sock.sendMessage(groupId, {
                    text: mensaje,
                    mentions: [user]
                })
            }
        }
    } catch (error) {
        console.error('[WELCOME] Error:', error)
    }
}