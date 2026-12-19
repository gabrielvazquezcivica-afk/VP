
import axios from 'axios'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import webpmux from 'node-webpmux'

const ejecutar = promisify(execFile)
const { Image } = webpmux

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

    const header = Buffer.from([
        0x49, 0x49, 0x2A, 0x00,
        0x08, 0x00, 0x00, 0x00,
        0x01, 0x00,
        0x41, 0x57,
        0x07, 0x00,
        0x00, 0x00,
        0x00, 0x00,
        0x16, 0x00,
        0x00, 0x00
    ])

    return Buffer.concat([header, json])
}

// ─── MENSAJES ───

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

function obtenerTexto(message = {}) {
    message = desenvolverMensaje(message)

    return (
        message.conversation ||
        message.extendedTextMessage?.text ||
        message.imageMessage?.caption ||
        message.videoMessage?.caption ||
        message.documentMessage?.caption ||
        ''
    ).trim()
}

function obtenerTextoCitado(msg) {
    const contenido = desenvolverMensaje(msg.message || {})

    const context =
        contenido.extendedTextMessage?.contextInfo ||
        contenido.imageMessage?.contextInfo ||
        contenido.videoMessage?.contextInfo ||
        contenido.documentMessage?.contextInfo

    return context?.quotedMessage
        ? obtenerTexto(context.quotedMessage)
        : ''
}

// ─── CONVERSIÓN ───

async function convertirSticker(archivo, animado) {
    const carpeta = await fs.mkdtemp(
        path.join(os.tmpdir(), 'brat-')
    )

    try {
        const entrada = path.join(
            carpeta,
            animado ? 'entrada.gif' : 'entrada.png'
        )

        const salida = path.join(carpeta, 'sticker.webp')

        await fs.writeFile(entrada, archivo)

        const escala =
            'scale=512:512:force_original_aspect_ratio=decrease:flags=lanczos,' +
            'pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000'

        const argumentos = [
            '-hide_banner',
            '-loglevel', 'error',
            '-y',
            '-i', entrada,
            '-vf', animado
                ? `fps=15,${escala}`
                : escala
        ]

        if (animado) {
            argumentos.push(
                '-c:v', 'libwebp_anim',
                '-lossless', '0',
                '-q:v', '65',
                '-compression_level', '4',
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
                '-compression_level', '6',
                '-an'
            )
        }

        argumentos.push(
            '-f', 'webp',
            salida
        )

        await ejecutar('ffmpeg', argumentos, {
            timeout: 120000,
            maxBuffer: 20 * 1024 * 1024
        })

        const resultado = await fs.readFile(salida)

        if (
            resultado.length < 30 ||
            resultado.toString('ascii', 0, 4) !== 'RIFF' ||
            resultado.toString('ascii', 8, 12) !== 'WEBP'
        ) {
            throw new Error('FFmpeg generó un WebP inválido.')
        }

        return resultado

    } finally {
        await fs.rm(carpeta, {
            recursive: true,
            force: true
        })
    }
}

// ─── METADATOS ───

async function agregarExif(archivo, autor) {
    const imagen = new Image()

    await imagen.load(archivo)

    imagen.exif = crearExif(autor)

    const carpeta = await fs.mkdtemp(
        path.join(os.tmpdir(), 'brat-exif-')
    )

    try {
        const salida = path.join(carpeta, 'final.webp')

        await imagen.save(salida)

        const resultado = await fs.readFile(salida)

        if (
            resultado.toString('ascii', 0, 4) !== 'RIFF' ||
            resultado.toString('ascii', 8, 12) !== 'WEBP'
        ) {
            throw new Error('El WebP con EXIF no es válido.')
        }

        return resultado

    } finally {
        await fs.rm(carpeta, {
            recursive: true,
            force: true
        })
    }
}

// ─── HANDLER ───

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
        const texto = args.join(' ').trim() ||
            obtenerTextoCitado(msg)

        if (!texto) {
            return sock.sendMessage(chat, {
                text: `🟢 *𝘉𝘙𝘈𝘛 𝘚𝘛𝘐𝘊𝘒𝘌𝘙𝘚*

> Escribe un texto o responde a un mensaje.

*Ejemplos:*
> .brat Hola mundo
> .bratv Hola mundo

> .brat o .bratv respondiendo a un texto también funciona.`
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

        const archivo = Buffer.from(response.data)

        if (!archivo.length) {
            throw new Error('La API devolvió un archivo vacío.')
        }

        // Comprobar que la respuesta sea una imagen
        const tipo = response.headers['content-type'] || ''

        if (
            tipo.includes('application/json') ||
            tipo.includes('text/html')
        ) {
            throw new Error(
                `La API devolvió una respuesta inesperada: ${tipo}`
            )
        }

        // Convertir según el tipo solicitado
        const stickerBase = await convertirSticker(
            archivo,
            animado
        )

        // Obtener nombre del creador
        const autor =
            userName ||
            msg.pushName ||
            sender?.split('@')[0] ||
            'Usuario'

        // Agregar EXIF
        const sticker = await agregarExif(
            stickerBase,
            autor
        )

        // Enviar exclusivamente como sticker
        await sock.sendMessage(chat, {
            sticker
        }, {
            quoted: msg
        })

        await sock.sendMessage(chat, {
            react: {
                text: '✅',
                key: msg.key
            }
        })

    } catch (error) {
        console.error('[BRAT ERROR]', error.message)

        await sock.sendMessage(chat, {
            text: `❌ *𝘌𝘙𝘙𝘖𝘙 𝘉𝘙𝘈𝘛*

> No se pudo crear el sticker.
> ${error.message}`
        }, {
            quoted: msg
        })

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
