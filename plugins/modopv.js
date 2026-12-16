
const handler = async (sock, msg, { chat, isOwner, privateMode, setPrivateMode }) => {
    if (!isOwner) return

    const nuevoEstado = !privateMode

    setPrivateMode(nuevoEstado)

    await sock.sendMessage(chat, {
        text: nuevoEstado
            ? '*𝘔𝘖𝘋𝘖 𝘗𝘙𝘐𝘝𝘈𝘋𝘖 𝘈𝘊𝘛𝘐𝘝𝘈𝘋𝘖*\n\n> 𝘚𝘰𝘭𝘰 𝘦𝘴𝘵𝘢 𝘴𝘦𝘴𝘪𝘰́𝘯 𝘱𝘰𝘥𝘳𝘢́ 𝘶𝘴𝘢𝘳 𝘭𝘰𝘴 𝘤𝘰𝘮𝘢𝘯𝘥𝘰𝘴.'
            : '*𝘔𝘖𝘋𝘖 𝘗𝘙𝘐𝘝𝘈𝘋𝘖 𝘋𝘌𝘚𝘈𝘊𝘛𝘐𝘝𝘈𝘋𝘖*\n\n> 𝘓𝘰𝘴 𝘶𝘴𝘶𝘢𝘳𝘪𝘰𝘴 𝘺𝘢 𝘱𝘶𝘦𝘥𝘦𝘯 𝘶𝘴𝘢𝘳 𝘭𝘰𝘴 𝘤𝘰𝘮𝘢𝘯𝘥𝘰𝘴.'
    }, { quoted: msg })
}

handler.command = ['modopv']
handler.help = ['modopv']
handler.tags = ['owner']

export default handler
