<div align="center">

# DQuant Lab

### *Gradite trgovinske algoritme uz veštačku inteligenciju.*

**AI razvojno okruženje otvorenog koda za algoritamsko trgovanje.**

DQuant Lab je razvojno okruženje na bazi veštačke inteligencije za MetaTrader 4 i MetaTrader 5. Opišite trgovinsku ideju običnim jezikom, prepustite AI agentu da napiše vašeg ekspertskog savetnika ili indikator, kompajlirajte ga pomoću sopstvene instalacije MetaTrader-a, ispravite greške uz pomoć AI-ja i testirajte strategiju u testeru strategija — sve u jednoj aplikaciji.

[![Licenca: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Platforme](https://img.shields.io/badge/Platforms-Windows%20%7C%20macOS%20%7C%20Linux-informational)](#instalacija)
[![Zasnovano na](https://img.shields.io/badge/Built%20on-Code--OSS-007ACC)](https://github.com/microsoft/vscode)

**[English](README.md) · [Русский](README.ru.md) · [Srpski](README.sr.md)**

---

[Šta je DQuant Lab](#šta-je-dquant-lab) · [Ključne mogućnosti](#ključne-mogućnosti) · [Kako funkcioniše](#kako-funkcioniše) · [Prvi koraci](#prvi-koraci) · [Instalacija](#instalacija) · [Podržani AI modeli](#podržani-ai-modeli) · [Česta pitanja (FAQ)](#česta-pitanja-faq) · [Razvojni plan](#razvojni-plan) · [Licenca](#licenca)

</div>

---

## Snimci ekrana

> **TODO — snimci ekrana još nisu dostupni u ovom repozitorijumu.** Pre objavljivanja, dodajte prave snimke ekrana aplikacije, na primer u `assets/screenshots/`:

1. **Glavni prozor aplikacije** — editor sa panelom za ćaskanje i pozdravnim ekranom sesije.
2. **Razvoj MQL koda uz AI** — razgovor u kojem agent kreira ekspertskog savetnika.
3. **Kompajliranje i ispravljanje grešaka** — dijagnostika kompajlera sa brojevima linija i ispravljanje greške od strane agenta.
4. **Testiranje strategije** — AI izveštava rezultat bek-testa (naredbe, profit, drawdown, profit faktor) u ćaskanju.

---

## Šta je DQuant Lab?

DQuant Lab je aplikacija za računar (desktop) za pravljenje trgovinskih algoritama uz pomoć AI agenata. Razgovarate sa agentom, on piše i uređuje kod umesto vas, kompajlira ga pravim MetaEditor-om i može da testira gotovog ekspertskog savetnika u testeru strategija.

Aplikacija je napravljena **za MetaTrader razvojni tok rada** — ne radi se o generičkom AI pomoćniku za programiranje „zakačenom" na tekstualni editor:

- Svaka čet-sesija je vezana za **jednu** generaciju MetaTrader-a — MQL4 ili MQL5 — tako da agent nikada ne meša dva API-ja.
- Projekti se nalaze **direktno u vašoj** `MQL4`/`MQL5` fascikli, pa terminal učitava vaš kod čim ga sačuvate.
- Agent kompajlira pomoću **vašeg sopstvenog MetaEditor-a** i čita **prave greške kompajlera** — ne nagađa da li kod radi.
- Može da pokrene **prave bek-testove** kroz tester strategija vašeg terminala i izvesti o rezultatima.

### Kome je namenjen?

- Algoritamskim trejderima koji žele da kreiraju sopstvene ekspertske savetnike i indikatore.
- Razvojnim programerima za MQL4 / MQL5 koji žele brže da rade uz pomoć AI-ja.
- Trejderima bez dubokog iskustva u programiranju koji žele da pretvore ideju u radni i proverljiv algoritam.
- Entuzijastima kvantitativne analize koji istražuju razvoj strategija uz AI.

### Šta DQuant Lab *nije*

- **Nije** servis trgovinskih signala i ne daje preporuke „kupi/prodaj".
- **Nije** sistem za automatsku zaradu i ne daje obećanja o profitabilnosti.
- **Nije** web servis za bek-testing.
- **Nije** trgovinski bot — pravi i testira algoritme, ali ne trguje umesto vas.

---
## Ključne mogućnosti

### Razvoj MQL koda uz AI

Opišite svoju trgovinsku ideju običnim jezikom. AI agent kreira, čita i menja MQL4 / MQL5 kod — ekspertske savetnike, indikatore i skripte — direktno u editoru. Svaka izmena prikazana je u panelu za pregled (review), a rezultat možete vratiti na raniju kontrolnu tačku ako vam se ne svidi. Dopunjavajte zahteve novim porukama dok algoritam ne počne da radi tačno ono što želite.

### MQL4 i MQL5 — nikada se ne mešaju

Svaka sesija je zaključana za jedan jezik: MQL4 (MetaTrader 4) ili MQL5 (MetaTrader 5). Agent se pridržava zvanične dokumentacije tog jezika i proverava funkcije pre upotrebe, tako da ne dobijate izmišljene API pozive ili kod koji na drugoj platformi znači nešto sasvim drugo.

### Kompajliranje i ispravljanje grešaka

Kompajlirajte unutar aplikacije: agent pokreće MetaEditor vaše instalirane verzije MetaTrader-a — nativno na Windows-u, preko Wine-a na Linux-u i macOS-u — vraća **prave** greške i upozorenja sa brojevima linija, ispravlja kod i kompajlira ponovo dok gradnja ne bude čista. Bez podešavanja spoljnog kompajlera i bez prekopiranja koda između programa.

### Bek-testing u testeru strategija MetaTrader-a

Nakon uspešnog kompajliranja, zamolite agenta da testira strategiju. On pokreće tester strategija vašeg terminala na odabranom simbolu i periodu, čeka izveštaj i prikazuje rezultate: naredbe, neto profit, drawdown (propadanje kapitala) i profit faktor. Čista kompilacija i dobar bek-test vidljivi su u istom razgovoru.

### Vaši omiljeni AI modeli

Izaberite kako plaćate korišćenje veštačke inteligencije:

- **Hostovani modeli** — prijavite se na DQuant Lab nalog i koristite modele iz ugrađenog izbornika.
- **Sopstveni ključ (BYOK)** — OpenAI, Anthropic, Google Gemini, xAI ili OpenRouter; ključ se čuva bezbedno na vašem računaru.
- **Sopstveni API endpoint** — usmerite aplikaciju na bilo koji OpenAI-kompatibilan endpoint (DeepSeek i mnogi drugi).
- **Sopstvena pretplata** — iskoristite postojeći Claude ili ChatGPT plan (tamo gde platforma to podržava).

Izbornik modela pamti vaš poslednji izbor, a ključevi se proveravaju pre nego što se sačuvaju.

### Kompletno razvojno okruženje

DQuant Lab je editor punog formata: fajlovi i fascikle, pretraga, ugrađeni terminal, Git i ekstenzije — u istom prozoru kao i AI ćaskanje. MetaTrader terminali na vašem računaru otkrivaju se automatski, a sesije se mogu organizovati po projektima, uz nekoliko agenata koji rade istovremeno u izolovanim radnim okruženjima.

---

## Kako funkcioniše

1. **Instalirajte i pokrenite DQuant Lab** — na računaru sa Windows, macOS ili Linux.
2. **Povežite AI model** — prijavite se na DQuant Lab nalog, dodajte API ključ provajdera ili povežite postojeću Claude / ChatGPT pretplatu.
3. **Izaberite MetaTrader terminal** — pozdravni ekran pronalazi MetaTrader 4/5 instalacije na vašem računaru; izaberite jednu, odredite MQL4 ili MQL5 i nazovite projekat.
4. **Opišite trgovinsku ideju** — običnim jezikom, na primer: *„Napravi ekspertskog savetnika za MetaTrader 5 koji kupuje kada RSI pređe iznad 30 i zatvara poziciju kada RSI pređe ispod 70."*
5. **Prepustite AI-ju pisanje koda** — agent kreira ili menja `.mq5` / `.mq4` fajl direktno u MQL fascikli vašeg terminala i prikazuje svaku izmenu na pregled.
6. **Kompajlirajte rezultat** — agent pokreće vaš pravi MetaEditor, čita greške i upozorenja i ispravlja ih zajedno sa vama.
7. **Testirajte strategiju** — agent pokreće bek-test u testeru strategija vašeg terminala i izveštava o naredbama, profitu, drawdown-u i profit faktoru.
8. **Nastavite iterativno** — usavršavajte strategiju u ćaskanju, prevodite ponovo, testirajte opet. Kod je pod vašom kontrolom u svakom koraku.

---
## Prvi koraci

### Šta vam je potrebno

- Računar sa **Windows, macOS ili Linux**.
- Instaliran **MetaTrader 4 ili 5** (besplatno, kod vašeg brokera). Potreban je za kompajliranje i bek-testing — DQuant Lab koristi *vaš* MetaEditor i terminal i ne uključuje MetaQuotes softver. Na Linux-u/macOS-u MetaTrader može da radi preko Wine-a (standardni `~/.wine` prefiks, CrossOver ili macOS MetaTrader aplikacija).
- **Pristup AI-ju** — prijavite se na DQuant Lab nalog za hostovane modele, donesite svoj API ključ (OpenAI, Anthropic, Google Gemini, xAI, OpenRouter ili bilo koji OpenAI-kompatibilan endpoint) ili povežite Claude / ChatGPT pretplatu.

### 1. Instalirajte i pokrenite DQuant Lab

Zvanični instalateri biće objavljeni na [Releases stranici](https://github.com/artrdon/DQuantLab/releases) čim izađe prvo izdanje. Do tada se DQuant Lab distribuira kao izvorni kod — korake za izgradnju pogledajte u odeljku [Instalacija](#instalacija).

### 2. Povežite AI model

- **Hostovani modeli:** otvorite meni naloga i prijavite se na DQuant Lab nalog, zatim izaberite model pored polja za unos poruke.
- **Sopstveni ključ:** meni naloga → **API Keys**, izaberite provajdera i nalepite ključ. On se proverava pre čuvanja. Podržani: OpenAI, Anthropic, Google Gemini, xAI, OpenRouter, Custom API.
- **Sopstveni endpoint (OpenAI-kompatibilan):** u **API Keys** izaberite **Custom API** i unesite osnovni URL (na primer `https://api.deepseek.com/v1`) i naziv modela.
- **Sopstvena pretplata:** povežite Claude ili ChatGPT plan kroz izbornik modela na podržanim platformama.

Izbornik modela pamti poslednji model koji ste koristili, pa sledeća sesija počinje sa vašim uobičajenim izborom.

### 3. Povežite MetaTrader

Otvorite novu sesiju. Pozdravni ekran automatski prikazuje sve MetaTrader 4/5 terminale pronađene na vašem računaru. Kliknite na karticu željenog terminala — ako ga automatsko otkrivanje ne pronađe, koristite opciju **„Ručno odredi MQL fasciklu"** i pokažite na `MQL4` ili `MQL5` fasciklu. Ako još nemate terminal, i dalje možete kreirati sesiju i jednostavno izabrati MQL4 ili MQL5.

### 4. Započnite svoj prvi projekat

1. Na pozdravnom ekranu izaberite MetaTrader terminal, odredite **MQL4** ili **MQL5**, unesite naziv projekta i kreirajte sesiju.
2. U ćaskanju opišite šta želite da napravite.
3. Kada je kod napisan, zamolite agenta da ga **kompajlira**.
4. Nakon čiste kompilacije, zamolite agenta da **testira strategiju** na simbolu i vremenskom periodu.

Fajlovi se kreiraju direktno u `MQL4`/`MQL5` fascikli terminala, pa ih odmah možete otvoriti na grafikonu — ništa ne morate da prekopirate nakon čuvanja.

---
## Instalacija

### Zvanični instalateri (uskoro)

DQuant Lab podržava **Windows, macOS i Linux**. Potpisani instalateri (EXE za Windows, DMG za macOS, DEB/TAR.GZ za Linux) nastaju u projektu kroz sistem izdanja i biće objavljeni na **[Releases stranici](https://github.com/artrdon/DQuantLab/releases)**. Pratite tu stranicu za prvo javno izdanje.

### Izgradnja iz izvornog koda

Dok prvo izdanje nije objavljeno, DQuant Lab se distribuira kao izvorni kod. Aplikacija je bazirana na Code-OSS (otvoreno jezgro Visual Studio Code-a); izgradnja traje otprilike 10–20 minuta na modernom računaru.

<details>
<summary><b>macOS</b></summary>

**Prethodni zahtevi**

- Git
- [Node.js 24.15.0](https://nodejs.org/) (verzija je fiksirana u `backboard/.nvmrc`)
- [Bun](https://bun.sh/) — potreban za AI runtime
- Xcode Command Line Tools

**Izgradnja i pokretanje**

```bash
git clone https://github.com/artrdon/DQuantLab.git
cd backboard
npm run dev-setup   # instalira zavisnosti i preuzima Electron (jednom)
npm run dev         # gradi, pokreće i prati izmene
npm run dev-logs    # opciono: praćenje logova izgradnje i aplikacije
```

**Savet:** pri prvom pokretanju, pokretač priprema ugrađene ekstenzije. Za izmene interfejsa koristite **Developer: Reload Window** u aplikaciji dok je watcher aktivan.

</details>

<details>
<summary><b>Linux (Debian/Ubuntu, x86_64)</b></summary>

**Prethodni zahtevi**

- Git
- [Node.js 24.15.0](https://nodejs.org/)
- [Bun](https://bun.sh/)
- Zavisnosti za izgradnju Electron-a:

```bash
sudo apt-get install build-essential pkg-config python3 libx11-dev \
  libxkbfile-dev libsecret-1-dev libgtk-3-dev libnss3 libasound2
```

**Izgradnja i pokretanje**

```bash
git clone https://github.com/artrdon/DQuantLab.git
cd backboard
npm ci
npm run electron
npm run watch
./scripts/code.sh
```

**Napomena:** projekat takođe pakuje Linux `.deb`/tar arhivu preko `scripts/build_vscode_release_linux.sh` (koristi se u CI).

</details>

<details>
<summary><b>Windows</b></summary>

Windows izdanja se grade i potpisuju u okviru projektnog sistema izdanja i objavljuju kao gotovi instalateri na Releases stranici. Razvojna izgradnja iz izvornog koda na Windows-u trenutno nije dokumentovana — za Windows su namenjeni instalateri.

</details>

> **Detalji za programere** (alat, rešavanje problema, pakovanje izdanja) nalaze se u postojećoj dokumentaciji: [`backboard/DEV_ENVIRONMENT.md`](backboard/DEV_ENVIRONMENT.md), [`backboard/cli-ts/README.md`](backboard/cli-ts/README.md) i vodičima za izdanja u [`scripts/`](scripts/).

---
## Podržani AI modeli

Niste vezani za jednog dobavljača. Donesite svoj API ključ i koristite omiljeni model — *BYOK*, odnosno „donesi svoj ključ".

| Pristup | Kako funkcioniše | Potreban API ključ | Sopstveni endpoint |
| --- | --- | --- | --- |
| **Hostovani modeli DQuant Lab-a** | Prijavite se na DQuant Lab nalog i izaberite model (Claude, GPT, Gemini i drugi iz jednog izbornika) | Ne (prijava na nalog) | – |
| **OpenAI** | Dodajte svoj OpenAI API ključ u **API Keys** | Da | – |
| **Anthropic (Claude)** | Dodajte svoj Anthropic API ključ | Da | – |
| **Google Gemini** | Dodajte Google AI Studio ključ | Da | – |
| **xAI (Grok)** | Dodajte svoj xAI API ključ | Da | – |
| **OpenRouter** | Dodajte OpenRouter ključ — jedan ključ, mnogo modela | Da | – |
| **Custom API** | Bilo koji OpenAI-kompatibilan endpoint; vi zadajete osnovni URL i ID modela (npr. `https://api.deepseek.com/v1` + naziv modela) | Da | ✅ Da |

**Još jedna opcija:** ako već plaćate Claude ili ChatGPT, na podržanim platformama možete povezati postojeću pretplatu umesto API ključa (nije dostupno na Windows-u).

---

## Česta pitanja (FAQ)

**Da li je DQuant Lab besplatan?**
Da. Sam DQuant Lab je besplatan i otvorenog koda. AI modeli koje koristite naplaćuju se kod provajdera kog izaberete — preko sopstvenog API ključa, postojeće pretplate ili hostovanog servisa u koji se prijavite.

**Da li je otvorenog koda?**
Da. DQuant Lab se distribuira pod [MIT licencom](LICENSE).

**Da li mi treba API ključ?**
Ne. Prijavite se na DQuant Lab nalog za hostovane modele ili povežite Claude / ChatGPT pretplatu. API ključ je opcioni i potreban je samo ako želite direktno da koristite sopstveni ključ provajdera.

**Da li mi MetaTrader mora biti instaliran?**
Za kompajliranje i bek-testing — da. DQuant Lab koristi MetaEditor i terminal koji *vi* već imate instalirane i nikada ne preuzima MetaQuotes binarne fajlove. Bez terminala i dalje možete koristiti DQuant Lab za pisanje i uređivanje MQL koda. Na Linux-u/macOS-u MetaTrader radi preko Wine-a (`~/.wine` prefiks, CrossOver ili macOS aplikacija).

**Da li podržava i MQL4 i MQL5?**
Da. Svaka sesija je vezana za jednu generaciju — MQL4 (MetaTrader 4) ili MQL5 (MetaTrader 5) — a agent strogo odvaja dva API-ja.

**Da li DQuant Lab automatski trguje na mom nalogu?**
Ne. DQuant Lab je razvojno okruženje: piše, kompajlira i testira algoritme. Ne otvara naredbe i ne upravlja vašim nalogom, a uspešan bek-test nikada nije garancija budućih rezultata.

**Mogu li da koristim sopstveni AI model?**
Da. Donesite svoj ključ za OpenAI, Anthropic, Google Gemini, xAI ili OpenRouter, ili usmerite DQuant Lab na bilo koji OpenAI-kompatibilan endpoint preko **Custom API-ja**. Na podržanim platformama možete povezati i postojeću Claude ili ChatGPT pretplatu.

**Gde se čuvaju moji fajlovi?**
Vaši MQL fajlovi se kreiraju direktno u `MQL4`/`MQL5` fascikli izabranog MetaTrader terminala — tačno tamo gde ih terminal očekuje.

---

## Razvojni plan

**Dostupno sada**

- Kreiranje i uređivanje ekspertskih savetnika, indikatora i skripti za MQL4 / MQL5 uz AI
- MQL4 i MQL5 sesije vezane za vaše instalirane MetaTrader terminale
- Kompajliranje preko vašeg pravog MetaEditor-a, uz AI dijagnostiku i ispravljanje grešaka
- Bek-testing kroz tester strategija MetaTrader-a sa prikazanim metrikama
- BYOK za OpenAI, Anthropic, Google Gemini, xAI, OpenRouter i bilo koji OpenAI-kompatibilan endpoint
- Panel za pregled izmena, kontrolne tačke, paralelne sesije i git-worktree izolacija

**U pripremi**

- Prva potpisana javna izdanja sa instalaterima za Windows, macOS i Linux na [Releases stranici](https://github.com/artrdon/DQuantLab/releases)

**Planirano / prema predlozima zajednice**

Razvojni plan posle prvog izdanja oblikuje zajednica. Otvorite [issue](https://github.com/artrdon/DQuantLab/issues) da biste predložili funkciju ili podržali onu koja vam treba.

---
## Zajednica i doprinosi

- **Prijavite grešku** — otvorite [issue](https://github.com/artrdon/DQuantLab/issues) i navedite vaš OS, verziju aplikacije ili commit, korake za reprodukciju i očekivano ponašanje.
- **Predložite funkciju** — na istom mestu: [Issues](https://github.com/artrdon/DQuantLab/issues).
- **Doprinesite** — ispravke, dokumentacija i poboljšanja su dobrodošli. Pre otvaranja pull request-a pročitajte [`backboard/CONTRIBUTING.md`](backboard/CONTRIBUTING.md) i dokumentaciju za programere navedenu u odeljku [Instalacija](#instalacija).

---

## Zasnovano na

DQuant Lab je izgrađen na [Code - OSS](https://github.com/microsoft/vscode), otvorenom jezgru Visual Studio Code-a pod MIT licencom, i nastao je iz projekta Backboard Desktop. Zahvaljujemo Microsoftu i VS Code zajednici na editoru, radnom okruženju, terminalu, debuggeru i infrastrukturi ekstenzija na kojima je ovaj projekat izgrađen.

## Licenca

Distribuira se pod [MIT licencom](LICENSE). Naredna obaveštenja o autorskim pravima kompanije Microsoft zadržana su u [`backboard/LICENSE.txt`](backboard/LICENSE.txt); komponente trećih strana zadržavaju svoje licence i obaveštenja (pogledajte `backboard/ThirdPartyNotices.txt`).





