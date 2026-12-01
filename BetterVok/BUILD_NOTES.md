# Build-Hinweise better/vok

Der Workflow `.github/workflows/bettervok-ipa.yml` baut bei jedem Push auf diesen Branch.
Die Commit-Nachricht bestimmt den Modus:

- ohne Zusatz: unsignierter Testbau
- `[ipa-signed]`: signierte IPA als Artefakt
- `[ipa-upload]`: signierte IPA und Upload zu App Store Connect

Signiert wird über die App-Store-Connect-API ohne registrierte Geräte (wie bei Lotse).
Bundle-ID: com.nilsreimann.bettervok

- 24.11.2026: Upload-Build für App Store Connect (App-ID 6838849798).
- 01.12.2026: Version 2.0 (v6) signiert hochladen (GitHub-Workflow, [ipa-upload]); Codemagic hing in 'waiting'.
