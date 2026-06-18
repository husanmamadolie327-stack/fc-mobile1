// Telegram Bot for FC Mobile 3D Arcade
// Launches the game as a Telegram Web App (Mini App)

require('dotenv').config();
const TelegramBot = require('node-telegram-bot-api');

const token = process.env.TELEGRAM_BOT_TOKEN;
const webappUrl = process.env.WEBAPP_URL;

if (!token || token === 'YOUR_BOT_TOKEN_HERE') {
    console.warn("DIQQAT: .env fayliga TELEGRAM_BOT_TOKEN ni yozing!");
}

if (!webappUrl || webappUrl.includes('your-ngrok')) {
    console.warn("DIQQAT: .env faylidagi WEBAPP_URL ni o'zgartiring!");
}

// Create a bot that uses 'polling' to fetch new updates
const bot = new TelegramBot(token, { polling: true });

console.log("Telegram Bot muvaffaqiyatli ishga tushdi...");

// Handle all incoming messages to ensure /start is bulletproof and works on all devices
bot.on('message', (msg) => {
    const chatId = msg.chat.id;
    const text = msg.text ? msg.text.trim() : '';

    if (text.startsWith('/start')) {
        const parts = text.split(' ');
        const invitePayload = parts.length > 1 ? parts[1] : null;

        let welcomeText = `⚽ *FC MOBILE 3D ARCADE* o'yiniga xush kelibsiz!\n\nPastdagi tugmani bosib o'yinni boshlang va 2 vs 2 futbol jangi boshlang!`;
        let btnText = "🎮 O'yinga kirish";
        let targetUrl = webappUrl;

        // If invited by a friend
        if (invitePayload && invitePayload.trim() !== '') {
            const lobbyId = invitePayload.trim();
            welcomeText = `⚔️ *Siz do'stingiz tomonidan futbol o'yiniga taklif qilindingiz!*\n\nLobbining ID raqami: *${lobbyId}*\n\nPastdagi tugmani bosing va o'yinga ulaning!`;
            btnText = "⚽ O'yinga qo'shilish";
            targetUrl = `${webappUrl}?lobby=${lobbyId}`;
        }

        const opts = {
            parse_mode: 'Markdown',
            reply_markup: {
                inline_keyboard: [
                    [
                        {
                            text: btnText,
                            web_app: { url: targetUrl }
                        }
                    ]
                ]
            }
        };

        bot.sendMessage(chatId, welcomeText, opts)
            .then(() => console.log(`Start xabari yuborildi chatId: ${chatId}`))
            .catch((err) => console.error("Xabar yuborishda xatolik:", err.message));
    } else if (text === '/help') {
        const helpText = `*Boshqarish qo'llanmasi:*\n\n/start - O'yinga kirish tugmasini olish\n/help - Yordam xabarini ko'rish`;
        bot.sendMessage(chatId, helpText, { parse_mode: 'Markdown' });
    }
});
