const express = require("express");
const os = require("os"), path = require("path"), fs = require("fs"), https = require("https");
const { ytdl } = require("yt-dlp-wrap");
const app = express();
app.use(express.json());

const ytdlp = new ytdl({ path: os.tmpdir() });

app.post("/dl", async (req, res) => {
  const url = req.body.url;
  if (!url || !/(youtube\.com\/|youtu\.be\/)/.test(url))
    return res.status(400).json({ error: "URL de YouTube invalida" });

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "yp-"));
  try {
    const info = await ytdlp.getVideoInfo(url);
    const title = info.title || "YouPlay";
    const artist = info.uploader || info.channel || "YouPlay";
    const id = info.id || String(Date.now());

    const audioPath = path.join(tmp, "audio.m4a");
    await ytdlp.exec(url, ["-f", "bestaudio[ext=m4a]", "-o", audioPath, "--no-playlist", "--no-check-certificates"]);
    if (!fs.existsSync(audioPath)) throw new Error("sin audio m4a");

    let coverPath = null;
    const thumb = info.thumbnail || (info.thumbnails && info.thumbnails[info.thumbnails.length - 1] && info.thumbnails[info.thumbnails.length - 1].url);
    if (thumb) {
      coverPath = path.join(tmp, "cover.jpg");
      await new Promise((res2, rej) => https.get(thumb, r => {
        const ws = fs.createWriteStream(coverPath); r.pipe(ws);
        ws.on("finish", res2); ws.on("error", rej);
      }).on("error", rej));
    }

    fs.rmSync(tmp, { recursive: true, force: true });
    return res.json({ audio: audioPath, cover: coverPath, title, artist, id });
  } catch (e) {
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (_) {}
    return res.status(500).json({ error: "Fallo: " + (e.message || String(e)) });
  }
});

const PORT = process.env.PORT || 10000;
app.listen(PORT, () => console.log("YouPlay DL en puerto " + PORT));
