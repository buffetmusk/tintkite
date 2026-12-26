/* The app was called Canwow at first. The first start under the new name copies the designs across and leaves the old folder alone.
   Sign-ins are not copied: the computer locks them to the old name. */
const fs = require('fs'), path = require('path')
exports.move = (from, to) => {
  if (!fs.existsSync(path.join(from, 'IndexedDB')) || fs.existsSync(path.join(to, 'IndexedDB'))) return false
  // IndexedDB goes last and is renamed into place, so a copy that was cut short is simply done again.
  for (const d of ['Local Storage', 'WebStorage', 'IndexedDB']) {
    if (!fs.existsSync(path.join(from, d))) continue
    const part = path.join(to, d + '.part'); fs.rmSync(part, { recursive: true, force: true }); fs.cpSync(from + path.sep + d, part, { recursive: true, filter: f => path.basename(f) !== 'LOCK' })
    fs.rmSync(path.join(to, d), { recursive: true, force: true }); fs.renameSync(part, path.join(to, d))
  }
  return true
}
