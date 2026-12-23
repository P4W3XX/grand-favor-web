# Grand Favor na stronie

Webowa wersja apki z `fucha-ios`: Next.js, Tailwind i MapLibre. Bez ustawionego serwera dane siedzą w przeglądarce, a z Supabase trzeba mieć konto i są znajomi oraz zadania na żywo.

```bash
npm run dev     # podgląd w trakcie pracy
npm run build   # gotowa wersja
npm test        # testy
npm run icons   # ikonki Phosphor do src/icons.ts
```

`src/logic.ts` i jego testy to kopia z `fucha-ios` (różnice: `Person` i `Task` mają pola serwera, poziomy relacji, historia i nazwy znajomych są tylko tutaj, a przypomnienia tylko na iPhonie). Zmianę zasad wprowadzaj w obu miejscach.

## Serwer (Supabase)

1. Załóż darmowy projekt na supabase.com.
2. SQL Editor: wklej i uruchom po kolei pliki z `supabase/migrations`, każdy tylko raz.
3. Authentication, Sign In / Providers, Email: włącz „Confirm email”. Wbudowana poczta wysyła tylko do osób z zespołu i najwyżej 2 wiadomości na godzinę, więc bez własnej poczty (SMTP) inni założą konto tylko przez Google.
4. Connect: skopiuj adres projektu i klucz „publishable” do `.env.local`, potem uruchom stronę ponownie.
5. Logowanie przez Google (można pominąć): w Google Auth Platform zrób klienta „Web application” z adresem zwrotnym `https://<projekt>.supabase.co/auth/v1/callback`, wklej jego Client ID i Secret w Supabase (Authentication, Sign In / Providers, Google), a w Authentication, URL Configuration dopisz adres strony do Redirect URLs, np. `http://localhost:3210/**`. Pierwsze wejście przez Google wyłącza hasło konta z tym samym e-mailem, bo bez potwierdzania e-maila mógł je ustawić ktoś obcy.

Osoba bez konta dostaje link `/link?k=…` do jednego zadania (`src/LinkTask.tsx`). U innych otworzy się dopiero, gdy strona będzie w internecie.

`src/cloud.ts` łączy się z serwerem, `src/sync.ts` zamienia dane, a zasady dostępu sprawdza `src/db.test.ts`.
