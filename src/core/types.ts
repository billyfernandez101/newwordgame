/** Shapes of the static JSON in /data. These mirror the files exactly; nothing here renames fields. */

export type Value = number | string;

export interface Entity {
  key: string;
  names: Record<string, string>;
  aliases: Record<string, string[]>;
  values: Record<string, Value>;
  tags: string[];
  /** Presidents only: used by `sharedSurnames` to open the chooser. */
  surname?: string;
  /** Presidents only: used by the `ageDays` format. */
  birth?: string;
  firstInauguration?: string;
}

export interface Dataset {
  id: string;
  source?: string;
  fields: Record<string, string>;
  attributes?: Record<string, string>;
  tagsInfo?: Record<string, string>;
  sharedSurnames?: string[];
  entities: Entity[];
}

export interface Filter {
  includeTags?: string[];
  excludeTags?: string[];
}

export type FormatType = 'lat' | 'lon' | 'date' | 'number' | 'ageDays';

export interface Format {
  type: FormatType;
  prefix?: string;
  unit?: string;
}

export type Direction = 'max' | 'min';

export interface Prompt {
  id: string;
  text: string;
  rules: string;
  rulesDetail?: string;
  dataset: string;
  answerField: string;
  attribute: string;
  direction: Direction;
  filter: Filter;
  excludedMessage?: string;
  nearMissSets: string[];
  format: Format;
  expectedRecord: string;
  validAnswers: number;
  verified: boolean;
  /** Retired prompts stay in the bank (past games still show them) but are never scheduled again. */
  retired?: boolean;
}

export interface NearMissSet {
  message: string;
  answers: string[];
}

export interface PromptBank {
  nearMissSets: Record<string, NearMissSet>;
  prompts: Prompt[];
}

/** `{ "2026-12-04": ["id", ...] }` */
export type Schedule = Record<string, string[]>;
