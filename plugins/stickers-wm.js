
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'
import webp from 'node-webpmux'

import { downloadContentFromMessage } from '@whiskeysockets/baileys'

function unwrapMessage(message) {
    let msg = message

    while (msg) {
        const next =
            msg.ephemeralMessage?.message ||
            msg.viewOnceMessage?.message ||
            msg.viewOnceMessageV2?.message ||
            msg.viewOnceMessageV2Extension?.message ||
            msg.documentWithCaptionMessage?.message

        if (!next) break
        msg = next
    }

    return msg || {}
}

function obtenerContenido(msg) {
    const message = unwrapMessage(msg.message)

    const context =
        message.extendedTextMessage?.contextInfo ||
        message.imageMessage?.contextInfo ||
        message.videoMessage?.contextInfo

    if (!context?.quotedMessage) return null

    const quoted = unwrapMessage(context.quotedMessage)

    if (quoted.stickerMessage) {
        return {
            media: quoted.stickerMessage,
            tipo: 'sticker',
            reaccion: '🔥'
        }
    }

    if (quoted.imageMessage) {
        return {
            media: quoted.imageMessage,
            tipo: 'imagen',
            reaccion: '🖼️'
        }
    }

    if (quoted.videoMessage) {
        return {
            media: quoted.videoMessage,
            tipo: 'video',
            reaccion: '🎬'
        }
    }

    return null
}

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

async function descargar(media, tipo) {
    const stream = await downloadContentFromMessage(media, tipo)
    const chunks = []

    for await (const chunk of stream) {
        chunks.push(chunk)
    }

    return Buffer.concat(chunks)
}

const handler = async (sock, msg, {
    chat,
    userName,
    args
}) => {
    let input
    let output

    try {
        chat = chat || msg.key.remoteJid

        const contenido = obtenerContenido(msg)

        if (!contenido) {
            return await sock.sendMessage(chat, {
                text: '*𝘙𝘦𝘴𝘱𝘰𝘯𝘥𝘦 𝘢 𝘶𝘯 𝘴𝘵𝘪𝘤𝘬𝘦𝘳, 𝘪𝘮𝘢𝘨𝘦𝘯 𝘰 𝘷𝘪́𝘥𝘦𝘰 𝘤𝘰𝘯 .𝘸𝘮.*'
            }, { quoted: msg })
        }

        const autor = args?.length
            ? args.join(' ').trim()
            : userName || msg.pushName || 'Usuario'

        await sock.sendMessage(chat, {
            react: {
                text: contenido.reaccion,
                key: msg.key
            }
        })

        if (contenido.tipo !== 'sticker') {
            const tipo = contenido.tipo === 'video' ? 'video' : 'image'
            const buffer = await descargar(contenido.media, tipo)

            await sock.sendMessage(chat, {
                sticker: buffer
            }, { quoted: msg })

            return
        }

        const id = crypto.randomUUID()

        const buffer = await descargar(contenido.media, 'sticker')

        input = path.join(os.tmpdir(), `vip-in-${id}.webp`)
        output = path.join(os.tmpdir(), `vip-out-${id}.webp`)

        await fs.promises.writeFile(input, buffer)

        const img = new webp.Image()
        await img.load(input)

        img.exif = crearExif(autor)

        await img.save(output)

        const resultado = await fs.promises.readFile(output)

        await sock.sendMessage(chat, {
            sticker: resultado
        }, { quoted: msg })

    } catch (error) {
        console.error('[WM ERROR]', error)

        await sock.sendMessage(chat, {
            text: '*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘱𝘳𝘰𝘤𝘦𝘴𝘢𝘳 𝘦𝘭 𝘤𝘰𝘯𝘵𝘦𝘯𝘪𝘥𝘰.*'
        }, { quoted: msg })

    } finally {
        for (const file of [input, output]) {
            if (file) {
                try {
                    await fs.promises.unlink(file)
                } catch {}
            }
        }
    }
}

handler.command = ['wm']
handler.help = ['wm']
handler.tags = ['stickers']
handler.menu = true

export default handler
