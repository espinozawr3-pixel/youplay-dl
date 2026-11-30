const express = require("express");
const os = require("os"), path = require("path"), fs = require("fs"), https = require("https");
const { execFile } = require("child_process");
const app = express();
app.use(express.json());

const YTDL = "yt-dlp";

function run(args) {
  return new Promise((res, rej) =>
    execFile(YTDL, args, { maxBuffer: 1024 * 1024 * 64 }, (e, o, err) => e ? rej(new Error(err || e.message)) : res(o)));
}

app.post("/dl", async (req, res) => {
  const url = req.body.url;
  if (!url || !/(youtube\.com\/|youtu\.be\/)/.test(url))
    return res.status(400).json({ error: "URL de YouTube invalida" });

  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "yp-"));
  const audioPath = path.join(tmp, "audio.m4a");
  try {
    const infoJson = await run(["-J", "--no-playlist", url]);
    const info = JSON.parse(infoJson);
    const title = info.title || "YouPlay";
    const artist = info.uploader || info.channel || "YouPlay";

    await run(["-f", "bestaudio[ext=m4a]", "-o", audioPath, "--no-playlist", "--no-check-certificates", url]);
    if (!fs.existsSync(audioPath)) throw new Error("sin audio m4a");

    let coverB64 = null;
    const thumb = info.thumbnail;
    if (thumb) {
      const coverPath = path.join(tmp, "cover.jpg");
      await new Promise((r2, rej) => https.get(thumb, r => {
        const ws = fs.createWriteStream(coverPath); r.pipe(ws);
        ws.on("finish", r2); ws.on("error", rej);
      }).on("error", rej));
      coverB64 = fs.readFileSync(coverPath).toString("base64");
    }

    res.setHeader("Content-Type", "audio/mp4");
    res.setHeader("Content-Disposition", `attachment; filename="${encodeURIComponent(title)}.m4a"`);
    res.setHeader("X-Title", encodeURIComponent(title));
    res.setHeader("X-Artist", encodeURIComponent(artist));
    res.setHeader("X-Cover", coverB64 || "");
    const buf = fs.readFileSync(audioPath);
    fs.rmSync(tmp, { recursive: true, force: true });
    res.send(buf);
  } catch (e) {
    try { fs.rmSync(tmp, { recursive: true, force: true }); } catch (_) {}
    return res.status(500).json({ error: "Fallo: " + (e.message || String(e)) });
  }
});

const PORT = process.env.PORT || 10000;
app.listen(PORT, () => console.log("YouPlay DL en puerto " + PORT));
