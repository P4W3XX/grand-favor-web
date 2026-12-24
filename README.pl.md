<img src="docs/ikona.webp" width="112" alt="Ikonka apki: różowa pinezka z sercem na nocnej mapie">

[English](README.md) · **Polski**

# Grand Favor

**Zwykłe sprawy jak misje w Leonidzie.** Mama prosi o kwiaty, Lucia o kolację przy plaży, a ekipa organizuje grilla. Każda prośba ma pinezkę na prawdziwej mapie, a wygląd jest inspirowany GTA 6.

**[Otwórz apkę: grand-favor-web.vercel.app](https://grand-favor-web.vercel.app/)**

![Nocna mapa Miami w 3D z pinezkami zadań](docs/noc-3d.webp)

Zdjęcia są z Miami, bo na nim wzorowane jest Vice City. Apka działa jednak na mapie całego świata, więc w Radomiu też da się dostać misję.

## Co potrafi

### Mapa z misjami

![Mapa Miami w dzień z pinezkami zadań](docs/mapa.webp)

- Różowa pinezka to duży priorytet, czarna to zwykłe zadanie, a żółta kropka oznacza coś nowego.
- Serduszko przy pinezce mówi, że ktoś bliski to doceni.
- Mapa ma widok 3D, a w nocy, czyli w trybie ciemnym, zmienia kolory.
- Po przybliżeniu widać sklepy i inne miejsca. Dotknij któregoś, żeby dodać tam zadanie.
- Trasa otwiera się w Mapach Google albo Apple.

### Jedno zadanie, kilka sklepów

![Zadanie „Grill na plaży” połączone na mapie z trzema sklepami](docs/sklepy.webp)

Duża pinezka to główne zadanie, a kropki prowadzą do jego sklepów. Pod każdym widać, ile już kupione, a gdy jest wszystko, koszyk zmienia się w ptaszka. Lista w karcie jest podzielona tak samo.

Zadanie może też być zwykłe albo z celem do uzbierania, na przykład zrzutką na kabriolet.

### Ekipa do 5 osób

![Grupa „Ekipa z Leonidy” ze wspólnymi zadaniami i osobami](docs/grupa.webp)

Załóż grupę i zaproś znajomych. Wspólne zadania każdy może dodawać, zmieniać i kończyć, a reszta widzi to od razu.

### Zaufanie zdobywa się przysługami

![Profil Lucii z najwyższym poziomem relacji](docs/profil.webp)

Za zadania dla rodziny i drugiej połówki dostaje się serduszka. Im ich więcej, tym wyższy poziom relacji:

| Serduszka | Poziom |
| --- | --- |
| 0 | Rozgrzewka |
| 3 | Dobry kontakt |
| 10 | Blisko |
| 25 | Pełne zaufanie |

Znajomych dodaje się po nicku i dopiero po ich zgodzie. Ktoś bez konta dostaje link do jednego zadania.

### Historia misji

![Historia wykonanych zadań z ptaszkami na mapie](docs/historia.webp)

Wykonane zadania zostają na liście i na mapie.

### Na telefonie

<p>
  <img src="docs/telefon-mapa.webp" width="24%" alt="Nocna mapa na telefonie">
  <img src="docs/telefon-zadanie.webp" width="24%" alt="Karta zadania „Kup kwiaty” z podpisem „Mama to doceni”">
  <img src="docs/telefon-sklepy.webp" width="24%" alt="Zadanie podzielone na sklepy na telefonie">
  <img src="docs/telefon-lista.webp" width="24%" alt="Lista zadań na telefonie">
</p>

### Po angielsku i po polsku

Apka sama wybiera język przeglądarki, a gdy nie jest to polski ani angielski, pokazuje angielski. Zmienisz go na ekranie startowym albo w swoim profilu, w „Ustawieniach”.

## Wkrótce: iOS i Android

Niedługo pojawi się apka na iPhone'a i Androida. Będzie mieć to, co wersja webowa, i do tego rzeczy, których na stronie nie ma:

- **Powiadomienia:** ktoś zleci zadanie albo je skończy, a telefon da znać, nawet gdy apka jest zamknięta.
- **Przypomnienia w pobliżu:** przechodzisz obok sklepu z listy, a telefon przypomina, co tam kupić.
- **Przypomnienia o godzinie:** wybierasz dzień i porę, a misja sama się odezwie.
- **Wibracje:** krótki sygnał, gdy odhaczasz rzecz z listy albo kończysz zadanie.

Do tego czasu wersja webowa działa też w przeglądarce na telefonie.

## Pierwsza misja

1. Załóż konto i wybierz postać albo inicjały. Samouczek pokaże resztę w 7 krokach.
2. W „Znajomych” dodaj kogoś po nicku albo załóż grupę.
3. Naciśnij plus, wpisz tytuł i dotknij mapy.
4. Zrób swoje i kliknij „Zrobione”.

## Wesprzyj projekt

Grand Favor jest za darmo, bez reklam i bez płatnych funkcji. Jeśli apka się przydaje, możesz postawić kawę: **[buymeacoffee.com/pawexx](https://buymeacoffee.com/pawexx)**.

## Uruchomienie u siebie

Potrzebny jest Node.js. Strona jest w Next.js, Tailwind i MapLibre, a konta i zadania na żywo w Supabase.

```bash
npm install     # raz, na początku
npm run dev     # podgląd w trakcie pracy
npm run build   # gotowa wersja
npm test        # testy
npm run icons   # ikonki Phosphor do src/icons.ts
```

Bez ustawionego serwera dane siedzą w przeglądarce. Nie ma wtedy kont, znajomych z kontem ani grup.

### Serwer (Supabase)

1. Załóż darmowy projekt na supabase.com.
2. SQL Editor: wklej i uruchom po kolei pliki z `supabase/migrations`, każdy tylko raz.
3. Authentication, Sign In / Providers, Email: włącz „Confirm email”. Wbudowana poczta wysyła tylko do osób z zespołu i najwyżej 2 wiadomości na godzinę, więc bez własnej poczty (SMTP) inni założą konto tylko przez Google.
4. Connect: skopiuj adres projektu i klucz „publishable” do `.env.local`, potem uruchom stronę ponownie:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://<projekt>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<klucz publishable>
   ```

5. Logowanie przez Google (można pominąć): w Google Auth Platform zrób klienta „Web application” z adresem zwrotnym `https://<projekt>.supabase.co/auth/v1/callback`, wklej jego Client ID i Secret w Supabase (Authentication, Sign In / Providers, Google), a w Authentication, URL Configuration dopisz adres strony do Redirect URLs, np. `http://localhost:3210/**`. Pierwsze wejście przez Google wyłącza hasło konta z tym samym e-mailem, bo bez potwierdzania e-maila mógł je ustawić ktoś obcy.

### Gdzie co jest

- `src/app`: ekrany.
- `src/MapView.tsx` i `src/mapStyle.ts`: mapa, pinezki i kolory.
- `src/logic.ts`: zasady zadań, list i relacji. To kopia z apki na iPhone'a (`fucha-ios`), więc zmianę zasad wprowadzaj w obu miejscach. Tylko tutaj są pola serwera, grupy, sklepy połączone z zadaniem na mapie, poziomy relacji, historia i nazwy znajomych, a tylko na iPhonie przypomnienia.
- `src/lang.ts` wybiera język, a `src/en.ts` ma angielskie teksty. W kodzie pisz `tr('Polski tekst')` i dodaj tłumaczenie w `src/en.ts`. Bez niego strona się nie zbuduje.
- `src/cloud.ts` łączy się z serwerem, a `src/sync.ts` zamienia dane.
- `src/LinkTask.tsx`: zadanie z linku `/link?k=…` dla osoby bez konta. U innych otworzy się dopiero, gdy strona jest w internecie.
- `src/db.test.ts`: sprawdza zasady dostępu do bazy.
- `src/Tour.tsx` i `public/tour`: samouczek i jego obrazki, osobne dla każdego języka.

## Skąd to wszystko

Mapa: [OpenStreetMap](https://www.openstreetmap.org/copyright), [OpenMapTiles](https://www.openmaptiles.org/) i [OpenFreeMap](https://openfreemap.org). Ikonki: [Phosphor](https://phosphoricons.com).

Twórcy: [P4W3XX](https://github.com/P4W3XX) i [iKlocus](https://www.tiktok.com/@iklocus)

To projekt fanowski. Nie jest związany z Rockstar Games ani Take-Two Interactive i nie zawiera plików z gry.
