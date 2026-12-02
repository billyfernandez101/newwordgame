/** Prompts and near-miss list for the countries dataset. All start unverified. */
import type { NearMissSet, Prompt } from '../../src/core/types';

export const COUNTRY_NEAR_MISS_SETS: Record<string, NearMissSet> = {
  not_un_member: {
    message: 'Only UN member states count.',
    answers: [
      'Vatican City', 'Vatican', 'Holy See', 'Palestine', 'State of Palestine', 'Taiwan', 'Kosovo',
      'Western Sahara', 'Greenland', 'Puerto Rico', 'Hong Kong', 'Macau', 'Macao', 'Gibraltar',
      'Bermuda', 'Faroe Islands', 'Cook Islands', 'Niue', 'Scotland', 'England', 'Wales', 'Northern Ireland',
      'Somaliland', 'Northern Cyprus', 'Abkhazia', 'South Ossetia', 'Transnistria', 'Antarctica',
    ],
  },
};

const base = {
  dataset: 'countries',
  answerField: 'country',
  filter: {},
  nearMissSets: ['not_un_member'],
  verified: false,
};

export function countryPrompts(validAnswers: number): Prompt[] {
  return [
    {
      id: 'country-pop-big', text: 'Name a country with as many people as you can.',
      rules: '[UN members; UN estimate for July 2023]', attribute: 'pop2023', direction: 'max',
      format: { type: 'number', unit: 'people' }, expectedRecord: 'India', validAnswers, ...base,
    },
    {
      id: 'country-pop-small', text: 'Name a country with as few people as you can.',
      rules: '[UN members; UN estimate for July 2023]', attribute: 'pop2023', direction: 'min',
      format: { type: 'number', unit: 'people' }, expectedRecord: 'Tuvalu', validAnswers, ...base,
    },
    {
      id: 'country-area-small', text: 'Name a country with as little area as you can.',
      rules: '[UN members; total area]', attribute: 'areaKm2', direction: 'min',
      format: { type: 'number', unit: 'km²' }, expectedRecord: 'Monaco', validAnswers, ...base,
    },
  ];
}
