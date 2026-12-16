
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import crypto from 'node:crypto'
import webp from 'node-webpmux'

import {
    downloadContentFromMessage,
    prepareWAMessageMedia
} from '@whiskeysockets/baileys'

const handler = {}

function unwrapMessage(message) {
    let msg = message

    while (msg) {
        if (msg.ephemeralMessage) {
            msg = msg.ephemeralMessage.message
        } else if (msg.viewOnceMessage) {
            msg = msg.viewOnceMessage.message
        } else if (msg.viewOnceMessageV2) {
            msg = msg.viewOnceMessageV2.message
        } else if (msg.viewOnceMessageV2Extension) {
            msg = msg.viewOnceMessageV2Extension.message
        } else if (msg.documentWithCaptionMessage) {
            msg = msg.documentWithCaptionMessage.message
        } else {
            break
        }
    }

    return msg || {}
}

function buscarSticker(objeto, profundidad = 0, visitados = new Set()) {
    if (!objeto || typeof objeto !== 'object') return null
    if (profundidad > 20 || visitados.has(objeto)) return null

    visitados.add(objeto)

    if (objeto.audioStickerMessage?.message) {
        const resultado = buscarSticker(
            objeto.audioStickerMessage.message,
            profundidad + 1,
            visitados
        )

        if (resultado) {
            resultado.esStickerSonido = true
            return resultado
        }
    }

    if (objeto.stickerMessage) {
        return {
            sticker: objeto.stickerMessage,
            audio: objeto.stickerMessage.audioMessage || null,
            esStickerSonido: Boolean(objeto.stickerMessage.audioMessage)
        }
    }

    for (const [clave, valor] of Object.entries(objeto)) {
        if (
            clave === 'contextInfo' ||
            clave === 'messageContextInfo' ||
            clave === 'quotedMessage'
        ) continue

        const resultado = buscarSticker(
            valor,
            profundidad + 1,
            visitados
        )

        if (resultado) return resultado
    }

    return null
}

function obtenerContexto(m) {
    return (
        m.message?.extendedTextMessage?.contextInfo ||
        m.message?.imageMessage?.contextInfo ||
        m.message?.videoMessage?.contextInfo ||
        m.message?.stickerMessage?.contextInfo ||
        {}
    )
}

function obtenerStickerCitado(m) {
    const context = obtenerContexto(m)
    const quotedMessage = context.quotedMessage

    if (!quotedMessage) return null

    const quoted = unwrapMessage(quotedMessage)
    const encontrado = buscarSticker(quoted)

    if (!encontrado?.sticker) return null

    return encontrado
}

function crearExif(autor, id) {
    const exifData = {
        'sticker-pack-id': `vip-${id}`,
        'sticker-pack-name': 'VIP BOT',
        'sticker-pack-publisher': autor,
        emojis: ['⭐']
    }

    const json = Buffer.from(
        JSON.stringify(exifData),
        'utf-8'
    )

    return Buffer.concat([
        Buffer.from([
            0x49, 0x49, 0x2A, 0x00,
            0x08, 0x00, 0x00, 0x00
        ]),
        Buffer.from([0x01, 0x00]),
        Buffer.from([0x41, 0x57, 0x07, 0x00]),
        Buffer.from([
            json.length & 0xff,
            (json.length >> 8) & 0xff,
            (json.length >> 16) & 0xff,
            (json.length >> 24) & 0xff
        ]),
        Buffer.from([0x16, 0x00, 0x00, 0x00]),
        json
    ])
}

async function descargarSticker(sticker) {
    const stream = await downloadContentFromMessage(
        sticker,
        'sticker'
    )

    const chunks = []

    for await (const chunk of stream) {
        chunks.push(chunk)
    }

    return Buffer.concat(chunks)
}

async function enviarStickerNormal(sock, chat, buffer, quoted) {
    await sock.sendMessage(
        chat,
        { sticker: buffer },
        { quoted }
    )
}

async function enviarStickerSonido(sock, chat, buffer, audio) {
    const prepared = await prepareWAMessageMedia(
        {
            sticker: buffer,
            isAnimated: true
        },
        {
            upload: sock.waUploadToServer
        }
    )

    const sticker = prepared.stickerMessage

    if (!sticker?.url || !sticker?.fileSha256) {
        throw new Error('No se pudo preparar el sticker.')
    }

    sticker.isAnimated = true
    sticker.mimetype = 'image/webp'
    sticker.audioMessage = audio

    const message = {
        __proto__: prepared,
        audioStickerMessage: {
            message: prepared
        },
        messageContextInfo: {
            messageSecret: crypto.randomBytes(32)
        }
    }

    await sock.relayMessage(
        chat,
        message,
        {
            messageId: crypto.randomBytes(10).toString('hex')
        }
    )
}

const handlerFunction = async (sock, msg, { chat, userName }) => {
    let input
    let output

    try {
        const citado = obtenerStickerCitado(msg)

        if (!citado) {
            return sock.sendMessage(chat, {
                text: '*𝘙𝘦𝘴𝘱𝘰𝘯𝘥𝘦 𝘢 𝘶𝘯 𝘴𝘵𝘪𝘤𝘬𝘦𝘳 𝘤𝘰𝘯 .𝘸𝘮 𝘱𝘢𝘳𝘢 𝘢𝘨𝘳𝘦𝘨𝘢𝘳 𝘵𝘶 𝘯𝘰𝘮𝘣𝘳𝘦.*'
            }, { quoted: msg })
        }

        const autor = userName || msg.pushName || 'Usuario'

        await sock.sendMessage(chat, {
            react: {
                text: '🔥',
                key: msg.key
            }
        })

        const buffer = await descargarSticker(citado.sticker)

        if (!buffer.length) {
            throw new Error('No se pudo descargar el sticker.')
        }

        const id = `${Date.now()}-${crypto.randomBytes(5).toString('hex')}`
        const tmp = os.tmpdir()

        input = path.join(tmp, `vip_wm_in_${id}.webp`)
        output = path.join(tmp, `vip_wm_out_${id}.webp`)

        fs.writeFileSync(input, buffer)

        const img = new webp.Image()
        await img.load(input)

        img.exif = crearExif(autor, id)

        await img.save(output)

        const resultado = fs.readFileSync(output)

        if (citado.audio) {
            await enviarStickerSonido(
                sock,
                chat,
                resultado,
                citado.audio
            )
        } else {
            await enviarStickerNormal(
                sock,
                chat,
                resultado,
                msg
            )
        }

        await sock.sendMessage(chat, {
            react: {
                text: '✅',
                key: msg.key
            }
        })

    } catch (error) {
        console.error('Error en .wm:', error)

        await sock.sendMessage(chat, {
            text: '*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘤𝘢𝘮𝘣𝘪𝘢𝘳 𝘭𝘢 𝘥𝘦𝘴𝘤𝘳𝘪𝘱𝘤𝘪𝘰́𝘯 𝘥𝘦𝘭 𝘴𝘵𝘪𝘤𝘬𝘦𝘳.*'
        }, { quoted: msg })

    } finally {
        for (const file of [input, output]) {
            if (file && fs.existsSync(file)) {
                try {
                    fs.unlinkSync(file)
                } catch {}
            }
        }
    }
}

Object.assign(handler, handlerFunction)

handler.command = ['wm']
handler.help = ['wm']
handler.tags = ['stickers']
handler.menu = true

export default handler
