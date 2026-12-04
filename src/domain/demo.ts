import { addDays, todayISO } from './dates';
import type { Movie, Session } from './types';

/** Dados fictícios só para você ver o app funcionando. Nada aqui é real. */
export const DEMO_MOVIES: Movie[] = [
  { title: 'Filme de Estreia (exemplo)', synopsis: 'Grande estreia de exemplo, com alta expectativa de público.', genres: ['Ação', 'Aventura'], rating: '12', premiere: true, hype: 0.9 },
  { title: 'Comédia Familiar (exemplo)', synopsis: 'Comédia leve para toda a família.', genres: ['Comédia', 'Família'], rating: 'L', premiere: false, hype: 0.5 },
  { title: 'Drama Premiado (exemplo)', synopsis: 'Drama aclamado pela crítica, público mais seleto.', genres: ['Drama'], rating: '14', premiere: false, hype: 0.35 },
  { title: 'Terror da Semana (exemplo)', synopsis: 'Suspense sobrenatural para a noite.', genres: ['Terror', 'Suspense'], rating: '16', premiere: false, hype: 0.45 },
];

export function demoSessions(today = todayISO()): Session[] {
  const out: Session[] = [];
  const plan: [string, string, string, number, number, number][] = [
    // time, movie, room, capacity, sold, duration
    ['14:00', DEMO_MOVIES[1].title, 'Sala 2', 120, 30, 100],
    ['16:30', DEMO_MOVIES[0].title, 'Sala 1', 220, 120, 140],
    ['16:40', DEMO_MOVIES[1].title, 'Sala 2', 120, 70, 100],
    ['19:00', DEMO_MOVIES[0].title, 'Sala 1', 220, 190, 140],
    ['19:10', DEMO_MOVIES[3].title, 'Sala 3', 100, 60, 105],
    ['19:15', DEMO_MOVIES[2].title, 'Sala 4', 80, 20, 120],
    ['21:45', DEMO_MOVIES[0].title, 'Sala 1', 220, 150, 140],
  ];
  for (let d = 0; d < 7; d++) {
    const date = addDays(today, d);
    plan.forEach(([time, movie, room, capacity, sold, durationMin], i) => {
      out.push({
        id: `demo-${date}-${i}`,
        date,
        time,
        movie,
        room,
        capacity,
        sold: d === 0 ? sold : Math.round(sold * Math.max(0.3, 1 - d * 0.12)),
        durationMin,
      });
    });
  }
  return out;
}
