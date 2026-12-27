# Phase 10 Super Punkte Rechner

**[App öffnen](https://phase10-super-punkte-rechner.vercel.app/)** · [GitHub](https://github.com/rdzdbpsgct-max/phase10) · [Automatische Tests](https://github.com/rdzdbpsgct-max/phase10/actions/workflows/ci.yml)

Ein digitaler Punktezettel für gemeinsame Kartenrunden auf dem Sofa oder am Küchentisch. Der Spielleiter führt die Partie auf dem Handy, Tablet oder Computer. Die anderen können ihre eigenen Werte per QR-Code eintragen oder live zuschauen.

![Tischmodus mit vier Plätzen und Kartenbeispielen](docs/tischmodus.png)

[Spiel starten](docs/start.png) · [Tischmodus auf dem Handy](docs/tischmodus-mobil.png) · [Spielstand auf dem Desktop](docs/spielstand.png) · [Spielstand auf dem Smartphone](docs/mobil.png) · [Live-Ansicht](docs/live.png) · [Eigener Eintrag](docs/mitspielen.png)

## Ein Gerät in der Tischmitte

Tragt euch in Sitzreihenfolge im Uhrzeigersinn ein. Über das Kartensymbol wählt ihr den ersten Geber aus. **Geber auslosen** wählt einen Platz zufällig und lässt die Sitzordnung unverändert. Auf dem Handy steht **Spiel starten** direkt unter der Spielerliste.

Unter **Neues Spiel → [Spielgruppe übernehmen](docs/spielgruppe.png)** holt ihr die letzte Sitzfolge, Namen, Avatare, den ersten Geber und die Regeln aus einer früheren Partie. Die Auswahl ersetzt die aktuelle Vorbereitung. Ihr könnt sie vor dem Start noch ändern. Die alte Partie bleibt im Archiv, das neue Spiel beginnt mit null Punkten.

Öffnet nach dem Start den **Tischmodus**. Oben steht, wer gibt und wer beginnt. Tippt auf die Karten unter einer Phase, um die Kombination nachzulesen. Die Beispiele zeigen eine mögliche Lösung. Unter **Ausgelegt** könnt ihr die Phase schon während der Runde abhaken.

Bei unterstützten Geräten hält das Monitorsymbol den Bildschirm im Tischmodus wach.

### Sprachansagen

Öffne vor Spielbeginn **Einstellungen → Sprachansagen** oder tippe während der Partie auf das Reglersymbol neben dem Lautsprecher. Unter **[Inhalte](docs/ansage-inhalte.png)** wählst du aus, was die App nach jeder Runde vorliest.

- **Rundensieger** nennt die Person mit null Restpunkten.
- **Platzierungen** kannst du ausschalten, auf **Nur Führung** begrenzen oder mit **Alle Plätze** die gesamte Rangliste hören. Gleichstände behalten die Platznummer vom Spieltisch. Bei aktivierten Platzierungen nennt die App am Ende den Gesamtsieg.
- **Punkte** und **Phasen** lassen sich einzeln wählen. Du hörst die Gesamtpunkte und die aktuelle Phase je Person in Rangfolge. Am Spielende und für ausgeschiedene Plätze im Stechen nennt die App die Anzahl der geschafften Phasen.
- **Wer gibt** und **Wer anfängt** kannst du getrennt auswählen. Beide Ansagen entfallen am Spielende.

Voreingestellt sind Rundensieg, Führung, Geber und Startspieler. Der Beispieltext und die **Testansage** folgen deiner Auswahl sofort. **Speichern** übernimmt sie auch für die manuelle Wiederholung. Wenn ihr eine Pause von den automatischen Ansagen wollt, schaltet sie am Spieltisch aus. Die Inhaltsauswahl bleibt erhalten.

Unter **[Reihenfolge](docs/ansage-reihenfolge.png)** legst du den Ablauf fest.

1. Ziehe eine Ansage am Griff auf den gewünschten Platz. Du kannst auch zuerst die Ansage und dann die Zielposition antippen. Mit der Tastatur verschiebst du den fokussierten Griff über die Pfeiltasten nach oben oder unten.
2. Der Regler **Pause zwischen Ansagen** setzt die gemeinsame Wartezeit von 0 bis 5 Sekunden in halben Sekunden. Ohne zusätzliche Pause verbindet die App zusammengehörige Angaben wie bisher.
3. Unter **Pause danach** kannst du für jede Ansage einen eigenen Abstand wählen. Die individuelle Pause bleibt beim Verschieben erhalten. Mit **Standard** folgt sie wieder dem Regler. Bei einer Sekunde am Regler und zwei Sekunden nach dem Rundensieg wartet die App nach dem Rundensieg genau diese zwei Sekunden.
4. **Testansage abspielen** nutzt die aktuelle Reihenfolge und die eingestellten Pausen. Die Wartezeit beginnt mit dem Ende des gesprochenen Textes. Deaktivierte Ansagen werden übersprungen. Nach der letzten Ansage folgt keine Wartezeit. **Stopp** beendet auch eine laufende Pause.

Unter **[Stimme](docs/sprachansagen.png)** passt du die Wiedergabe an.

1. Wähle eine lokale deutsche **Stimme** aus. **Automatisch** nutzt die erste passende Stimme auf diesem Gerät. Fehlt deine Auswahl vorübergehend, springt die erste verfügbare deutsche Stimme ein.
2. Stelle die **Lautstärke** von 0 bis 100 % und das **Sprechtempo** von 0,5× bis 2,0× ein. 0 % schaltet die Ansagen stumm. Die Lautstärke anderer Apps bleibt unverändert.
3. Mit **Testansage abspielen** hörst du ein Beispiel, auch bei ausgeschalteter Automatik. Du kannst es jederzeit stoppen. **Standardwerte** setzt nur den geöffneten Bereich zurück.
4. **Speichern** übernimmt die Auswahl für manuelle und automatische Ansagen in diesem Browser. Das Kreuz verwirft die Änderungen. Die Spracheinstellungen bleiben außerhalb der Spielstandssicherung und der QR-Freigabe.

### Nach jeder Runde

Schalte als Spielleitung **Automatische Ansagen** neben dem Lautsprecher ein. Auf schmalen Bildschirmen heißt der Schalter im Tischmodus **Auto**. Er ist anfangs aus. Das Gerät merkt sich die Wahl auch für die nächste Partie. Du brauchst eine lokale deutsche Stimme im Browser. Mit der Lautsprechertaste kannst du eine Ansage wiederholen oder stoppen.

Nach **Runde abschließen** hört ihr die ausgewählten Angaben zur bestätigten Wertung. Im Stechen geben und beginnen nur die aktiven Plätze. Neuladen, Korrekturen und Rücknahmen bleiben stumm. Auf den per QR-Code verbundenen Geräten startet keine automatische Ansage.

### Runde werten

1. Tippt auf **Runde werten**, sobald eine Hand leer ist. Wählt den Rundensieger. Die App setzt die Null und den Haken und geht die übrigen Plätze im Uhrzeigersinn durch. Schon erfasste Werte werden übersprungen.
2. Wählt einen Punktwert, gebt die Zahl direkt ein oder tippt auf **Karten zählen**. Im [Restkartenrechner](docs/restkarten.png) zählt jeder Tipp auf einen Stapel eine Karte. Eine einzelne Karte könnt ihr unten wieder entfernen. Prüft den Haken für die Phase und bestätigt den Eintrag.
3. Über die Wertung am jeweiligen Platz könnt ihr einen einzelnen Eintrag ändern. Wenn ein Handy diesen Platz gerade aktualisiert hat, bleibt der neue Eintrag erhalten. Erst die Spielleitung bestätigt **Runde abschließen**. Der Tischmodus bleibt für die nächste Runde offen.

Die Übersicht per QR-Code bietet ebenfalls den Tischmodus. Über **Mein Eintrag** kehren Mitspieler zur eigenen Eingabe zurück. **Hand leer** setzt die Null und den Haken. **Eintrag senden** übermittelt beides.

Der [Partierückblick](docs/rueckblick.png) steht nach der ersten gewerteten Runde im Rundenverlauf und am Ende neben der Revanche bereit. Tippt auf einen Namen, um den Weg durch die Rangliste zu verfolgen. Die Übersicht übernimmt Korrekturen und Rücknahmen aus dem Protokoll.

## Am Spieltisch

1. **Runde zusammenstellen.** Namen eingeben, mit dem Plus weitere Personen ergänzen und am Griff die Sitzordnung ändern. Über das Gesicht lassen sich Avatar, Sitzplatz und erster Geber wählen. Leere Namen erhalten eine Nummer. Die App hat keine feste Obergrenze. Ein reguläres Kartenspiel ist für zwei bis sechs Personen ausgelegt.
2. **Modus wählen.** Klassisch spielt ihr bis Phase 10. Im Kurzspiel wählt ihr die letzte Phase selbst. Bei „10 Runden“ wechseln alle gemeinsam die Phase und am Ende zählt die niedrigste Punktzahl. Unter „Weitere Optionen“ stellt ihr Geber und Jokerwert ein.
3. **Auslegen abhaken.** Ein Tipp auf die Phase zeigt ein Kartenbeispiel. Ein Tipp auf den Namen öffnet den persönlichen Verlauf und die Namenskorrektur.
4. **Restkarten zählen.** Tragt die Strafpunkte ein oder nutzt den Rechner neben dem Punktefeld. Wer die letzte Karte ablegt, bekommt als einzige Person 0 Punkte. Der Haken wird automatisch gesetzt. Fehlen Punkte, ist ein Wert ungültig oder steht die Null mehrfach im Spielstand, markiert die App die betroffenen Felder. Fehlt die Null, fragt sie nach dem Rundensieg. „Zur Eingabe“ führt zum ersten markierten Feld.
5. **Runde abschließen.** Erst wenn alle aktiven Spieler einen gültigen Eintrag haben und genau eine Null vergeben ist, wechselt der Geber. Die App berechnet Phasen, Plätze und ein mögliches Stechen. Über den Verlauf könnt ihr die letzte Runde zurücknehmen oder einzelne Runden korrigieren. Spätere Ergebnisse werden neu berechnet. Bei widersprüchlichen Ergebnissen korrigiert zuerst die jüngste betroffene Runde.

Der Spielleiter sieht über der **Rangliste** für jeden aktiven Spieler den Status **Fehlt**, **Erfasst** oder **Prüfen**. Ein Tipp auf den Namen in der Übersicht führt direkt zum Punktefeld. Ein Phasenhaken allein lässt das Feld offen. Sobald alle gültigen Punkte vorliegen und genau eine Person 0 hat, erscheint ein grüner Hinweis. Ein Tipp darauf springt zur Schaltfläche **Runde abschließen**. Erst der Spielleiter bestätigt den Abschluss.

Mit **Enter** im Restpunktefeld springt die Spielleitung zur nächsten offenen oder fehlerhaften Eingabe in der angezeigten Reihenfolge. Bereits gültige Einträge und ausgeschiedene Spieler werden übersprungen. Sind alle Werte gültig, erhält **Runde abschließen** den Fokus. Erst ein weiterer Tastendruck oder ein Tipp bestätigt.

Die **Rangliste** zeigt nach jeder abgeschlossenen oder korrigierten Runde den ersten Platz oben. Im klassischen Spiel und Kurzspiel zählen zuerst die geschafften Phasen, dann die wenigsten Gesamtpunkte. Bei „10 Runden“ zählen allein die Punkte. Bei Gleichstand teilen sich mehrere Personen einen Platz. Während der Eingabe bleiben die Zeilen stabil. Die Sitzfolge für den Geberwechsel bleibt erhalten.

„Neues Spiel“ lässt die bisherige Partie im Archiv. Über „Partien“ könnt ihr sie fortsetzen, Endstände ansehen oder einzelne Spiele löschen. „Revanche“ startet nach dem Sieg mit denselben Personen und Regeln. Für die Statistik zählen abgeschlossene Partien. Gleiche Namen werden zusammengefasst.

Mit **Nach Spielern suchen** findet ihr in der Gruppenwahl und unter **Partien** auch Kombinationen mehrerer Namen. Trennt sie durch Leerzeichen oder Kommas. Die Suche gilt für das ganze Archiv und die Statistik. Die Schalter **Laufend** und **Beendet** filtern zusätzlich die Liste. Längere Listen zeigen zuerst 20 Treffer.

## Per QR-Code mitspielen oder zuschauen

1. Öffnet die [App](https://phase10-super-punkte-rechner.vercel.app/), startet eine Partie oder setzt sie fort und tippt auf **Live teilen**.
2. Bis zu acht Geräte können den QR-Code mit der Handykamera scannen und den Link öffnen. Alternativ könnt ihr den Link kopieren oder über das Teilen-Menü des Geräts weitergeben. Alle mit dem Link können mitlesen. Teilt ihn nur mit eurer Runde.
3. Wer selbst eintragen möchte, tippt auf **Mitspielen** und wählt den eigenen Namen. Vergleicht die vierstellige Nummer auf beiden Geräten. Der Spielleiter tippt bei der passenden Anfrage auf **Zulassen**. Die Anfrage erscheint auch dann am Spieltisch, wenn ihr das QR-Fenster schon mit **Weiterspielen** geschlossen habt.
4. Auf dem eigenen Handy könnt ihr die Phase abhaken und eure Restpunkte direkt oder mit dem Rechner erfassen. Tippt auf **Eintrag senden** und wartet auf die Bestätigung. Ihr könnt den Haken schon während der Runde senden und später die Punkte ergänzen. Bei 0 Punkten erscheint der Haken automatisch. Eine zweite Null wird abgelehnt. Im Stechen können nur die beteiligten Spieler eintragen.
5. **Nur der Spielleiter schließt die Runde ab.** Er kann fehlende Einträge ergänzen und Fehler korrigieren. Die App prüft wie gewohnt alle Pflichtfelder und die eine Null. Ein Haken und Werte mit Pluszeichen zeigen laufende Eingaben. Die Rangfolge aktualisiert sich nach dem Abschluss, die Zuordnung zum eigenen Namen bleibt erhalten.
6. Über **Nur zuschauen** gebt ihr euren Platz frei. Auch der Spielleiter kann unter **Live → Entziehen** einzelne Berechtigungen zurücknehmen, etwa beim Handywechsel. Eine Namensänderung beendet die Eingabefreigabe dieses Platzes. Wählt den Platz anschließend neu und bestätigt die Anfrage. **Freigabe beenden** trennt alle Geräte. Ein Partiewechsel, eine Revanche oder ein Neuladen des Spieltischs beendet die Sitzung ebenfalls. Die nächste Freigabe erzeugt einen neuen Link.

**Fehlende Punkte anfordern.** Der Spielleiter sieht [über dem Spielstand](docs/erinnern.png), wen er mit **Alle erinnern** erreicht. Ein Tipp erinnert alle freigegebenen Mitspieler, deren Restpunkte noch fehlen. Ein Phasenhaken allein zählt weiterhin als offen, eine eingetragene 0 zählt als erledigt. Die Anzeige zählt die Empfangsbestätigungen der Handys. Ob jemand den Hinweis gelesen hat, bleibt privat. Nach fünf Sekunden könnt ihr erneut erinnern.

Auf dem Handy führt **Zum Punktefeld** von der [Erinnerung](docs/erinnerung.png) direkt zur Eingabe. Schon getippte Zahlen bleiben erhalten. Nach einem kurzen Verbindungsabbruch holt das Handy die Erinnerung in derselben Sitzung nach, solange die Punkte noch fehlen.

Für den Verbindungsaufbau brauchen alle Geräte Internet und einen aktuellen Browser mit WebRTC. Lasst die App am Spieltisch im Vordergrund. Auf unterstützten Geräten könnt ihr beim Teilen den Bildschirm anlassen. Nach einem kurzen Abbruch verbindet sich das Handy automatisch erneut. Zum Wiedererkennen desselben Tabs dient eine zufällige Kennung im Sitzungsspeicher. Ist der Speicher gesperrt oder öffnet ihr den Link in einem anderen Tab, kann eine neue Zustimmung nötig sein.

## Erinnerungen auf dem Sperrbildschirm

1. **Android** – Öffne den QR-Link in einem Browser mit Web Push, etwa Chrome. **iPhone und iPad** – Ab [iOS und iPadOS 16.4](https://webkit.org/blog/13878/web-push-for-web-apps-on-ios-and-ipados/) kopierst du zuerst in Safari unter „Push auf dem iPhone“ den Link. Wähle **Teilen → Zum Home-Bildschirm** und öffne die App über das neue Symbol. Tippe auf [Mit Link beitreten](docs/beitreten.png) und füge den Link ein. Hast du schon in Safari einen Platz belegt, gib ihn dort mit **Nur zuschauen** frei.
2. Wähle **Mitspielen** und deinen Namen. Sobald die Spielleitung deinen Platz freigibt, tippe auf **Push aktivieren** und erlaube die Mitteilungen. Warte auf **Push ist aktiv**. Die Versandberechtigung gilt für diese Freigabe höchstens zwölf Stunden und endet spätestens mit dem Browser-Abo. Mit **Push ausschalten** kannst du dich abmelden.
3. **Alle erinnern** am Spieltisch genügt. Die offene Live-Ansicht bestätigt eine Erinnerung direkt. Wenn diese Bestätigung nach 1,2 Sekunden fehlt, sendet die App für aktivierte Plätze zusätzlich eine Push-Nachricht. „Push versendet“ bedeutet, dass der Push-Dienst die Nachricht angenommen hat. Für „Handy erreicht“ wartet der Spieltisch auf die Rückmeldung der Live-Ansicht.
4. Tippe auf die Nachricht, um zum eigenen Platz zurückzukehren. Der Spielleiter muss den Spieltisch geöffnet lassen. Die Anzeige hängt von den Benachrichtigungs-, Sperrbildschirm- und Fokuseinstellungen des Handys ab. Bei abgelaufenem Abo kannst du Push erneut aktivieren.

Die Nachricht enthält weder Spielernamen noch Punkte. Erst nach dem Aktivieren übermittelt das Handy das Browser-Abo an die Vercel-Funktion. Sie erstellt eine verschlüsselte Versandberechtigung, die der Spieltisch nur im Arbeitsspeicher hält. Beim Versand übergibt die Funktion die Nachricht an den jeweiligen Browser-Push-Dienst. Die App führt dafür keine zentrale Datenbank. Das Handy merkt sich Einladung und Sitzkennung zum Wiederöffnen im lokalen Browserspeicher, getrennt vom Spielarchiv. Die App entfernt diese Daten bei Abmeldung oder erkanntem Sitzentzug und bereinigt abgelaufene Einträge beim nächsten Öffnen.

### Push am Spieltisch prüfen

Sobald ein Handy zum Mitspielen zugelassen ist, siehst du als Spielleiter den [Push-Status unter den Spielernamen](docs/push-status.png). **Am Tisch** bedeutet, dass für den Platz kein Handy freigegeben ist. **Push aus** zeigt einen freigegebenen Platz ohne gültiges Push-Abo. Bei **Push aktiv** kannst du mit **Test** eine einzelne Testnachricht senden. Die gleiche Funktion findest du unter **Live teilen → Eigene Eingabe erlaubt**.

Der Test funktioniert auch bei eingetragenen Punkten und geschlossener App. Er ändert weder die Wertung noch offene Erinnerungen. **Test versendet** bestätigt die Annahme durch den Push-Dienst. Prüft den Empfang am Handy. Nach fünf Sekunden ist ein weiterer Test möglich. Ältere App-Versionen können ein Update benötigen. Bei **Neu aktivieren** muss der Spieler auf seinem Gerät erneut **Push aktivieren** wählen.

## Regeln und Wertung

Die zehn Kombinationen und der Ablauf orientieren sich an der [klassischen Mattel-Anleitung GKD74](https://service.mattel.com/instruction_sheets/GKD74-Eng.pdf) und der [mehrsprachigen Anleitung FFY05](https://service.mattel.com/instruction-sheets/files/FFY05%20Phase%2010%20%5BEnglish_French_German_Italian_Dutch%5D%20%5B5LD%5D.PDF). Der Rechner zählt 5 Punkte für 1–9, 10 für 10–12, 15 für Aussetzen und 25 für einen Joker. Die beim [Brettspiele-Magazin](https://www.brettspiele-magazin.de/phase-10/) beschriebene Wertung mit 20 Punkten pro Joker ist als Option verfügbar.

Klassisch entscheidet zuerst die abgeschlossene Zielphase. Bei mehreren erfolgreichen Personen gewinnt die mit den wenigsten Gesamtpunkten. Bei erneutem Gleichstand spielen nur die punktgleichen Besten die Zielphase nochmals. Die erste leere Hand entscheidet. Auch bei Punktgleichheit nach zehn festen Runden nutzt die App diese Entscheidung als Hausregel.

## Speicherung und Offline-Nutzung

Die App speichert die Eingaben einschließlich der laufenden Runde im lokalen Browserspeicher. Es gibt keine Benutzerkonten, Datenbank oder automatische Gerätesynchronisierung. Auf anderen Geräten oder unter anderen Domains beginnt ein eigener Spielstand.

Erst bei der Freigabe und beim Öffnen einer Einladung vermittelt PeerJS die Verbindung. Dabei fallen technische Verbindungsdaten wie IP-Adressen an. Der Schlüssel steht im URL-Fragment hinter dem Rautezeichen und wird beim Seitenabruf nicht an Vercel gesendet. Der aktuelle Spielstand und die eigenen Eingaben laufen über einen verschlüsselten WebRTC-Datenkanal, je nach Netzwerk direkt oder über einen TURN-Server. Das Archiv, frühere Rundenprotokolle und Sicherungen bleiben auf dem Spieltisch. Die verbundenen Handys speichern den erhaltenen Spielstand nicht im lokalen Archiv.

Über **Einstellungen → Exportieren** erhaltet ihr eine JSON-Datei mit den Spielständen und Einstellungen. Sichert sie vor einem Browser- oder Gerätewechsel. Die Datei enthält die eingetragenen Namen im Klartext und gehört nicht ins Repository. Über **Einstellungen → [Importieren](docs/sicherung.png)** wählt ihr eine Sicherung bis 16 MiB. Nach der Prüfung seht ihr, wie viele neue Partien enthalten sind.

- **Partien hinzufügen** übernimmt nur neue Partien. Bei gleicher Kennung bleibt der lokale Stand erhalten, auch bei abweichenden Punkten. Die laufende Partie und ihre Freigabe bleiben aktiv.
- **Ersetzen** tauscht alle lokalen Partien, die Spielvorbereitung und die Darstellung aus und beendet eine laufende Freigabe. Mit **Bisherige Daten sichern** könnt ihr vorab einen Export erstellen. Bei einem Speicherfehler bleibt die aktuelle Ansicht erhalten.

Nutzt pro Browser einen Tab für die Spielleitung. Bei Speicherproblemen könnt ihr die noch offenen Eingaben mit **Jetzt sichern** exportieren. Bei einem Konflikt mit einem anderen Tab sichert zuerst beide Stände getrennt. Prüft vor dem Ersetzen, welche Datei den gewünschten Stand enthält.

Für den Offline-Betrieb öffnet ihr den Produktionsbuild zuerst online über HTTPS oder lokal über die Loopback-Adresse. Nach dem Laden speichert der Service Worker auch die Schriften und Illustrationen. Auf iPhone und iPad lässt sich die App in Safari über „Teilen“ und „Zum Home-Bildschirm“ installieren. Öffnet sie vor der ersten Offline-Partie einmal direkt vom Home-Bildschirm aus.

## Lokal starten

Das Projekt nutzt React 19, TypeScript im Strict-Modus, Vite, Tailwind CSS und Node.js 24. Alle Befehle gehen vom Projektordner `~/Claudeprojekte/phase10` aus. Bei einer anderen lokalen Ablage passt ihr den Pfad an.

Für die erste lokale Kopie auf einem neuen Rechner genügt dieser Befehl.

```bash
git clone https://github.com/rdzdbpsgct-max/phase10.git "$HOME/Claudeprojekte/phase10"
```

So startet ihr die Entwicklungsversion im vorhandenen Projektordner.

```bash
cd "$HOME/Claudeprojekte/phase10"
npm ci
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

[Entwicklungsserver öffnen](http://127.0.0.1:5173/). Bei einer abweichenden lokalen Node-Version könnt ihr Node 24 über npm starten, ohne eure Systeminstallation zu wechseln.

```bash
cd "$HOME/Claudeprojekte/phase10"
npx --yes --package=node@24 --call "npm ci && npm run dev -- --host 127.0.0.1 --port 5173 --strictPort"
```

## Prüfen und bauen

```bash
cd "$HOME/Claudeprojekte/phase10"
npm run lint
npm test
npm run build
npx playwright install chromium webkit
npm run test:e2e
npm audit
```

Der [Prüfbericht zu Sicherheit und Bedienung](docs/pruefbericht.md) erläutert die wichtigsten Änderungen und Grenzen der Tests. Die Browsertests nutzen den gebauten Ordner `dist`. Sie decken Chromium auf dem Desktop und WebKit mit Touch bei 390 × 844 und 820 × 1180 Pixeln ab. Die Live-Tests ersetzen die PeerJS-Vermittlung lokal und nutzen echte WebRTC-Datenkanäle. Links mit der Adresse `127.0.0.1` funktionieren nur auf demselben Gerät. Für eine manuelle [Vorschau des Produktionsbuilds](http://127.0.0.1:4174/) inklusive Offline-Modus genügt nach dem Build folgender Befehl.

```bash
cd "$HOME/Claudeprojekte/phase10"
npm run preview -- --host 127.0.0.1 --port 4174 --strictPort
```

## GitHub und Vercel

Das öffentliche [Repository](https://github.com/rdzdbpsgct-max/phase10) ist mit dem Vercel-Projekt `phase10-super-punkte-rechner` verbunden. Die [GitHub-Integration von Vercel](https://vercel.com/docs/git/vercel-for-github) veröffentlicht Änderungen an `main` automatisch auf der [Produktionsadresse](https://phase10-super-punkte-rechner.vercel.app/). Für Pull Requests erstellt Vercel eine Vorschau.

[vercel.json](vercel.json) legt Vite, `npm ci`, `npm run build` und die Ausgabe `dist` fest. [GitHub Actions](.github/workflows/ci.yml) prüft Pushes und Pull Requests auf `main` unabhängig vom Deployment mit Node 24, ESLint, Vitest, Produktionsbuild und Playwright.

Nur für Web Push benötigt die [Vercel-Funktion](api/push.ts) ein VAPID-Schlüsselpaar in `PUSH_PUBLIC_KEY` und `PUSH_PRIVATE_KEY` sowie 32 zufällige Bytes in `PUSH_TICKET_KEY`, jeweils Base64url ohne Padding. Die beiden geheimen Werte gehören ausschließlich in geschützte Servervariablen. Ein Wechsel des Schlüsselpaares erfordert eine neue Anmeldung der Geräte. Bei einer eigenen Domain müssen der erlaubte Ursprung und der VAPID-Kontakt in der Funktion angepasst werden. Die statische Vite-Vorschau enthält keine Serverfunktion. Die automatisierten Tests ersetzen die Versanddienste lokal und benötigen keine Produktionsschlüssel.

Nach dem nächsten lokalen Commit werden Änderungen so übertragen.

```bash
cd "$HOME/Claudeprojekte/phase10"
git push origin main
```

## Hinweise

Eigenständige Begleit-App für das Kartenspiel Phase 10® von Mattel. Sie ist kein offizielles Produkt von Mattel. Kartenillustrationen und Avatare sind eigene Vektorgrafiken. Die verwendeten Bibliotheken und Schriften haben [eigene Lizenzen](public/lizenzen.txt).
