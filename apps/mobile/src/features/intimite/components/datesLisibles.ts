/** « entre le 3 et le 9 janvier », ou les deux mois s'ils diffèrent. */
export function fourchette({ debut, fin }: { debut: string; fin: string }): string {
  const lire = (jour: string, options: Intl.DateTimeFormatOptions) =>
    new Date(`${jour}T12:00:00Z`).toLocaleDateString('fr-FR', options);
  const complet = { day: 'numeric', month: 'long' } as const;
  const memeMois = debut.slice(0, 7) === fin.slice(0, 7);
  return `entre le ${lire(debut, memeMois ? { day: 'numeric' } : complet)} et le ${lire(fin, complet)}`;
}

/** « 3 janv. » */
export function jourCourt(jour: string): string {
  return new Date(`${jour}T12:00:00Z`).toLocaleDateString('fr-FR', {
    day: 'numeric',
    month: 'short',
  });
}

/** « 17 – 23 déc. » : tient sur une ligne à côté d'un nom de phase. */
export function periodeCourte({
  debut,
  fin,
}: {
  debut: string;
  fin: string;
}): string {
  if (debut === fin) return jourCourt(debut);
  const memeMois = debut.slice(0, 7) === fin.slice(0, 7);
  const depart = memeMois ? String(Number(debut.slice(8))) : jourCourt(debut);
  return `${depart} – ${jourCourt(fin)}`;
}

export function periode({ debut, fin }: { debut: string; fin: string }): string {
  return debut === fin
    ? `Le ${jourCourt(debut)}`
    : `Du ${jourCourt(debut)} au ${jourCourt(fin)}`;
}
