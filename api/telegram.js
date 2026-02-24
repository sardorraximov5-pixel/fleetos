// api/telegram.js — Vercel Serverless Function
// Telegram sendet jede Nachricht hierher (Webhook)

const axios = require("axios");
const { createClient } = require("@supabase/supabase-js");

const TELEGRAM_TOKEN = process.env.TELEGRAM_TOKEN;
const ANTHROPIC_KEY  = process.env.ANTHROPIC_API_KEY;
const SUPABASE_URL   = process.env.VITE_SUPABASE_URL;
const SUPABASE_KEY   = process.env.VITE_SUPABASE_KEY;

const supabase = createClient(SUPABASE_URL, SUPABASE_KEY);

// Temporäre Sessions (Foto warten auf Fahrzeug-Auswahl)
const sessions = {};

export default async function handler(req, res) {
  if (req.method !== "POST") return res.status(200).json({ ok: true });

  const update = req.body;

  try {
    // Callback Query (Fahrzeug ausgewählt)
    if (update.callback_query) {
      await handleCallback(update.callback_query);
      return res.status(200).json({ ok: true });
    }

    const msg = update.message;
    if (!msg) return res.status(200).json({ ok: true });

    const chatId = msg.chat.id;

    // Foto empfangen
    if (msg.photo) {
      await handlePhoto(chatId, msg.photo);
      return res.status(200).json({ ok: true });
    }

    // /start Befehl
    if (msg.text === "/start") {
      await sendMessage(chatId,
        "🚛 *FleetOS Bot — Willkommen!*\n\n" +
        "Einfach ein *Foto schicken* von:\n" +
        "⛽ Tankquittung\n" +
        "🔧 Werkstattrechnung\n" +
        "📍 Tachostand\n" +
        "🛡️ Versicherung\n\n" +
        "Der Bot erkennt alles automatisch! ✅"
      );
    }

  } catch (err) {
    console.error("Fehler:", err);
  }

  res.status(200).json({ ok: true });
}

// ── Foto empfangen ──────────────────────────────────────
async function handlePhoto(chatId, photos) {
  const photo = photos[photos.length - 1];

  // Fahrzeuge laden
  const { data: vehicles } = await supabase.from("vehicles").select("*").order("name");

  if (!vehicles || vehicles.length === 0) {
    return sendMessage(chatId, "⚠️ Keine Fahrzeuge gefunden.\nBitte zuerst in der Web App hinzufügen.");
  }

  // Foto speichern
  sessions[chatId] = { photoFileId: photo.file_id };

  // Tastatur mit Kennzeichen
  const keyboard = vehicles.map(v => ([{
    text: `🚐 ${v.plate} — ${v.name}`,
    callback_data: `v:${v.id}:${v.plate}:${v.km}`
  }]));
  keyboard.push([{ text: "❌ Abbrechen", callback_data: "cancel" }]);

  await sendMessage(chatId, "📸 Foto erhalten!\n\nWelches Fahrzeug?", keyboard);
}

// ── Fahrzeug ausgewählt → KI Analyse ───────────────────
async function handleCallback(query) {
  const chatId = query.message.chat.id;
  await answerCallback(query.id);

  if (query.data === "cancel") {
    delete sessions[chatId];
    return sendMessage(chatId, "❌ Abgebrochen.");
  }

  const session = sessions[chatId];
  if (!session) return sendMessage(chatId, "⚠️ Bitte zuerst ein Foto schicken.");

  const parts     = query.data.split(":");
  const vehicleId = parts[1];
  const plate     = parts[2];
  const currentKm = parseInt(parts[3]) || 0;

  await sendMessage(chatId, `🔍 Analysiere Foto für *${plate}*...`);

  try {
    // Foto herunterladen
    const fileInfo = await axios.get(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/getFile?file_id=${session.photoFileId}`);
    const filePath = fileInfo.data.result.file_path;
    const photoUrl = `https://api.telegram.org/file/bot${TELEGRAM_TOKEN}/${filePath}`;
    const photoRes = await axios.get(photoUrl, { responseType: "arraybuffer" });
    const base64   = Buffer.from(photoRes.data).toString("base64");

    // Claude AI analysiert
    const ai = await analyzePhoto(base64, plate, currentKm);

    if (!ai) {
      return sendMessage(chatId, "❌ Foto konnte nicht erkannt werden.\nBitte nochmal versuchen mit besserem Licht.");
    }

    // In Supabase speichern
    const { error } = await supabase.from("entries").insert({
      vehicle_id:  parseInt(vehicleId),
      category:    ai.category,
      date:        new Date().toISOString().split("T")[0],
      euros:       ai.euros || null,
      liters:      ai.liters || null,
      mileage:     ai.mileage || null,
      description: ai.description || null,
      workshop:    ai.workshop || null,
      note:        "📱 Telegram",
      source:      "telegram",
    });

    if (error) throw error;

    // Km-Stand aktualisieren
    if (ai.mileage && ai.mileage > currentKm) {
      await supabase.from("vehicles").update({ km: ai.mileage }).eq("id", vehicleId);
    }

    // Bestätigung
    const emoji = { fuel:"⛽", repair_brake:"🔧", repair_tire:"🔧", repair_oil:"🔧", repair_engine:"🔧", repair_body:"🔧", repair_other:"🔧", insurance:"🛡️", tax:"📄", mileage:"📍" };
    const lines = [`✅ *Gespeichert für ${plate}*`, `${emoji[ai.category]||"📋"} ${ai.categoryLabel}`];
    if (ai.euros)       lines.push(`💶 €${ai.euros}`);
    if (ai.liters)      lines.push(`🪣 ${ai.liters} L`);
    if (ai.mileage)     lines.push(`📍 ${ai.mileage.toLocaleString("de-DE")} km`);
    if (ai.description) lines.push(`📝 ${ai.description}`);
    if (ai.workshop)    lines.push(`🏪 ${ai.workshop}`);
    lines.push(`\n🎯 Konfidenz: ${ai.confidence}`);

    await sendMessage(chatId, lines.join("\n"));
    delete sessions[chatId];

  } catch (err) {
    console.error("Fehler:", err);
    sendMessage(chatId, "❌ Fehler beim Speichern. Bitte nochmal versuchen.");
  }
}

// ── Claude AI Foto-Analyse ──────────────────────────────
async function analyzePhoto(base64, plate, currentKm) {
  const response = await axios.post(
    "https://api.anthropic.com/v1/messages",
    {
      model: "claude-opus-4-5",
      max_tokens: 500,
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: "image/jpeg", data: base64 } },
          { type: "text", text: `Analysiere dieses Foto für Fahrzeug ${plate} (aktueller Km-Stand: ${currentKm}).
Antworte NUR mit JSON:
{
  "category": "fuel|repair_brake|repair_tire|repair_oil|repair_engine|repair_body|repair_other|insurance|tax|mileage",
  "categoryLabel": "Kraftstoff|Bremsen|Reifen|Ölwechsel|Motor|Karosserie|Reparatur|Versicherung|KFZ-Steuer|Kilometerstand",
  "euros": 92.50,
  "liters": 54.2,
  "mileage": 87420,
  "description": "kurze Beschreibung",
  "workshop": "Werkstatt Name oder null",
  "confidence": "hoch|mittel|niedrig"
}
Nicht erkennbare Felder = null.` }
        ]
      }]
    },
    { headers: { "x-api-key": ANTHROPIC_KEY, "anthropic-version": "2023-06-01", "content-type": "application/json" } }
  );

  const text = response.data.content[0].text;
  const match = text.match(/\{[\s\S]*\}/);
  return match ? JSON.parse(match[0]) : null;
}

// ── Telegram Hilfsfunktionen ────────────────────────────
async function sendMessage(chatId, text, keyboard = null) {
  const body = { chat_id: chatId, text, parse_mode: "Markdown" };
  if (keyboard) body.reply_markup = { inline_keyboard: keyboard };
  await axios.post(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage`, body);
}

async function answerCallback(queryId) {
  await axios.post(`https://api.telegram.org/bot${TELEGRAM_TOKEN}/answerCallbackQuery`, { callback_query_id: queryId });
}
