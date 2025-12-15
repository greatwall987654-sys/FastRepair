export enum Origin {
  PATIO = 'Patio',
  FINAL = 'Final',
}

export enum Destination {
  AOFF = 'AOFF',
  OFFLINE = 'Offline',
  FAST_REPAIR = 'Fast Repair',
}

export enum CarColor {
  SUN_GOLD_BLACK = 'Sun Gold Black',
  HAMILTON_WHITE = 'Hamilton White',
  NEBULA_GREY = 'Nebula Grey',
  AYERS_GREY = 'Ayers Grey',
  KU_GREY = 'KU Grey',
  ATLANTIS_BLUE = 'Atlantis Blue'
}

export interface ParkingSpot {
  id: number;
  isOccupied: boolean;
  vin: string;
  origin: Origin | null;
  destination: Destination | null;
  entryTime: number | null; // Timestamp in milliseconds
  observations?: string;
  carModel?: string;
  carColor?: CarColor | string;
  missingParts?: string;
}

export interface HistoryEntry extends Omit<ParkingSpot, 'isOccupied'> {
  exitTime: number;
}

export interface ParkingState {
  spots: ParkingSpot[];
}
