# Prüfung von Sicherheit und Bedienung

Geprüft wurden Spielleitung, lokaler Speicher, Import und Export, die Sitzfreigabe über WebRTC, der Push-Dienst sowie der Produktionsbuild der PWA. Die Tests verwenden künstliche Spielstände. Die Testdateien und die [automatische Prüfung auf GitHub](https://github.com/rdzdbpsgct-max/phase10/actions/workflows/ci.yml) zeigen den aktuellen Stand.

## Behobene Befunde

| Priorität | Beobachtung | Änderung und Nachweis |
| --- | --- | --- |
| Hoch | Ein Import konnte einen neuen Stand anzeigen, obwohl der Browser ihn nicht gespeichert hatte. | [Archiv](../src/useArchive.ts#L46) übernimmt einen Import erst nach dem Schreiben. Beim Fehler bleibt die alte Partie erhalten. [Browsertests](../tests/archive.spec.ts) prüfen beide Importarten und den erneuten Versuch. |
| Hoch | Nach einem Speicherfehler konnte die Aktualisierung aus einem zweiten Tab ungesicherte Eingaben verdrängen. | [Tab-Abgleich](../src/useArchive.ts#L24) schützt offene Änderungen, erkennt fremde Schreibvorgänge und bietet eine Sicherung an. Bei unlesbaren Daten ist ein bewusstes Ersetzen nötig. |
| Hoch | Nach einer Namensänderung konnte die vorherige Handy-Freigabe an demselben Platz bleiben. | [Sitzverwaltung](../src/liveSeats.ts#L90) entfernt die Zuordnung einschließlich Push-Berechtigung. Der Spielleiter muss den Platz erneut bestätigen. [Tests der Sitzrechte](../src/liveSeats.test.ts) |
| Mittel | Kurzlebige Abos wurden dem Spieltisch zu lange als aktiv gemeldet. Eine gleichzeitig laufende Erinnerung konnte hängen bleiben. | [API](../api/push.ts#L158) begrenzt Versandberechtigung und Zustellzeit. [Handy](../src/pushPhone.ts#L67) bereinigt alte Einträge, [Spieltisch](../src/liveSeats.ts#L197) beendet die offene Sendung. [API-Tests](../src/pushApi.test.ts) und [Handytests](../src/pushPhone.test.ts) |
| Mittel | Sicherungen übernahmen zusätzliche, fachlich unnötige Felder. Bei schneller Dateiauswahl konnte eine ältere Antwort zuerst sichtbar werden. | [Import](../src/Preferences.tsx#L33) prüft vor dem Einlesen die Grenze von 16 MiB und beachtet die letzte Auswahl. [Speicherformat v1](../src/store.ts#L118) übernimmt nur bekannte Felder. [Speichertests](../src/store.test.ts) |
| Mittel | Weiße Ziffern auf roten und grünen Karten hatten zu wenig Kontrast. Bei einigen Schaltflächen fehlte ein Teil der sichtbaren Beschriftung im zugänglichen Namen. | Kartenfarben und Beschriftungen angepasst. [Dialoge](../src/ui.tsx#L7) schließen vor dem Entfernen aus dem Dokument, damit die Tastatur zum Auslöser zurückkehrt. [Bedienungstests](../tests/accessibility.spec.ts) |

## Was die Prüfung abdeckt

- **Sicherheit und Datenschutz.** Der Spieltisch prüft Sitz und Eingabeversion. Nur die Spielleitung schließt eine Runde ab. Das [Push-Modul](../api/push.ts) akzeptiert festgelegte Nachrichtentypen und Browserdienste. Die [Browserregeln](../vercel.json) schränken Skripte und Styles auf die eigene Herkunft ein und sperren Formularnavigation. Orientierung bieten die OWASP-Empfehlungen zur [Eingabeprüfung](https://cheatsheetseries.owasp.org/cheatsheets/Input_Validation_Cheat_Sheet.html) und [Content Security Policy](https://cheatsheetseries.owasp.org/cheatsheets/Content_Security_Policy_Cheat_Sheet.html).
- **Korrektheit.** Die Rundenauswertung bleibt die gemeinsame Grundlage für Rangliste, Protokoll und Import. Tests decken die eine Null, Stechen, Korrekturen und die Zuordnung nach Rangwechsel ab. Beim Hinzufügen aus einer Sicherung hat der lokale Stand derselben Partie Vorrang.
- **Bedienung.** Enter springt in sichtbarer Rangfolge zur nächsten offenen Eingabe. Die Prüfung umfasst Chromium bei 1440 Pixeln und WebKit mit Touch bei 390 und 820 Pixeln. axe-core prüft in beiden Farbschemata die Vorbereitung, den Spieltisch, Einstellungen, Regeln, Archiv und Gruppenwahl. Maßstab sind unter anderem die W3C-Hinweise zu [Textkontrast](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html) und [Dialogfokus](https://www.w3.org/WAI/ARIA/apg/patterns/dialog-modal/).
- **Laufzeit.** In einem lokalen Chromium-Vergleich mit 500 künstlichen Gruppen sank die Zahl der HTML- und SVG-Elemente im Dokument beim Öffnen der Gruppenwahl von 30.454 auf 1.655. [Die Listen](../src/Archive.tsx#L66) zeigen zunächst 20 Treffer. Suche und Statistik beziehen alle passenden Spiele ein.
- **Wartbarkeit.** Speicherung, Einstellungen und Archiv haben eigene Module. Die bestehende Datenversion bleibt lesbar. Das neue Prüfwerkzeug axe-core wird ausschließlich für Tests installiert und gehört nicht zur ausgelieferten App.

## Grenzen im Betrieb

Spieldaten bleiben im lokalen Browser. Eine exportierte JSON-Datei enthält die Namen und Punktestände im Klartext. Bei knappem Speicher kann [das Schreiben scheitern](https://developer.mozilla.org/en-US/docs/Web/API/Storage/setItem). Die App prüft [Änderungen in anderen Tabs](https://developer.mozilla.org/en-US/docs/Web/API/Window/storage_event), bietet aber keine gemeinsame Transaktion über mehrere Fenster. Nutzt für die Spielleitung einen Tab und für die Mitspieler den QR-Link. Wer den Link hat, kann mitlesen.

Die lokale Prüfung nutzt echte WebRTC-Datenkanäle mit simulierter Vermittlung und nachgebildete Push-Dienste. Die Zustellung auf einem konkreten Sperrbildschirm hängt vom Gerät ab. Bereits angenommene Push-Nachrichten lassen sich nicht zurückholen. Die Sendebegrenzung gilt pro laufender Serverinstanz.

Die Prüfung umfasst Quellcode, Abhängigkeiten und lokale Funktionstests. Ein externer Penetrationstest, Gerätetests mit VoiceOver oder TalkBack und ein vollständiger Nachweis der WCAG-Konformität sind nicht enthalten.
