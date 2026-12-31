# Fixkostenrechner

Handy-App für Einkommen, Fixkosten und sonstige Ausgaben pro Monat. Läuft offline. Alle Daten liegen verschlüsselt auf dem Handy, im Repository steht nur der Code.

## Auf GitHub Pages stellen

1. Auf github.com ein neues Repository `Fixkostenrechner` anlegen. Mit einem kostenlosen Konto muss es öffentlich sein.
2. „uploading an existing file“ anklicken, den Inhalt dieses Ordners hineinziehen und „Commit changes“ drücken. `index.html` muss ganz oben im Repository liegen.
3. Unter Settings, Pages als Quelle „Deploy from a branch“, Branch `main` und Ordner `/ (root)` wählen, dann speichern.
4. Nach ein bis zwei Minuten läuft die App unter `https://DEIN-NAME.github.io/Fixkostenrechner/`.

Lade niemals Backups oder CSV-Dateien in das Repository hoch.

## Aufs Handy

iPhone: Adresse in Safari öffnen, Teilen, „Zum Home-Bildschirm“. Danach die App über ihr Symbol öffnen und erst dort das Passwort festlegen. Das iPhone trennt den Speicher von Safari und Home-Bildschirm-App.

Android: Adresse in Chrome öffnen, Menü, „App installieren“ oder „Zum Startbildschirm hinzufügen“.

Einmal mit Internet über das Symbol öffnen, danach geht es im Flugmodus.

## Regeln der App

- Beträge werden in ganzen Cent gerechnet. Geht ein Betrag nicht glatt auf, schwankt der Monatsanteil um einen Cent: 100 € im Jahr sind mal 8,33 €, mal 8,34 €. Zwölf Monate ergeben genau 100,00 €.
- `1.234` gilt als 1.234 €, `12.50` als 12,50 €. Unter dem Feld steht, was die App verstanden hat.
- Eine Änderung an Fixkosten gilt ab dem Monat, der oben eingestellt ist. Eine schon eingetragene spätere Änderung wird ersetzt, die App weist darauf hin.
- Zum Kategorielimit zählen der Monatsanteil der Fixkosten und die sonstigen Ausgaben.
- Name, Farbe und Limit einer Kategorie gelten für alle Monate.
- Ein Backup öffnet sich mit dem Passwort, das bei seiner Erstellung galt.

## Grenzen des Schutzes

- Die Verschlüsselung ist so stark wie das Passwort. Ein langes aus mehreren Wörtern ist besser als zehn einfache Zeichen.
- Wer Zugriff auf das GitHub-Konto hat, kann den Code ändern und damit an das Passwort kommen. Schütze das Konto mit Zwei-Faktor-Anmeldung.
- Alle Seiten unter `DEIN-NAME.github.io` gelten für den Browser als dieselbe Herkunft. Stell dort nur eigene Seiten online.
- Die App verdeckt die Beträge, sobald das Handy ihr den Wechsel in den Hintergrund meldet. Wann das System sein Vorschaubild macht, kann eine Web-App nicht steuern.

## Code ändern

Nach jeder Änderung in `sw.js` die Versionsnummer (`v1`) erhöhen, sonst behalten Handys die alte Fassung. Die neue Fassung ist aktiv, sobald die App ganz geschlossen und neu geöffnet wurde.

Tests: `node --test tests/rechnen.test.mjs`
