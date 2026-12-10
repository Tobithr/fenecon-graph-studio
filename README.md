# FENECON Graph Studio

Eine lokale, interaktive Web-App zum Umwandeln und Analysieren von **FENECON FEMS / OpenEMS Energieberichten** direkt im Browser — 100 % lokal, ohne Cloud und ohne Konto.

## Direkt herunterladen & starten

Einfach die passende ZIP-Datei herunterladen, entpacken und starten:

### Windows (keine Installation nötig)
1. **[FENECON-Graph-Studio-Windows.zip herunterladen](https://github.com/Tobithr/fenecon-graph-studio/raw/main/FENECON-Graph-Studio-Windows.zip)** *(portabel – enthält Node.js, es muss nichts installiert werden)*
2. Rechtsklick auf die ZIP-Datei → **Alle extrahieren…**
3. Den entpackten Ordner `FENECON-Graph-Studio-Windows` öffnen und Doppelklick auf **`FENECON-Starten.bat`**
   *(Falls Windows beim allerersten Mal eine Schutzmeldung zeigt: auf **Weitere Informationen** → **Trotzdem ausführen** klicken.)*
4. Der Browser öffnet sich automatisch unter `http://127.0.0.1:4173`. Zum Beenden einfach das schwarze Fenster schließen.

### macOS
1. **[FENECON-Graph-Studio-Mac.zip herunterladen](https://github.com/Tobithr/fenecon-graph-studio/raw/main/FENECON-Graph-Studio-Mac.zip)**
2. Doppelklick auf die ZIP-Datei zum Entpacken.
3. Den entpackten Ordner `FENECON-Graph-Studio` öffnen und Doppelklick auf **`Start FENECON Graph Studio.command`**
   *(Falls macOS beim ersten Start blockiert: Rechtsklick auf `Start FENECON Graph Studio.command` → **Öffnen**.)*
4. Der Browser öffnet sich automatisch unter `http://127.0.0.1:4173`.

## Funktionen

- **Universeller Bericht-Import (Drag & Drop & Multi-File-Merge):**
  - Unterstützt `.xlsx`, `.xls`, `.ods` (inkl. Tabellenblatt-Auswahl), `.csv`, `.tsv`, OpenEMS `.json` sowie `.pdf`.
  - Erkennt automatisch FEMS-Metadaten-Kopfzeilen, deutsche Dezimalkommas (`1.234,56`), Zeitstempel, Einheiten (`W`, `kW`, `Wh`, `kWh`, `%`) und trennt vorzeichenbehaftete Netz-/Speicherkanäle (`GridActivePower`, `EssDischargePower`) automatisch in Bezug/Einspeisung bzw. Beladung/Entladung.
  - Ziehen Sie mehrere Monats- oder Tagesberichte gleichzeitig in das Fenster, um sie zu einer durchgehenden Zeitreihe zusammenzuführen.
- **Interaktive Graphen (ECharts):**
  - **Verlauf & Graphen:** Fläche, Linie, Balken, Gestapelt und bidirektionaler Leistungsfluss; Zoomen per Mausrad oder Slider, Aggregation (Original, Stündlich, Täglich, Wöchentlich, Monatlich), Doppelklick zum Isolieren einzelner Kanäle, Export als **PNG** oder **SVG**.
  - **Live-Kennzahlen (KPIs):** PV-Erzeugung, Verbrauch, Netzbezug, Netzeinspeisung, Autarkiegrad & Eigenverbrauch aktualisieren sich live für den aktuell gezoomten Zeitraum.
  - **Energiefluss (Sankey):** Zeigt genau, wie viel Solarstrom direkt verbraucht, im FENECON-Speicher zwischengespeichert oder eingespeist wurde.
  - **Lastprofil & Heatmap:** Tageszeit-Heatmap (Uhrzeit × Datum) sowie durchschnittlicher 24-Stunden-Tagesverlauf.
  - **Wirtschaftlichkeit:** Interaktive Regler für Strompreis, Einspeisevergütung und Grundgebühr mit kumulierter Ersparniskurve.
  - **Spalten-Konfiguration & Datentabelle:** Rollen, Einheiten, Farben, Skalierungen (`W → kW`) und Y-Achsen jederzeit live anpassbar; Export als Excel-kompatible CSV.
- **100 % lokal:** Alle Dateien bleiben vollständig auf Ihrem Computer (Windows & macOS).

## Aus dem Quellcode starten (Entwickler)

```bash
git clone https://github.com/Tobithr/fenecon-graph-studio.git
cd fenecon-graph-studio
npm install
npm run dev
```

Für einen Produktions-Build:
```bash
npm run build
node server.mjs --open
```
