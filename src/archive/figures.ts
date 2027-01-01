export interface DraFigures {
  readonly health: number;
  readonly healthBase: number;
  readonly total: number | undefined;
}

export interface Pit5Figures {
  readonly cost: number;
  readonly inc: number;
  readonly rev: number;
  readonly soc: number;
}

export type Figures = DraFigures | Pit5Figures;

export const checkIsDraFigures = (figures: Figures): figures is DraFigures =>
  'healthBase' in figures;
