/**
 * Images des bâtiments, héros, troupes et familiers, servies depuis `public/elements/<id>.webp`.
 * Elles sont ajoutées une par une par le porteur du projet : seul un identifiant listé ici est
 * affiché, pour ne jamais demander une image absente.
 */
export const IMAGES_ELEMENTS: ReadonlySet<string> = new Set<string>([
  "air_defense",
  "air_sweeper",
  "archer_queen",
  "archer_tower",
  "army_camp",
  "barbarian_king",
  "barracks",
  "bomb_tower",
  "builders_hut",
  "cannon",
  "clan_castle",
  "dark_barracks",
  "dark_elixir_drill",
  "dark_elixir_storage",
  "dark_spell_factory",
  "dragon_duke",
  "eagle_artillery",
  "elixir_collector",
  "elixir_storage",
  "giga_bomb",
  "gold_mine",
  "gold_storage",
  "grand_warden",
  "hidden_tesla",
  "inferno_tower",
  "laboratory",
  "minion_prince",
  "monolith",
  "mortar",
  "royal_champion",
  "scattershot",
  "siege_workshop",
  "spell_factory",
  "wall",
  "wizard_tower",
  "x_bow",
]);

export function imageElement(id: string): string | null {
  return IMAGES_ELEMENTS.has(id) ? `/elements/${id}.webp` : null;
}
