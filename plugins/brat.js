
import axios from 'axios'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import webpmux from 'node-webpmux'

const { Image } = webpmux

const ejecutar = promisify(execFile)

const API_URL = 'https://api.evogb.org/tools/brat'
const API_KEY = 'evogb-R1Mofv5G'

// ─── EXIF DEL STICKER ───

function crearExif(autor) {
    const json = Buffer.from(JSON.stringify({
        'sticker-pack-id': `vip-${crypto.randomUUID()}`,
        'sticker-pack-name': '',
        'sticker-pack-publisher': autor,
        emojis: []
    }), 'utf8')

    const exifHeader = Buffer.from([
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

    return Buffer.concat([exifHeader, json])
}

// ─── OBTENER TEXTO ───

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

    if (!context?.quotedMessage) return ''

    return obtenerTexto(context.quotedMessage)
}

// ─── CONVERTIR A WEBP ───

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

        const filtros = animado
            ? 'fps=15,scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000'
            : 'scale=512:512:force_original_aspect_ratio=decrease,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=0x00000000'

        const argumentos = [
            '-y',
            '-i', entrada,
            '-vf', filtros,
            '-vcodec', 'libwebp',
            '-lossless', '0',
            '-q:v', '70',
            '-preset', 'default',
            '-loop', '0',
            '-an',
            '-vsync', '0',
            '-f', 'webp',
            salida
        ]

        await ejecutar('ffmpeg', argumentos, {
            timeout: 60000,
            maxBuffer: 10 * 1024 * 1024
        })

        return await fs.readFile(salida)

    } finally {
        await fs.rm(carpeta, {
            recursive: true,
            force: true
        })
    }
}

// ─── AGREGAR AUTOR EXIF ───

async function agregarExif(archivo, autor) {
    const imagen = new Image()

    await imagen.load(archivo)

    imagen.exif = crearExif(autor)

    const carpeta = await fs.mkdtemp(
        path.join(os.tmpdir(), 'brat-exif-')
    )

    try {
        const salida = path.join(carpeta, 'sticker.webp')

        await imagen.save(salida)

        return await fs.readFile(salida)

    } finally {
        await fs.rm(carpeta, {
            recursive: true,
            force: true
        })
    }
}

// ─── COMANDO BRAT ───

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
        const textoArgumentos = args.join(' ').trim()
        const textoCitado = obtenerTextoCitado(msg)

        const texto = textoArgumentos || textoCitado

        if (!texto) {
            return sock.sendMessage(chat, {
                text: `🟢 *𝘉𝘙𝘈𝘛 𝘚𝘛𝘐𝘊𝘒𝘌𝘙𝘚*

> Escribe un texto o responde a un mensaje de texto.

*Ejemplos:*
> .brat Hola mundo
> .bratv Hola mundo

> También puedes responder a un mensaje con .brat o .bratv.`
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
            throw new Error('La API no devolvió contenido.')
        }

        // Convertir a sticker WebP
        const stickerBase = await convertirSticker(
            archivo,
            animado
        )

        // Nombre del creador
        const autor =
            userName ||
            msg.pushName ||
            sender?.split('@')[0] ||
            'Usuario'

        // Agregar metadatos EXIF
        const sticker = await agregarExif(
            stickerBase,
            autor
        )

        // Enviar sticker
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
        console.error(
            '[BRAT]',
            error.response?.data || error.message
        )

        await sock.sendMessage(chat, {
            text: `❌ *𝘌𝘙𝘙𝘖𝘙 𝘉𝘙𝘈𝘛*

> No se pudo crear el sticker.
> Comprueba que FFmpeg esté disponible e inténtalo nuevamente.`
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
