/**
 * The only place that imports /data. Works in the browser (Vite) and in Node scripts (tsx).
 * To add a dataset: drop the JSON in /data/datasets and add one line to DATASETS.
 */
import type { Dataset, PromptBank, Schedule } from '../core/types';
import usStates from '../../data/datasets/us_states.json';
import elements from '../../data/datasets/elements.json';
import usPresidents from '../../data/datasets/us_presidents.json';
import worldCapitals from '../../data/datasets/world_capitals.json';
import countries from '../../data/datasets/countries.json';
import promptBank from '../../data/prompts.json';
import schedule from '../../data/schedule.json';

export const DATASETS: Record<string, Dataset> = Object.fromEntries(
  ([usStates, elements, usPresidents, worldCapitals, countries] as Dataset[]).map((d) => [d.id, d]),
);

export const BANK = promptBank as PromptBank;

export const SCHEDULE = schedule as Schedule;
