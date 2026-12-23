import { useRouter } from 'next/navigation'
import type { LngLat, Task } from './logic'

export const url = (path: string, params: Record<string, string | false | null | undefined> = {}) => {
  const query = new URLSearchParams(Object.entries(params).filter((entry): entry is [string, string] => !!entry[1])).toString()
  return query ? `${path}?${query}` : path
}
/** Zmienia adres tej samej strony od razu, bez pytania serwera. */
export const setParams = (change: Record<string, string | undefined>) =>
  window.history.replaceState(null, '', url(window.location.pathname, { ...Object.fromEntries(new URLSearchParams(window.location.search)), ...change }))

export const taskUrl = (id: string) => url('/task', { id })
export const pastUrl = (id: string) => url('/history', { id })
export const editUrl = (task: Task) => url('/add', { id: task.id, place: !task.at && 'no' })

/** „21.01,52.22” z adresu, a wszystko inne na undefined. */
export function parseAt(text: string | null): LngLat | undefined {
  const [lng, lat, ...more] = (text ?? '').split(',').map((part) => (part.trim() ? Number(part) : NaN))
  return !more.length && Math.abs(lng) <= 180 && Math.abs(lat) <= 85 ? [lng, lat] : undefined
}

export function useNav() {
  const { push, replace, back } = useRouter()
  return {
    replace,
    /** Ten sam adres drugi raz w historii sprawiłby, że „wstecz” wraca do tego samego panelu. */
    push: (to: string) => { if (to !== window.location.pathname + window.location.search) push(to) },
    /** Zamyka panel. Gdy ktoś wszedł prosto z linku, nie ma do czego wracać, więc pokazuje mapę. */
    back: () => {
      const { navigation } = window as { navigation?: { canGoBack: boolean } } // nowsze przeglądarki wiedzą, czy poprzednia strona też jest nasza
      if (navigation ? navigation.canGoBack : window.history.length > 1) back()
      else replace('/')
    },
  }
}
