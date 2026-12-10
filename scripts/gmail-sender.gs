/**
 * Vibly mail helper: runs inside YOUR Google account (free) and sends Vibly's emails from your
 * Gmail, and reads replies. Vibly calls it over HTTPS with the secret below.
 *
 * Setup (5 minutes):
 *  1. Open https://script.google.com while signed in to the Gmail you send from. New project.
 *  2. Delete everything in Code.gs, paste this whole file, and replace PASTE_YOUR_SECRET_HERE
 *     with a long random secret (the same text goes into Render as GMAIL_SCRIPT_SECRET).
 *  3. Deploy > New deployment > type "Web app". Execute as: Me. Who has access: Anyone. Deploy.
 *     Google asks you to allow access to Gmail: Advanced > Go to project > Allow.
 *  4. Copy the Web app URL (ends in /exec) into Render as GMAIL_SCRIPT_URL.
 * After editing this script later: Deploy > Manage deployments > Edit > Version: New version.
 */
const SECRET = "PASTE_YOUR_SECRET_HERE";

function doPost(e) {
  let req = {};
  try { req = JSON.parse((e && e.postData && e.postData.contents) || "{}"); } catch (err) { return out({ ok: false, error: "bad request" }); }
  if (!SECRET || SECRET === "PASTE_YOUR_SECRET_HERE" || req.secret !== SECRET) return out({ ok: false, error: "wrong secret" });
  try {
    if (req.action === "ping") {
      return out({ ok: true, email: Session.getEffectiveUser().getEmail(), left: MailApp.getRemainingDailyQuota() });
    }
    if (req.action === "send") {
      if (MailApp.getRemainingDailyQuota() < 1) return out({ ok: false, error: "Gmail's daily limit is used up. It resets in 24 hours." });
      const opts = { htmlBody: req.html || undefined, name: req.name || undefined };
      if (req.replyTo) opts.replyTo = req.replyTo;
      GmailApp.sendEmail(req.to, req.subject, req.text || "", opts);
      return out({ ok: true, id: "gmail-" + Utilities.getUuid(), left: MailApp.getRemainingDailyQuota() });
    }
    if (req.action === "replies") {
      // Messages that arrived after `since` (ms). Read-only: nothing is marked, moved or deleted.
      const since = Number(req.since) || Date.now() - 7 * 86400000;
      const threads = GmailApp.search("in:inbox after:" + Math.floor(since / 1000 - 86400), 0, 100);
      const messages = [];
      threads.forEach(function (t) {
        t.getMessages().forEach(function (m) {
          const at = m.getDate().getTime();
          if (at <= since) return;
          messages.push({ id: m.getId(), from: m.getFrom(), subject: m.getSubject(), text: m.getPlainBody().slice(0, 20000), at: at });
        });
      });
      return out({ ok: true, messages: messages });
    }
    return out({ ok: false, error: "unknown action" });
  } catch (err) {
    return out({ ok: false, error: String(err && err.message || err) });
  }
}

function out(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}
