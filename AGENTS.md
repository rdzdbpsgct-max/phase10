# Phase 10 Super Punkte Rechner

Deutschsprachige Offline-PWA für das gemeinsame Punktezählen am Tisch. [GitHub](https://github.com/rdzdbpsgct-max/phase10) ist mit [Vercel](https://phase10-super-punkte-rechner.vercel.app/) verbunden. Ein Push auf `main` veröffentlicht automatisch die Produktion.

## Aufbau

- Node 24, React, TypeScript strict, Vite, Tailwind CSS. Lokaler Spielbetrieb und QR-Freigabe bleiben unabhängig von der optionalen Push-Funktion.
- `src/game.ts` berechnet Punkte, Phasen, Ränge, Geber und Stechen ausschließlich aus dem Rundenprotokoll.
- `src/store.ts` validiert Speicherstand und Import. `src/useArchive.ts` steuert Schreibvorgänge und Tab-Abgleich. `src/Archive.tsx` zeigt Partien, Gruppen und Statistik. `src/Preferences.tsx` bietet die Importvorschau, `src/App.tsx` koordiniert den Wechsel.
- `src/Setup.tsx` verwaltet Sitzfolge und Modus. `src/Table.tsx` verwaltet Runden, Korrekturen und persönliche Verläufe.
- `src/TableMode.tsx` zeigt den Tischmodus aus `LiveScore`. Nur die Spielleitung übergibt die Aktionen für `src/QuickScore.tsx`. `src/tableOrder.ts` ermittelt den nächsten aktiven Sitz im Uhrzeigersinn. Ansagen verwenden ausschließlich lokale deutsche Stimmen.
- `src/App.tsx` hält die Sprachausgabe der Spielleitung aus `src/Announce.tsx` über alle Ansichten hinweg. Nur ein gültiger Abschluss in `Table.commit` startet sie automatisch. `src/roundAnnouncement.ts` verwendet den neu gewerteten Stand und den aktiven Null-Sitz. Kein Auslösen durch Laden oder Korrigieren.
- `src/SpeechDialog.tsx` und `src/SpeechContents.tsx` erzeugen die Testansage aus einem Entwurf mit derselben Textfunktion wie die Rundenansage. Erst Speichern übernimmt die Werte. `src/speechSettings.ts` filtert lokale deutsche Stimmen und ergänzt ältere Einstellungen um die bisherige Kurzansage. Inhalte bleiben getrennt von Archiv und QR-Freigabe. Bei `voiceschanged` eine fehlende Auswahl nicht überschreiben.
- `src/SpeechOrder.tsx` sortiert alle sechs Ansagen. Pausen in Sekunden bleiben am Inhalt. `announcementPlan` überspringt inaktive Inhalte und setzt die letzte Pause auf null. `Announce.tsx` wartet erst ab `onend`. Beim Stoppen auch wartende Timer abbrechen und verspätete Ereignisse ignorieren.
- `src/GameRecap.tsx` und `src/recap.ts` leiten den Partierückblick aus den bestätigten Runden ab. Die Live-Ansicht erhält keine Historie.
- `src/Live.tsx` zeigt QR-Freigabe, Anfragen und Spielstand für `#live=`. `src/LivePlayer.tsx` enthält die persönliche Eingabe. `src/liveConnection.ts` verbindet bis zu acht Geräte per PeerJS und WebRTC. `src/liveScore.ts` begrenzt und prüft die Anzeigedaten.
- `src/liveSeats.ts` prüft die vom Spielleiter erteilten Sitzrechte und Versionen, `src/liveEntry.ts` die eigenen Restpunkte und den Phasenstatus. Der Host ermittelt den Sitz aus der Verbindung. Nur der Spieltisch darf Runden abschließen.
- `src/Rules.tsx` enthält Phasenbeispiele und Rechner. `src/art.tsx` enthält die eigenen SVG-Illustrationen.
- `vite.config.ts` enthält die PWA-Konfiguration. Die lokale Vorschau nutzt die Header aus `vercel.json`.
- `src/JoinLink.tsx` ermöglicht den Beitritt in der installierten App. `src/PhonePush.tsx` und `src/pushPhone.ts` verwalten die Zustimmung. Workbox lädt `public/push-worker.js` für Push und Rückkehr zum eigenen Platz.
- `api/push.ts` verschlüsselt Browser-Abos für bis zu 12 Stunden und versendet die festen Nachrichtentypen `remind` und `test`. `PUSH_PUBLIC_KEY`, `PUSH_PRIVATE_KEY`, `PUSH_TICKET_KEY` nur auf dem Server konfigurieren. Keine Tickets, Schlüssel oder Push-Endpunkte protokollieren.
- Nur der Spieltisch nutzt `LiveSeats.hostSeats()` und `SeatPush`. Testversand über die konkrete Freigabe-ID, unabhängig von offenen Punkten. Tests und Erinnerungen haben getrennte Tags, Topics und Sendesperren. Ältere Abos ohne `canTest` erhalten weiter Erinnerungen.

## Befehle

```bash
cd "$HOME/Claudeprojekte/phase10"
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

```bash
cd "$HOME/Claudeprojekte/phase10"
npm run lint
npm test
npm run build
npx playwright install chromium webkit
npm run test:e2e
```

```bash
cd "$HOME/Claudeprojekte/phase10"
npm run preview -- --host 127.0.0.1 --port 4174 --strictPort
```

GitHub- und Vercel-Ablauf stehen im README. Keine automatische Veröffentlichung durch lokale Entwicklung.

## Fallstricke

- Die Sitzindizes bleiben über die Partie konstant. Der Spieltisch sortiert automatisch nach dem Rang der abgerechneten Runden. Eingaben stets über den Sitzindex zuordnen.
- Im Tischmodus müssen Karten und Aktionen je Runde unterschiedliche React-Keys haben. Eine parallele Handyeingabe darf beim Bestätigen einer offenen Schnellwertung nicht verloren gehen. Escape schließt nur den obersten Dialog.
- `Table` bleibt beim Nachlesen der Regeln montiert. Der Partiewechsel beendet die Freigabe über den React-Key. Keine Einladungslinks, QR-Codes oder Schlüssel in Logs, Sicherungen oder Screenshots im Repository. Nur nach Push-Zustimmung darf die Handyansicht den Platz samt Einladung zeitlich begrenzt über `localStorage` wiederherstellen. Das lokale Archiv bleibt unberührt.
- Nach 1,2 Sekunden nur fehlende und nicht sichtbar bestätigte Einträge mit aktivem Push-Abo anfordern. Annahme durch den Push-Dienst und Live-Bestätigung getrennt anzeigen. Die Vite-Vorschau hat keine API, die Tests simulieren deren Antworten.
- Änderungen am Protokoll einschließlich Korrekturen und Rücknahme erneuern alle Sitzversionen. Eigene Entwürfe müssen andere Sitze unberührt lassen. `flushSync` übernimmt jeden Handyeintrag vor der nächsten Nachricht. Ältere Verbindungen ohne Eingabeunterstützung bleiben schreibgeschützt.
- `tests/live.spec.ts` ersetzt nur die Vermittlung und nutzt lokale WebRTC-Kanäle. Bei CSP-Änderungen die Vorschau neu starten. Für geräteübergreifende Tests die HTTPS-Adresse verwenden.
- `LiveSeats` hält Erinnerungen nur für aktive, freigegebene Sitze ohne Restpunkte im Arbeitsspeicher. Erinnerungen ändern keine Sitzversion. Empfang nur für die aktuelle ID des zugehörigen Geräts bestätigen. Bei Punkteingabe, Protokollwechsel oder Freigabeentzug löschen.
- `roundIssues` prüft die Wertung beim Eingeben, Korrigieren und Einlesen. Beim Stechen zählen nur aktive Sitze für die Pflichtangaben und die genau eine Null. Inaktive Sitze tragen 0 Punkte ohne Haken.
- Die Spielleiterübersicht in `Table.tsx` leitet den Status aus den Restpunkten und `roundIssues` ab. Auch bei einer fehlenden Null können alle Felder befüllt sein. Der Abschlusshinweis darf nur bei fehlerfreier Runde erscheinen.
- Die klassische Jokerwertung beträgt 25 Punkte. Für andere Ausgaben kann vor dem Start 20 gewählt werden.
- Import bis 16 MiB. Erst nach erfolgreichem Schreiben übernehmen. Beim Hinzufügen eindeutige Partie-IDs vergleichen und bestehende Spiele einschließlich Entwürfen unverändert lassen. Nur beim Ersetzen die aktuelle Freigabe beenden. Nach einer Namensänderung den betroffenen Sitz erneut freigeben.
- `tests/accessibility.spec.ts` prüft Hauptansichten mit axe-core sowie die Tastatur-Rückkehr aus Dialogen. Nach Änderungen an Text und zugänglichem Namen die Tastatur- und Live-Tests mitprüfen.
- Bei Speicheränderungen Migration für `spielblock-v1` vorsehen. Keine echten Namen, Sicherungen, Zugangsdaten oder Vercel-IDs einchecken.
- Auf WebKit brauchen die Spielereingaben eine explizit schrumpfbare Grid-Spalte. Alle Änderungen bei 390 und 820 Pixel Breite sowie im hellen und dunklen Modus prüfen.
- Vor Browser-Tests neu bauen. Playwright nutzt lokal eine bereits laufende Vorschau auf Port 4174. Vite erlaubt standardmäßig pro Projekt eine Vorschau.
- Die PWA wird erst im Produktionsbuild registriert. Externes Registrierskript wegen der Content Security Policy beibehalten.
- Der glob-Override betrifft Workbox beim Build. Nach Updates prüfen und nur bei sauberem Audit und erfolgreichem PWA-Build entfernen.
- Generierte Ordner `dist`, `node_modules` und `test-results` bleiben unversioniert.
