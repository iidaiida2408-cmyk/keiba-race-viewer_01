// Shared types between frontend and backend

export interface RaceInfo {
  raceId: string;
  raceName: string;
  raceNumber: number;
  venue: string;
  date: string;
  startTime: string;
  distance: string;
  surface: string;
  direction: string;
  weather: string;
  trackCondition: string;
  grade: string;
  details: string;
}

export interface Horse {
  wakuNumber: number;
  horseNumber: number;
  horseName: string;
  horseId: string;
  sex: string;
  age: number;
  weight: string;
  jockey: string;
  jockeyId: string;
  trainer: string;
  trainerId: string;
  horseWeight: string;
  odds: string;
  popularity: string;
}

export interface RaceListItem {
  raceId: string;
  raceNumber: number;
  raceName: string;
  startTime: string;
  distance: string;
  surface: string;
  numHorses: string;
}

export interface KaisaiInfo {
  kaisaiName: string;
  venueCode: string;
  venueName: string;
  races: RaceListItem[];
}
