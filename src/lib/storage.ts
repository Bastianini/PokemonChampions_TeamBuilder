import {useEffect, useState} from 'react';
import {DEFAULT_CHECKLIST, type Checklist} from './checks';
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

const CHECKLIST_KEY = 'champions-teambuilder:checklist';

/** Lista de comprobaciones del resumen (común a todos los equipos) */
export function useChecklist() {
  const [list, setList] = useState<Checklist>(() => {
    try {
      const raw = localStorage.getItem(CHECKLIST_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Checklist;
        if (Array.isArray(parsed.rules)) return {rules: parsed.rules, hiddenBuiltins: parsed.hiddenBuiltins ?? []};
      }
    } catch {
      /* ignorar */
    }
    return DEFAULT_CHECKLIST;
  });
  useEffect(() => {
    try {
      localStorage.setItem(CHECKLIST_KEY, JSON.stringify(list));
    } catch {
      /* ignorar */
    }
  }, [list]);
  return [list, setList] as const;
}
