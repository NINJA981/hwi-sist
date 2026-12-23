// Sends the club's messages from the Gmail account that owns this script.
// Setup steps are in app/README.md, under "Email". It can only send mail; it can't read the inbox.
function doPost(e) {
  const b = JSON.parse(e.postData.contents), key = PropertiesService.getScriptProperties().getProperty('KEY')
  const out = o => ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON)
  if (!key || b.key !== key) return out({ error: 'key' })
  const lock = LockService.getScriptLock()
  if (!lock.tryLock(5000)) return out({ error: 'busy' })
  try {
    const done = CacheService.getScriptCache(), sent = [], bad = []
    let left = MailApp.getRemainingDailyQuota()
    for (const m of b.messages) {
      if (done.get('m' + m.id)) { sent.push(m.id); continue } // already went out; the answer got lost on the way back
      if (left < 1) break
      try { MailApp.sendEmail({ to: m.email, subject: m.subject, body: m.body, name: 'HWI SIST' }); done.put('m' + m.id, '1', 21600); sent.push(m.id); left-- } catch (x) { bad.push(m.id) }
    }
    return out({ sent, bad, left })
  } finally { lock.releaseLock() }
}
