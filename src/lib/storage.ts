import {useEffect, useState} from 'react';
import {newTeam, type Team} from './team';

const KEY = 'champions-teambuilder:teams';

function load(): Team[] {
  try {
    const raw = localStorage.getItem(KEY);
    const teams = raw ? (JSON.parse(raw) as Team[]) : [];
    if (Array.isArray(teams) && teams.length) return teams;
  } catch {
    /* datos corruptos o almacenamiento no disponible */
  }
  return [newTeam('Mi primer equipo')];
}

/** Equipos guardados en el navegador (localStorage) */
export function useTeams() {
  const [teams, setTeams] = useState<Team[]>(load);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(teams));
    } catch {
      /* sin espacio o modo privado */
    }
  }, [teams]);
  return [teams, setTeams] as const;
}
