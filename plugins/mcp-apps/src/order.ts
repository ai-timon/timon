/** Which connectors a view of the space shows, and in what order. */
import type { AppView } from '@timon/system';

/** Connected connectors first, then the catalogue's order (by name), inside each category. */
export function connectorsInOrder(views: readonly AppView[]): AppView[] {
  return [...views].sort((a, b) => Number(b.state.connected) - Number(a.state.connected));
}

/**
 * The cards of one view. The home lists what is left to connect (the connected
 * ones head the page), a category lists all of it, and the view of what is
 * connected is the space's own list.
 */
export function sectionViews(apps: readonly AppView[], view: { category?: AppView['category']; inSpace: boolean }): AppView[] {
  if (view.category) return connectorsInOrder(apps.filter((app) => app.category === view.category));
  return view.inSpace ? apps.filter((app) => !app.state.connected) : connectorsInOrder(apps);
}
