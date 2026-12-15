const handler = async (sock, msg, { chat, args }) => {
    console.log('[PLAY] Comando recibido:', args)

    await sock.sendMessage(chat, {
        text: 'VIP PLAY está funcionando correctamente.'
    }, { quoted: msg })
}

handler.command = ['play']
handler.help = ['play']
handler.tags = ['descargas']

export default handler