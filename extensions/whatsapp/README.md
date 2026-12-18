# Padel On WhatsApp Tab Helper

Local, free Manifest V3 extensions for the production site at https://padelon.publicvm.com/. Build both packages with `python3 extensions/whatsapp/build.py`.

- Chrome: extract its ZIP, open chrome://extensions, enable Developer mode, select Load unpacked and choose the extracted folder with manifest.json. Keep the folder.
- Firefox: open about:debugging#/runtime/this-firefox, select Load Temporary Add-on, choose the Firefox ZIP. This is unsigned and must be loaded again after Firefox restarts. Permanent regular Firefox installation requires Mozilla signing; do not disable signature checks.
- Refresh both WhatsApp Web and the Padel On tab, visit Settings > WhatsApp, and test the connection.
- WhatsApp Web must already be signed in. The extension focuses an existing WhatsApp tab for PDF sharing and first attempts to prepare reminders using the visible New chat search, verified recipient header or contact info, and the message draft box. It navigates the same tab only if it cannot safely verify the recipient. An existing nonempty draft or incomplete insertion is reported rather than overwritten. It opens one tab only if none exists. The recipient must press Send; PDF attachments are still manual. If Chrome/Firefox is using a different profile or private browsing, that tab is not available.
- Only the production Padel On page is permitted to request a WhatsApp URL. The WhatsApp page script does not read message history or use internal APIs. No generic tab permission, cookie permission, CRM database access, external services, analytics, or automatic message delivery. No message data is persisted by the extension. URLs are restricted to the official WhatsApp Web landing page and click-to-chat drafts.

Version 1.2 records only the last handoff outcome and a fixed fallback reason locally in Padel On for troubleshooting. No phone number or message is included in diagnostics.
