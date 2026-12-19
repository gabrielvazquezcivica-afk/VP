
import fs from 'node:fs'
import path from 'node:path'

const DB_DIR = './database'
const DB_FILE = path.join(DB_DIR, 'afk.json')

if (!fs.existsSync(DB_DIR)) {
    fs.mkdirSync(DB_DIR, { recursive: true })
}

function normalizarJid(jid = '') {
    return String(jid).replace(/:\d+@/, '@').trim()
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

function crearClave(botId, jid) {
    return `${botId}:${normalizarJid(jid)}`
}

function tiempoAFK(inicio) {
    let segundos = Math.max(
        0,
        Math.floor((Date.now() - inicio) / 1000)
    )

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

// ─── OBTENER CONTEXTOS ───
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

// ─── IDENTIFICACIONES DE USUARIOS ───
function obtenerIdsParticipante(participante) {
    if (!participante) return []

    return [
        participante.id,
        participante.jid,
        participante.lid,
        participante.phoneNumber
    ]
        .filter(Boolean)
        .map(normalizarJid)
}

function obtenerIdsRelacionados(metadata, jid) {
    const ids = new Set([normalizarJid(jid)])

    if (!metadata?.participants) return ids

    for (const participante of metadata.participants) {
        const identificaciones =
            obtenerIdsParticipante(participante)

        if (identificaciones.some(id => ids.has(id))) {
            for (const id of identificaciones) {
                ids.add(id)
            }
        }
    }

    return ids
}

// ─── SISTEMA AFK ───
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

            await sock.sendMessage(chat, {
                text:
                    `╭━━〔 🟢 REGRESÓ 〕━━⬣\n` +
                    `┃ 👤 @${sender.split('@')[0]}\n` +
                    `┃ ⏱️ Estuvo AFK: ${tiempoAFK(usuarioAFK.time)}\n` +
                    `╰━━━━━━━━━━━━⬣`,
                mentions: [sender]
    }, {
        quoted: msg
    })
}

        // ─── OBTENER CONTEXTOS ───
        const contextos = obtenerContextos(msg.message)

        const idsDetectados = new Set()

        for (const contexto of contextos) {
            // Menciones
            for (const jid of contexto.mentionedJid || []) {
                if (jid) {
                    idsDetectados.add(normalizarJid(jid))
                }
            }

            // Respuestas a mensajes
            if (contexto.participant) {
                idsDetectados.add(
                    normalizarJid(contexto.participant)
                )
            }
        }

        if (!idsDetectados.size) return

        // ─── METADATA DEL GRUPO ───
        let metadata = null

        if (chat.endsWith('@g.us')) {
            try {
                metadata = await sock.groupMetadata(chat)
            } catch (error) {
                console.error('[AFK METADATA]', error)
            }
        }

        // ─── BUSCAR USUARIOS AFK ───
        const avisados = new Set()

        for (const [clave, datos] of afkUsers) {
            if (!clave.startsWith(`${botId}:`)) continue

            const jidAFK = normalizarJid(datos.jid)

            if (!jidAFK) continue

            if (jidAFK === normalizarJid(sender)) {
                continue
            }

            const idsAFK = obtenerIdsRelacionados(
                metadata,
                jidAFK
            )

            const idsObjetivo = obtenerIdsRelacionados(
                metadata,
                [...idsDetectados][0]
            )

            // Comparar todas las identificaciones conocidas
            let coincide = false

            for (const id of idsAFK) {
                if (idsDetectados.has(id) || idsObjetivo.has(id)) {
                    coincide = true
                    break
                }
            }

            // Comparar también las menciones restantes
            if (!coincide) {
                for (const idDetectado of idsDetectados) {
                    const relacionados = obtenerIdsRelacionados(
                        metadata,
                        idDetectado
                    )

                    if ([...idsAFK].some(id =>
                        relacionados.has(id)
                    )) {
                        coincide = true
                        break
                    }
                }
            }

            if (!coincide || avisados.has(jidAFK)) continue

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

    const motivo =
        args.join(' ').trim() || 'No especificó un motivo'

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
