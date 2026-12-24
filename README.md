<img src="docs/ikona.webp" width="112" alt="App icon: a pink pin with a heart on a night map">

**English** · [Polski](README.pl.md)

# Grand Favor

**Everyday errands, played like missions in Leonida.** Mom asks for flowers, Lucia wants dinner by the beach, and the crew is planning a barbecue. Every favor gets a pin on a real map, with a look inspired by GTA 6.

**[Open the app: grand-favor-web.vercel.app](https://grand-favor-web.vercel.app/)**

![Night map of Miami in 3D with task pins](docs/en/noc-3d.webp)

The pictures show Miami because Vice City is based on it. The app runs on a map of the whole world though, so you can get a mission in your own town too.

## What it does

### A map full of missions

![Map of Miami by day with task pins](docs/en/mapa.webp)

- A pink pin is high priority, a black one is a regular task, and a yellow dot means something new.
- A heart on a pin means someone close to you will appreciate it.
- The map has a 3D view, and it changes colors at night, which means in dark mode.
- Zoom in to see shops and other places. Tap one to add a task there.
- Directions open in Google Maps or Apple Maps.

### One task, several shops

![The “Beach barbecue” task connected to three shops on the map](docs/en/sklepy.webp)

The big pin is the main task, and the dots lead to its shops. Each shop shows how much you already have, and once you have everything, its cart turns into a check mark. The list on the task card is split the same way.

A task can also be a simple one, or have a goal to reach, like saving up for a convertible.

### A crew of up to 5

![The “Leonida Crew” group with its shared tasks and people](docs/en/grupa.webp)

Start a group and invite your friends. Anyone can add, edit and finish shared tasks, and everyone else sees it right away.

### Trust is earned with favors

![Lucia’s profile at the highest relationship level](docs/en/profil.webp)

Tasks for your family and your partner earn hearts. The more hearts, the higher the relationship level:

| Hearts | Level |
| --- | --- |
| 0 | Warming up |
| 3 | Good terms |
| 10 | Close |
| 25 | Full trust |

You add friends by username, and they have to accept first. Someone without an account gets a link to a single task.

### Mission history

![History of finished tasks with check marks on the map](docs/en/historia.webp)

Finished tasks stay on the list and on the map.

### On your phone

<p>
  <img src="docs/en/telefon-mapa.webp" width="24%" alt="Night map on a phone">
  <img src="docs/en/telefon-zadanie.webp" width="24%" alt="The “Buy flowers” task card with the note “Mom will appreciate it”">
  <img src="docs/en/telefon-sklepy.webp" width="24%" alt="A task split into shops on a phone">
  <img src="docs/en/telefon-lista.webp" width="24%" alt="Task list on a phone">
</p>

### In English and Polish

The app picks your browser’s language, and shows English if that is neither Polish nor English. You can change it on the start screen or in your profile, under “Settings”.

## Coming soon: iOS and Android

An app for iPhone and Android is on its way. It will do everything the web version does, plus a few things a website can’t:

- **Notifications:** someone gives you a task or finishes one, and your phone tells you, even when the app is closed.
- **Nearby reminders:** you walk past a shop from your list, and your phone reminds you what to buy there.
- **Timed reminders:** pick a day and time, and the mission will call you.
- **Haptics:** a short buzz when you check something off or finish a task.

Until then, the web version also works in your phone’s browser.

## Your first mission

1. Create an account and pick a character or your initials. The tutorial shows you the rest in 7 steps.
2. In “Friends”, add someone by username or start a group.
3. Press the plus, type a title and tap the map.
4. Do your part and click “Done”.

## Support the project

Grand Favor is free, with no ads and no paid features. If you find it useful, you can buy us a coffee: **[buymeacoffee.com/pawexx](https://buymeacoffee.com/pawexx)**.

## Run it yourself

You need Node.js. The site is built with Next.js, Tailwind and MapLibre, with accounts and live tasks in Supabase.

```bash
npm install     # once, at the start
npm run dev     # preview while you work
npm run build   # production build
npm test        # tests
npm run icons   # Phosphor icons into src/icons.ts
```

Without a server, everything is kept in the browser. There are no accounts, no friends with accounts and no groups then.

### Server (Supabase)

1. Create a free project at supabase.com.
2. SQL Editor: paste and run the files from `supabase/migrations` in order, each one only once.
3. Authentication, Sign In / Providers, Email: turn on “Confirm email”. The built-in mail only reaches people on your team and sends at most 2 messages an hour, so without your own mail server (SMTP) everyone else can only sign up with Google.
4. Connect: copy the project URL and the “publishable” key into `.env.local`, then restart the site:

   ```bash
   NEXT_PUBLIC_SUPABASE_URL=https://<project>.supabase.co
   NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable key>
   ```

5. Google sign-in (optional): in Google Auth Platform create a “Web application” client with the redirect address `https://<project>.supabase.co/auth/v1/callback`, and paste its Client ID and Secret into Supabase (Authentication, Sign In / Providers, Google). Then add your site’s address to Redirect URLs in Authentication, URL Configuration, for example `http://localhost:3210/**`. The first Google sign-in turns off the password of an account with the same email, because without email confirmation a stranger could have set it.

### Where things are

- `src/app`: screens.
- `src/MapView.tsx` and `src/mapStyle.ts`: the map, pins and colors.
- `src/logic.ts`: rules for tasks, lists and relationships. It is a copy from the iPhone app (`fucha-ios`), so change the rules in both places. Server fields, groups, shops connected to their task on the map, relationship levels, history and names for friends exist only here, and reminders only on the iPhone.
- `src/lang.ts` picks the language, and `src/en.ts` holds the English texts. Polish is the source: write `tr('Polski tekst')` in the code and add the translation to `src/en.ts`. The site won’t build without it.
- `src/cloud.ts` talks to the server, and `src/sync.ts` converts the data.
- `src/LinkTask.tsx`: a task opened from a `/link?k=…` link by someone without an account. Other people can open it only once the site is online.
- `src/db.test.ts`: checks the database access rules.
- `src/Tour.tsx` and `public/tour`: the tutorial and its pictures, separate for each language.

## Credits

Map: [OpenStreetMap](https://www.openstreetmap.org/copyright), [OpenMapTiles](https://www.openmaptiles.org/) and [OpenFreeMap](https://openfreemap.org). Icons: [Phosphor](https://phosphoricons.com).

Creators: [P4W3XX](https://github.com/P4W3XX) and [iKlocus](https://www.tiktok.com/@iklocus)

This is a fan project. It is not affiliated with Rockstar Games or Take-Two Interactive and contains no files from the game.
