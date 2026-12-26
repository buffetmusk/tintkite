# Canwow

A free design studio for Windows, Mac and Android. Everything runs and saves on the device. No account, watermark or paid tier.

```bash
git clone https://github.com/buffetmusk/canwow && cd canwow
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
- **Claude and Gemini plans:** Canwow runs a local MCP server (`127.0.0.1:47615`, token protected). The person's own Claude Code or Gemini CLI connects to it. Neither company allows other apps to offer their login.
- **ChatGPT plan:** Sign in with ChatGPT, which OpenAI opens to open-source and personal local apps. A paid or hosted version needs OpenAI's approval first.
- **API key:** any of the three, on every device.

Locked items cannot be changed by AI, and "Undo all" restores the design as it was before the AI started.

## Where things are
`src/lib/engine.ts` canvas, history, motion · `src/lib/ai.ts` AI design tools · `src/lib/templates*.ts` layouts · `src/lib/export.ts` exports · `electron/` desktop shell · `android/` Android project

Canwow is an independent project. It is not affiliated with or endorsed by Canva, Anthropic, OpenAI or Google.

MIT. Built on Fabric.js (MIT). Icons: Lucide (ISC). Fonts: SIL OFL. Background removal: ormbg (Apache 2.0), downloaded on first use.

Set `CANWOW_HIDDEN=1` to run desktop checks without showing a window.
