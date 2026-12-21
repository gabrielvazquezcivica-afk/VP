
const API_URL = 'https://api.evogb.org/sfw/gays'
const API_KEY = 'evogb-R1Mofv5G'

const handler = async (sock, m, { chat } = {}) => {
    chat = chat || m.key.remoteJid

    const enviar = (contenido) =>
        sock.sendMessage(chat, contenido, { quoted: m })

    try {
        await sock.sendMessage(chat, {
            react: {
                text: '🏳️‍🌈',
                key: m.key
            }
        })

        const response = await fetch(
            `${API_URL}?type=random`,
            {
                method: 'GET',
                headers: {
                    'x-api-key': API_KEY,
                    'Accept': 'application/json'
                }
            }
        )

        const data = await response.json()

        if (!response.ok || data.status !== true || !data.result) {
            return enviar({
                text: '*𝘕𝘰 𝘴𝘦 𝘱𝘶𝘥𝘰 𝘰𝘣𝘵𝘦𝘯𝘦𝘳 𝘭𝘢 𝘪𝘮𝘢𝘨𝘦𝘯.*'
            })
        }

        return enviar({
            image: { url: data.result },
            caption: '*🏳️‍🌈 LOVE IS LOVE*'
        })

    } catch (error) {
        console.error('[GAYS]', error)

        return enviar({
            text: '*𝘖𝘤𝘶𝘳𝘳𝘪𝘰́ 𝘶𝘯 𝘦𝘳𝘳𝘰𝘳 𝘢𝘭 𝘤𝘰𝘯𝘦𝘤𝘵𝘢𝘳 𝘤𝘰𝘯 𝘭𝘢 𝘈𝘗𝘐.*'
        })
    }
}

handler.command = ['gays']
handler.help = ['gays']
handler.tags = ['anime']
handler.menu = true

export default handler
