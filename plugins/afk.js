import fs from 'node:fs'
import path from 'node:path'

const DB_DIR = './database'
const DB_FILE = path.join(DB_DIR, 'afk.json')

if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true })
}

function cargarAFK() {
    try {
        if (!fs.existsSync(DB_FILE)) {
            fs.writeFileSync(DB_FILE, '{}')
        }

        return new Map(
            Object.entries(
                JSON.parse(fs.readFileSync(DB_FILE, 'utf8'))
            )
        )
    } catch (error) {
        console.error('[AFK LOAD]', error)
        return new Map()
    }
}

const afkUsers = globalThis.afkUsers ||= cargarAFK()

function guardarAFK() {
    try {
        fs.writeFileSync(
            DB_FILE,
            JSON.stringify(Object.fromEntries(afkUsers), null, 2)
        )
    } catch (error) {
        console.error('[AFK SAVE]', error)
    }
}

function normalizarJid(jid = '') {
    return String(jid).replace(/:\d+@/, '@').trim()
}

function crearClave(botId, jid) {
    return `${botId}:${normalizarJid(jid)}`
}

function tiempoAFK(inicio) {
    let segundos = Math.floor((Date.now() - inicio) / 1000)

    const dias = Math.floor(segundos / 86400)
    segundos %= 86400

    const horas = Math.floor(segundos / 3600)
    segundos %= 3600

    const minutos = Math.floor(segundos / 60)
    segundos %= 60

    const partes = []

    if (dias) partes.push(`${dias} día(s)`)
    if (horas) partes.push(`${horas} hora(s)`)
    if (minutos) partes.push(`${minutos} minuto(s)`)
    if (segundos || !partes.length) {
        partes.push(`${segundos} segundo(s)`)
    }

    return partes.join(', ')
}

function obtenerContextos(message) {
    const contextos = []
    const visitados = new Set()

    function recorrer(obj) {
        if (!obj || typeof obj !== 'object') return
        if (visitados.has(obj)) return

        visitados.add(obj)

        if (obj.contextInfo) {
            contextos.push(obj.contextInfo)
        }

        for (const valor of Object.values(obj)) {
            if (valor && typeof valor === 'object') {
                recorrer(valor)
            }
        }
    }

    recorrer(message)

    return contextos
}

// ─── PROCESAR MENSAJES AFK ───
globalThis.processAfkMessage = async (
    sock,
    msg,
    {
        chat,
        sender,
        userName,
        botId,
        isAfkCommand = false
    } = {}
) => {
    try {
        if (!msg?.message || !chat || !sender) return

        const claveUsuario = crearClave(botId, sender)
        const usuarioAFK = afkUsers.get(claveUsuario)

        // ─── DETECTAR REGRESO ───
        if (usuarioAFK && !isAfkCommand) {
            afkUsers.delete(claveUsuario)
            guardarAFK()

            const duracion = tiempoAFK(usuarioAFK.time)

            await sock.sendMessage(chat, {
                text:
                    `╭━━〔 🟢 REGRESÓ 〕━━⬣\n` +
                    `┃ 👤 @${sender.split('@')[0]}\n` +
                    `┃ ⏱️ Estuvo AFK: ${duracion}\n` +
                    `╰━━━━━━━━━━━━⬣`,
                mentions: [sender]
            })
        }

        // ─── DETECTAR MENCIONES Y RESPUESTAS ───
        const contextos = obtenerContextos(msg.message)

        const mencionados = new Set()

        for (const contexto of contextos) {
            for (const jid of contexto.mentionedJid || []) {
                mencionados.add(normalizarJid(jid))
            }

            if (contexto.participant) {
                mencionados.add(
                    normalizarJid(contexto.participant)
                )
            }
        }

        const avisados = new Set()

        for (const [clave, datos] of afkUsers) {
            if (!clave.startsWith(`${botId}:`)) continue

            const jidAFK = normalizarJid(datos.jid)

            if (!jidAFK || jidAFK === normalizarJid(sender)) {
                continue
            }

            let fueMencionado = mencionados.has(jidAFK)

            // En chats privados, detectar al usuario AFK
            // mediante el chat donde activó su estado.
            if (
                !chat.endsWith('@g.us') &&
                normalizarJid(datos.chat) === normalizarJid(chat)
            ) {
                fueMencionado = true
            }

            if (!fueMencionado || avisados.has(jidAFK)) {
                continue
            }

            avisados.add(jidAFK)

            await sock.sendMessage(chat, {
                text:
                    `╭━━〔 🌙 USUARIO AFK 〕━━⬣\n` +
                    `┃ 👤 @${jidAFK.split('@')[0]}\n` +
                    `┃ 💬 Motivo: ${datos.reason}\n` +
                    `┃ ⏱️ Lleva AFK: ${tiempoAFK(datos.time)}\n` +
                    `╰━━━━━━━━━━━━⬣`,
                mentions: [datos.jid]
            }, {
                quoted: msg
            })
        }

    } catch (error) {
        console.error('[AFK PROCESS]', error)
    }
}

// ─── COMANDO AFK ───
const handler = async (sock, msg, {
    chat,
    sender,
    userName,
    args,
    botInfo
}) => {
    const botId = botInfo?.id || 'principal'
    const clave = crearClave(botId, sender)

    const motivo = args.join(' ').trim() || 'No especificó un motivo'

    afkUsers.set(clave, {
        jid: sender,
        chat,
        name: userName || sender.split('@')[0],
        reason: motivo,
        time: Date.now()
    })

    guardarAFK()

    await sock.sendMessage(chat, {
        text:
            `╭━━〔 🌙 MODO AFK 〕━━⬣\n` +
            `┃ 👤 @${sender.split('@')[0]}\n` +
            `┃ 💬 Motivo: ${motivo}\n` +
            `┃ 🔕 Se notificará cuando te mencionen.\n` +
            `╰━━━━━━━━━━━━⬣`,
        mentions: [sender]
    }, {
        quoted: msg
    })
}

handler.command = ['afk']
handler.help = ['afk']
handler.tags = ['informacion']
handler.menu = true

export default handler