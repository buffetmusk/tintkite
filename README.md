# Tintkite

**[Download for Mac, Windows and Android](https://buffetmusk.github.io/tintkite/)**

A free design studio for Windows, Mac and Android. Everything runs and saves on the device. No account, watermark or paid tier.

```bash
git clone https://github.com/buffetmusk/tintkite && cd tintkite
npm install
npm run dev          # in the browser
npm run desktop      # desktop app
npm test             # unit tests
npm run build && npm run e2e && node e2e/ai.mjs   # drives the real app
node e2e/files.mjs   # opens files from Finder or File Explorer
node e2e/desktop.mjs # photo search, background removal, restart (needs internet)
npm run dist:win     # Windows installer, in release/
npm run dist:mac     # Mac installers, in release/
npm run android:sync # then npm run android:open (needs Android Studio)
```

## Design with AI
Everything happens in Tintkite's own chat. Attach pictures, files or links, and the AI can use them.
- **Claude plan (desktop):** Tintkite runs the person's own installed, unmodified Claude Code and gives it only Tintkite's design tools. Signing in happens in Anthropic's own window. Anyone who distributes Tintkite with this feature must accept [Anthropic's conditions](https://code.claude.com/docs/en/legal-and-compliance).
- **Gemini plan:** Google does not allow this inside other apps, so use an API key. Gemini CLI and Claude Code can also connect from a terminal through a local MCP server (`127.0.0.1:47615`, token protected).
- **ChatGPT plan:** Sign in with ChatGPT, which OpenAI opens to open-source and personal local apps. A paid or hosted version needs OpenAI's approval first.
- **API key:** any of the three, on every device.

Locked items cannot be changed by AI, and "Undo all" restores the design as it was before the AI started.

## Video
Add a clip to any page, trim it, cut the pauses, add captions and music, and export an MP4. Cuts never change the original. Speech is turned into words on the device. Exports use Mediabunny (MPL 2.0).

## Where things are
`src/lib/engine.ts` canvas, history, motion · `src/lib/ai.ts` AI design tools · `src/lib/templates*.ts` layouts · `src/lib/video.ts` and `cuts.ts` video · `src/lib/attach.ts` files and links for the AI · `src/lib/export.ts` exports · `electron/` desktop shell · `android/` Android project

Tintkite is an independent project. It is not affiliated with or endorsed by Canva, Anthropic, OpenAI or Google.

MIT. Built on Fabric.js (MIT). Icons: Lucide (ISC). Fonts: SIL OFL. Background removal: ormbg (Apache 2.0). Speech: Whisper base (Apache 2.0). Both download on first use.

Set `TINTKITE_HIDDEN=1` to run desktop checks without showing a window.
