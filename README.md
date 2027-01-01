# Prisma Audio QR

[Klik hier om naar de site te gaan](https://epos05.github.io/PAQ/)

Maak een QR-kaartje met een vraag en een antwoord. Na het scannen spreekt de telefoon de vraag uit,
vraagt om het fragment te pauzeren, en leest daarna het antwoord voor. Bedoeld voor cliënten die niet
kunnen lezen.

## Belangrijk: er zijn al kaartjes gedrukt

Verander niets aan de QR-codes op een manier waardoor bestaande kaartjes niet meer werken. Zie de waarschuwing
bovenaan het script in `index.html`. Wil je iets nieuws, voeg het dan toe naast de huidige manier.

## Kaartjes maken

Kaartjes delen of meenemen kan met "Kaartjes opslaan als bestand" en "Bestand openen". De kaartjesmaker is de hoofdpagina (onderaan zit een schakelaar voor alleen een QR-code).
Bij een nieuw kaartje kies je een template (titel en kleur). Het niveau-icoon staat standaard op de tent;
eigen iconen voeg je toe door op het icoon linksboven te klikken. Klik op een gestippeld vak op het kaartje om het in te vullen.
Vier kaartjes per A4, met voor- en achterkant, als PDF te downloaden.
Print op 100% (werkelijke grootte).

## Mappen en bestanden

```
index.html           de hele site (kaartjes maken en luisteren)
kaartjes.js          de kaartjesmaker
kaart-onderdelen.js  plaatjes en lettertype (Noto Sans, SIL OFL) voor de kaartjes
piper.js             de stem-software (Piper)
piper/               onderdelen van Piper (WebAssembly)
stem/stem.onnx       het stemmodel
stem/stem.onnx.json  de instellingen van het model
stem/MODEL_CARD      licentie van de stem
piper-entry.js       bron waaruit piper.js is gebouwd
lokaal_server.py     kleine webserver om de site op je eigen pc te testen
start-lokaal.bat     dubbelklik om die webserver te starten (Windows)
```

## Lokaal testen op je pc

Je hebt [Python](https://www.python.org/downloads/) nodig (vink tijdens het installeren "Add python.exe to PATH" aan).

1. Dubbelklik op `start-lokaal.bat` (Mac/Linux: `python3 lokaal_server.py`).
2. Je browser opent `http://localhost:8000/`. Dat is de site, net als online.
3. Stoppen: sluit het zwarte venster (of druk op Ctrl+C).

Open `index.html` niet door erop te dubbelklikken: dan blokkeert de browser het stemmodel en werkt het geluid niet.
De server verandert niets aan de site of aan de QR-codes.

**Een bestaand kaartje testen:** scan het kaartje, kopieer het adres en vervang alleen het begin
`https://epos05.github.io` door `http://localhost:8000`. Plak het daarna in de browser op je pc.

**Goed om te weten**
- Een kaartje dat je via localhost maakt bevat het adres van je eigen computer en werkt niet op andere telefoons.
  Maak kaartjes om uit te delen altijd op de echte site.
- De eerste keer laden duurt even (het stemmodel is ongeveer 85 MB).
- Geen geluid? Klik eerst op de afspeelknop en controleer het volume.
- Wijzig je een bestand? Ververs de pagina met Ctrl+F5.
- Testen op een telefoon kan alleen via de echte site (https), want `localhost` bestaat alleen op deze computer.
- Werkt `start-lokaal.bat` niet? Dan is Python niet gevonden: installeer het (zie boven) en probeer opnieuw.

## Andere stem kiezen

Download een stem van [Piper voices](https://huggingface.co/rhasspy/piper-voices/tree/main/nl) (`.onnx`
en `.onnx.json`), hernoem ze naar `stem.onnx` en `stem.onnx.json` en zet ze in de map `stem/`.
Verhoog daarna `STEM_VERSIE` bovenin het script in `index.html` (bijvoorbeeld van `"1"` naar `"2"`), zodat telefoons de nieuwe stem ophalen
in plaats van de oude uit hun geheugen.

## Piper opnieuw bouwen

```
npm i onnxruntime-web@1.18.0 @diffusionstudio/piper-wasm@1.0.0 esbuild

npx esbuild piper-entry.js --bundle --minify --platform=browser --format=iife \
  --external:fs --external:path --external:crypto --external:worker_threads --external:os \
  --alias:onnxruntime-web/wasm=./node_modules/onnxruntime-web/dist/cjs/ort.wasm.min.js --outfile=piper.js
```

De bestanden in `piper/` komen uit `node_modules/@diffusionstudio/piper-wasm/build/`
(`piper_phonemize.wasm`, `piper_phonemize.data`) en `node_modules/onnxruntime-web/dist/ort-wasm-simd.wasm`.

## Licentie

Dit project valt onder de [GNU GPL v3.0](LICENSE), omdat de uitspraak-software (eSpeak NG, in `piper/`)
onder de GPL valt. De stem in `stem/` is "pim" (medium, nl_NL) van [Piper voices](https://huggingface.co/rhasspy/piper-voices/tree/main/nl), getraind op CC0-data (zie `stem/MODEL_CARD`).

## Gebruikte onderdelen

- [Piper](https://github.com/rhasspy/piper) (MIT): neurale tekst-naar-spraak.
- [piper-wasm](https://github.com/diffusionstudio/piper-wasm) 1.0.0 (MIT) met eSpeak NG (GPL) voor de uitspraak.
- [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) 1.18.0 (MIT).
  `piper.js` bevat onnxruntime-web en piper-wasm.
- [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 1.4.4 (MIT): QR-codes maken, ingebouwd in `index.html`.
