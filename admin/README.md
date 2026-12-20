# WonderLynx verwalten

Die [Verwaltung](https://rudolphreti.github.io/WonderLynx2/admin/) prüft bei jedem Aufruf die Administratorrechte in Supabase. Der Pfeil links oben führt im selben Tab zum Katalog zurück.

## Anmeldung

Im selben Browserprofil bleibst du auch nach dem Schließen angemeldet. Supabase aktualisiert die Sitzung automatisch. Bei Verbindungsproblemen hilft **Ohne Passwort erneut versuchen**. Nach Ablauf oder Widerruf der Sitzung, beim Löschen der Websitedaten oder nach dem Schließen eines privaten Fensters ist eine neue Anmeldung nötig.

Auf gemeinsam genutzten Geräten nach der Arbeit **Abmelden** wählen. Das beendet die Sitzung in allen Tabs des Profils. Der Browser speichert Sitzungstoken im lokalen Speicher der Website. Alle Seiten auf `rudolphreti.github.io` teilen sich diesen Speicher. Dort darf nur vertrauenswürdiger Code laufen. Die App speichert kein Passwort.

## Projekte bearbeiten

In der Tabelle kannst du **Sichtbarkeit** und **Klassen** für mehrere Projekte ändern. Die Klassen 1 bis 4 sind frei kombinierbar. Ohne Auswahl ist noch keine Klasse zugeordnet. Die Filter und Zahlen oben beziehen sich auf die gespeicherten Werte.

* **Öffentlich** zeigt das Projekt im Katalog. **Entwurf** und **Archiviert** verbergen es.
* **Änderungen anzeigen** zeigt auch geänderte Projekte außerhalb des aktuellen Filters.
* **Zurück** verwirft die Änderungen in einer Zeile. **Alles verwerfen** setzt alle ungespeicherten Zeilen zurück.
* **Änderungen speichern** speichert alle bearbeiteten Projekte einzeln. **Erneut speichern** wiederholt nur fehlgeschlagene Vorgänge.

Klicke auf Titel oder Bild, um ein Projekt zu öffnen. Schreibe in der Kurzbeschreibung in ein bis zwei Sätzen, was die Kinder tun oder beobachten. Für Ablauf, Materialien, Lernziele und Sicherheit gibt es eigene Felder. Persönliche Daten von Kindern gehören nicht in die Eingabefelder.

Bei **Jahreszeiten** und **Schulfächer** kannst du jeweils mehrere Kästchen ankreuzen. Du kannst auch alle frei lassen. In der Projektliste findest du solche Karten über **Nicht zugeordnet** im jeweiligen Filter. Mit **Zurücksetzen** entfernst du alle Filter.

Wähle die Fächer nach der Aufgabe für die Kinder aus. Bei einem Versuch mit Wasser passt zum Beispiel **Sachunterricht** als Fach. **Wasser**, **Physik** und **Experiment** können als Schlagwörter genauer beschreiben, worum es geht. Die Jahreszeiten zeigen, wann eine Idee besonders gut passt. Bitte die Öffnungszeiten für Ausflüge gesondert prüfen.

Wenn du bei einem bestehenden Projekt die Sichtbarkeit, Klassen oder verknüpften Apps änderst, wähle **In Tabelle übernehmen** und speichere anschließend unten in der Liste. Das gilt auch für Projekte mit offenen Tabellenänderungen. Reine Textänderungen und neue Projekte lassen sich direkt speichern. Private Notizen werden separat gespeichert und bleiben für Besucher unsichtbar.

Die Klassen stehen als Zahlen von 1 bis 4 im eigenen Feld `grades`. Bei älteren Installationen vor dem Update [08-grades.sql](../supabase/08-grades.sql) ausführen. Danach [09-seasons-subjects.sql](../supabase/09-seasons-subjects.sql) ausführen. Die Felder `seasons` und `subjects` sind von den Schlagwörtern in `tags` unabhängig. Bei der ersten Migration werden die bisherigen Zuordnungen übernommen und die Fächer der bestehenden Projekte ergänzt. Ältere Angaben zur Einsatzbereitschaft und zu Gruppenversuchen bleiben in der Datenbank erhalten. Die Verwaltung verwendet diese Felder nicht mehr.

## Apps und private Anhänge

Unter **Apps** lassen sich Schaltflächentexte und öffentliche HTTPS-Adressen verwalten. Für **Idee** und **Zu prüfen** darf die Adresse leer bleiben. Nur aktive Links in öffentlichen Projekten erscheinen im Katalog. Änderungen an einer App gelten sofort für alle verknüpften Projekte.

Private Google-Drive-Anhänge stehen für angemeldete Administratoren unter der Kurzbeschreibung, auch im öffentlichen Katalog. Ab neun Dateien erscheint eine Suche. Ein Klick öffnet das Original mit den bestehenden Drive-Berechtigungen. Über **…** und **Verschieben** lässt sich die Zuordnung im Editor sofort ändern. Bei einem Konflikt das Projekt erneut öffnen. Die App lädt nur die Anhänge des aktuellen Projekts. Neue Drive-Dateien werden nicht automatisch importiert.

## Datenbank und gleichzeitige Änderungen

Die Zugriffsrichtlinien von Supabase (RLS) und die Mitgliedschaft in `wl_admins` schützen die Verwaltungsdaten. Die Migration 03 ergänzt die Apps. `supabase/04-resources.sql` enthält das Schema für private Anhänge. Der private Import mit Dateiverzeichnis und Entwürfen bleibt außerhalb von Git und GitHub Pages.

`supabase/05-activity-version.sql` erhöht die Versionsnummer bei jeder Änderung. Die Verwaltung führt unabhängige Änderungen zusammen. Bei abweichenden Werten im selben Feld öffne das Projekt und vergleiche die Versionen. Wähle **Meine Änderungen behalten** oder **Gespeicherte Version übernehmen** und prüfe das Ergebnis. Wenn sich der Inhalt vor einer Veröffentlichung geändert hat, prüfe das Projekt und wähle erneut **Öffentlich**.

## Lokale Version und Tests

Im Ordner `admin` mit Node.js ab 22.18 ausführen.

```sh
npm ci
npm run build
python3 smoke.py
```

Die Datei `WonderLynx2-Admin.html` enthält Schrift, Bilder und 128 lokale Demoprojekte. Änderungen in der Demo gehen beim Schließen oder Neuladen verloren. Eine echte Anmeldung in der lokalen Datei greift direkt auf Supabase zu. Die Sitzung bleibt dort nur im Arbeitsspeicher. Keine vertraulichen Daten in `data.json` oder `edition.json` ablegen.

Für GitHub Pages im angelegten Zielordner mit `npm run build -- --pages ../_site/admin/index.html` neu bauen. Das aktualisiert auch die Sicherheitsrichtlinie für das eingebettete Skript. Die Webversion enthält den Login und das Modul für Anhänge. Die Demodaten bleiben lokal.

Mit Playwright und Chromium prüft `python3 smoke.py ../_site` das fertige Paket einschließlich Navigation, Sitzung, Berechtigungen, Klassen, Veröffentlichung, Anhängen und Konflikten. Die Tests simulieren Supabase und verwenden keine echten Zugangsdaten.
