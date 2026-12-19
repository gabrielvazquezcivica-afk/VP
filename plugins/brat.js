
import axios from 'axios'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import webp from 'node-webpmux'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'

const ejecutar = promisify(execFile)

const API_URL = 'https://api.evogb.org/tools/brat'
const API_KEY = 'evogb-R1Mofv5G'

// ─── EXIF ───

function crearExif(autor) {
    const json = Buffer.from(JSON.stringify({
        'sticker-pack-id': `vip-${crypto.randomUUID()}`,
        'sticker-pack-name': '',
'sticker-pack-publisher': autor,
        emojis: []
    }))

    return Buffer.concat([
        Buffer.from([
            0x49, 0x49, 0x2A, 0x00,
            0x08, 0x00, 0x00, 0x00,
            0x01, 0x00,
            0x41, 0x57, 0x07, 0x00,
            json.length & 255,
            (json.length >> 8) & 255,
            (json.length >> 16) & 255,
            (json.length >> 24) & 255,
            0x16, 0x00, 0x00, 0x00
        ]),
        json
    ])
}

// ─── TEXTO CITADO ───

function desenvolverMensaje(message = {}) {
    while (
        message.ephemeralMessage ||
        message.documentWithCaptionMessage
    ) {
        message =
            message.ephemeralMessage?.message ||
            message.documentWithCaptionMessage?.message ||
            message
    }

    return message
}

function obtenerTextoCitado(msg) {
    const contenido = desenvolverMensaje(msg.message || {})

    const contexto =
        contenido.extendedTextMessage?.contextInfo ||
        contenido.imageMessage?.contextInfo ||
        contenido.videoMessage?.contextInfo ||
        contenido.documentMessage?.contextInfo

    if (!contexto?.quotedMessage) return ''

    const citado = desenvolverMensaje(contexto.quotedMessage)

    return (
        citado.conversation ||
        citado.extendedTextMessage?.text ||
        citado.imageMessage?.caption ||
        citado.videoMessage?.caption ||
        citado.documentMessage?.caption ||
        ''
    ).trim()
}

// ─── CONVERTIR STICKER ───

async function convertirSticker(buffer, animado) {
    const id = crypto.randomUUID()

    const input = path.join(os.tmpdir(), `brat-in-${id}.${animado ? 'gif' : 'png'}`)
    const output = path.join(os.tmpdir(), `brat-out-${id}.webp`)

    try {
        fs.writeFileSync(input, buffer)

        const escala =
            'scale=512:512:force_original_aspect_ratio=decrease:flags=lanczos,' +
            'pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000'

        const argumentos = [
            '-hide_banner',
            '-loglevel', 'error',
            '-y',
            '-i', input,
            '-vf', animado ? `fps=15,${escala}` : escala
        ]

        if (animado) {
            argumentos.push(
                '-c:v', 'libwebp_anim',
                '-lossless', '0',
                '-q:v', '65',
                '-loop', '0',
                '-an',
                '-vsync', '0'
            )
        } else {
            argumentos.push(
                '-frames:v', '1',
                '-c:v', 'libwebp',
                '-lossless', '0',
                '-q:v', '75',
                '-an'
            )
        }

        argumentos.push('-f', 'webp', output)

        await ejecutar('ffmpeg', argumentos, {
            timeout: 120000,
            maxBuffer: 20 * 1024 * 1024
        })

        return fs.readFileSync(output)

    } finally {
        for (const file of [input, output]) {
            if (fs.existsSync(file)) {
                fs.unlinkSync(file)
            }
        }
    }
}

// ─── AGREGAR AUTOR ───

async function agregarExif(buffer, autor) {
    const id = crypto.randomUUID()
    const input = path.join(os.tmpdir(), `brat-exif-in-${id}.webp`)
    const output = path.join(os.tmpdir(), `brat-exif-out-${id}.webp`)

    try {
        fs.writeFileSync(input, buffer)

        const img = new webp.Image()
        await img.load(input)

        img.exif = crearExif(autor)

        await img.save(output)

        return fs.readFileSync(output)

    } finally {
        for (const file of [input, output]) {
            if (fs.existsSync(file)) {
                fs.unlinkSync(file)
            }
        }
    }
}

// ─── COMANDO ───

const handler = async (
    sock,
    msg,
    {
        chat,
        args,
        command,
        sender,
        userName
    }
) => {
    try {
        const texto =
            args.join(' ').trim() ||
            obtenerTextoCitado(msg)

        if (!texto) {
            return sock.sendMessage(chat, {
                text: `*🟢 𝘉𝘙𝘈𝘛 𝘚𝘛𝘐𝘊𝘒𝘌𝘙𝘚*

> Escribe un texto o responde a un mensaje.

*Ejemplos:*
> .brat Hola mundo
> .bratv Hola mundo`
            }, { quoted: msg })
        }

        const animado = command === 'bratv'

        await sock.sendMessage(chat, {
            react: {
                text: '⏳',
                key: msg.key
            }
        })

        // Consultar API
        const response = await axios.get(API_URL, {
            params: {
                text: texto,
                animated: animado ? 'true' : 'false'
            },
            headers: {
                'x-api-key': API_KEY,
                Accept: '*/*'
            },
            responseType: 'arraybuffer',
            timeout: 60000
        })

        const buffer = Buffer.from(response.data)

        if (!buffer.length) {
            throw new Error('La API devolvió un archivo vacío.')
        }

        // Obtener nombre de quien ejecutó el comando
        const participante =
            sender ||
            msg.key.participant ||
            msg.key.remoteJid

        let autor =
            userName ||
            msg.pushName ||
            'Usuario'

        if (sock.getName && participante) {
            const nombre = await sock.getName(participante)
            if (nombre) autor = nombre
        }

        // Convertir a WebP
        const convertido = await convertirSticker(
            buffer,
            animado
        )

        // Guardar autor en EXIF
        const sticker = await agregarExif(
            convertido,
            autor
        )

        // Enviar sticker
        await sock.sendMessage(chat, {
            sticker
        }, { quoted: msg })

        await sock.sendMessage(chat, {
            react: {
                text: '✅',
                key: msg.key
            }
        })

    } catch (error) {
        console.error('[BRAT ERROR]', error)

        await sock.sendMessage(chat, {
            text: '*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘤𝘳𝘦𝘢𝘳 𝘦𝘭 𝘴𝘵𝘪𝘤𝘬𝘦𝘳. 𝘐𝘯𝘵𝘦𝘯𝘵𝘢 𝘥𝘦 𝘯𝘶𝘦𝘷𝘰.*'
        }, { quoted: msg })

        await sock.sendMessage(chat, {
            react: {
                text: '❌',
                key: msg.key
            }
        })
    }
}

handler.command = ['brat', 'bratv']
handler.help = [
    'brat <texto>',
    'bratv <texto>'
]
handler.tags = ['stickers']
handler.menu = true

export default handler
