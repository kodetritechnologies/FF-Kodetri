/**
 * Places in the website where a menu can appear. A theme can show one menu per location.
 * (The public website renderer will read menus by these ids.)
 */
export const MENU_LOCATIONS = [
  { id: "header-menu", name: "Header Menu", type: "header" },
  { id: "footer-menu", name: "Footer Menu", type: "footer" },
  { id: "footer-destinations", name: "Footer Destinations", type: "footer" },
  { id: "mobile-menu", name: "Mobile Menu", type: "mobile" },
  { id: "sidebar-menu", name: "Sidebar Menu", type: "sidebar" },
] as const;

export function menuLocation(id: string) {
  return MENU_LOCATIONS.find((location) => location.id === id);
}

export const MAX_MENU_DEPTH = 5;
