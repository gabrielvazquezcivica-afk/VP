import fs from 'node:fs'
import path from 'node:path'

const DB_DIR = './database'
const DB_FILE = path.join(DB_DIR, 'welcome.json')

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
        welcomeMedia: null,
        byeMedia: null,
        ...(db[groupId] || {})
    }
}

function actualizarConfig(groupId, cambios) {
    const db = cargarDB()

    db[groupId] = {
        ...obtenerConfig(groupId),
        ...cambios
    }

    guardarDB(db)
    return db[groupId]
}

const handler = async (sock, msg, { chat, command, args = [] } = {}) => {
    chat = chat || msg.key.remoteJid

    if (!chat?.endsWith('@g.us')) {
        return sock.sendMessage(chat, {
            text: '*𝘌𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰 𝘴𝘰𝘭𝘰 𝘧𝘶𝘯𝘤𝘪𝘰𝘯𝘢 𝘦𝘯 𝘨𝘳𝘶𝘱𝘰𝘴.*'
        }, { quoted: msg })
    }

    const argumento = String(args[0] || '').toLowerCase()

    if (!['on', 'off'].includes(argumento)) {
        const config = obtenerConfig(chat)

        return sock.sendMessage(chat, {
            text: `┏━━━━━━━━━━━━━━━━━━┓
       𝑾𝑬𝑳𝑪𝑶𝑴𝑬
┗━━━━━━━━━━━━━━━━━━┛

Estado: ${config.enabled ? '🟢 Activado' : '🔴 Desactivado'}

> .welcome on
> .welcome off`
        }, { quoted: msg })
    }

    let metadata

    try {
        metadata = await sock.groupMetadata(chat)
    } catch {
        return sock.sendMessage(chat, {
            text: '*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘰𝘣𝘵𝘦𝘯𝘦𝘳 𝘭𝘢 𝘪𝘯𝘧𝘰𝘳𝘮𝘢𝘤𝘪𝘰́𝘯 𝘥𝘦𝘭 𝘨𝘳𝘶𝘱𝘰.*'
        }, { quoted: msg })
    }

    const sender = msg.key.participant || msg.key.remoteJid

    const limpiar = jid => String(jid || '').replace(/:\d+@/, '@')

    const participante = metadata.participants?.find(p =>
        [p.id, p.jid, p.lid, p.phoneNumber]
            .filter(Boolean)
            .map(limpiar)
            .includes(limpiar(sender))
    )

    if (!['admin', 'superadmin'].includes(participante?.admin)) {
        return sock.sendMessage(chat, {
            text: '*𝘚𝘰𝘭𝘰 𝘭𝘰𝘴 𝘢𝘥𝘮𝘪𝘯𝘪𝘴𝘵𝘳𝘢𝘥𝘰𝘳𝘦𝘴 𝘱𝘶𝘦𝘥𝘦𝘯 𝘶𝘴𝘢𝘳 𝘦𝘴𝘵𝘦 𝘤𝘰𝘮𝘢𝘯𝘥𝘰.*'
        }, { quoted: msg })
    }

    actualizarConfig(chat, {
        enabled: argumento === 'on'
    })

    return sock.sendMessage(chat, {
        text: argumento === 'on'
            ? '*𝘓𝘢𝘴 𝘣𝘪𝘦𝘯𝘷𝘦𝘯𝘪𝘥𝘢𝘴 𝘺 𝘥𝘦𝘴𝘱𝘦𝘥𝘪𝘥𝘢𝘴 𝘩𝘢𝘯 𝘴𝘪𝘥𝘰 𝘢𝘤𝘵𝘪𝘷𝘢𝘥𝘢𝘴.*'
            : '*𝘓𝘢𝘴 𝘣𝘪𝘦𝘯𝘷𝘦𝘯𝘪𝘥𝘢𝘴 𝘺 𝘥𝘦𝘴𝘱𝘦𝘥𝘪𝘥𝘢𝘴 𝘩𝘢𝘯 𝘴𝘪𝘥𝘰 𝘥𝘦𝘴𝘢𝘤𝘵𝘪𝘷𝘢𝘥𝘢𝘴.*'
    }, { quoted: msg })
}

handler.command = ['welcome']
handler.help = ['welcome on', 'welcome off']
handler.tags = ['grupo']
handler.group = true
handler.menu = true

export default handler

// Evento automático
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

        const tipo = update.action === 'add' ? 'welcome' : 'bye'
        const template = config[tipo]
        const media = config[`${tipo}Media`]

        for (const user of users) {
            const mensaje = String(template || '')
                .replace(/@user/g, `@${user.split('@')[0]}`)
                .replace(/@group/g, metadata.subject || 'Grupo')
                .replace(/@desc/g, metadata.desc || 'Sin descripción')

            if (media?.path && fs.existsSync(media.path)) {
                const buffer = fs.readFileSync(media.path)

                if (media.type === 'image') {
                    await sock.sendMessage(groupId, {
                        image: buffer,
                        caption: mensaje,
                        mentions: [user]
                    })
                    continue
                }

                if (media.type === 'video') {
                    await sock.sendMessage(groupId, {
                        video: buffer,
                        caption: mensaje,
                        gifPlayback: Boolean(media.gif),
                        mentions: [user]
                    })
                    continue
                }

                if (media.type === 'audio') {
                    await sock.sendMessage(groupId, {
                        audio: buffer,
                        mimetype: media.mimetype,
                        ptt: false
                    })

                    await sock.sendMessage(groupId, {
                        text: mensaje,
                        mentions: [user]
                    })
                    continue
                }
            }

            let foto = null

            try {
                foto = await sock.profilePictureUrl(user, 'image')
            } catch {}

            if (!foto) {
                try {
                    foto = await sock.profilePictureUrl(groupId, 'image')
                } catch {}
            }

            if (!foto) {
                try {
                    if (sock.user?.id) {
                        foto = await sock.profilePictureUrl(sock.user.id, 'image')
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