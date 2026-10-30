import { useSyncExternalStore } from 'react';

// Nombre de panneaux (Sheet) ouverts. La barre d'onglets se cache tant qu'il est > 0.
let ouverts = 0;
const abonnes = new Set<() => void>();

function prevenir() {
  abonnes.forEach((f) => f());
}

export function panneauOuvert() {
  ouverts += 1;
  prevenir();
}

export function panneauFerme() {
  ouverts = Math.max(0, ouverts - 1);
  prevenir();
}

/** true quand au moins un panneau est ouvert. */
export function usePanneauOuvert() {
  return useSyncExternalStore(
    (f) => {
      abonnes.add(f);
      return () => abonnes.delete(f);
    },
    () => ouverts > 0,
  );
}
