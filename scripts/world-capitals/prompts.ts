/** Prompts and near-miss lists for world_capitals. All start unverified. */
import type { NearMissSet, Prompt } from '../../src/core/types';

export const NEAR_MISS_SETS: Record<string, NearMissSet> = {
  wcap_greenland: { message: "Greenland isn't an independent country.", answers: ['Nuuk', 'Godthåb'] },
  wcap_faroes: { message: "The Faroe Islands aren't an independent country.", answers: ['Tórshavn'] },
  wcap_falklands: { message: "The Falklands aren't an independent country.", answers: ['Stanley', 'Port Stanley'] },
  wcap_not_capital: {
    message: "That isn't a national capital.",
    answers: [
      'Longyearbyen', 'Tromsø', 'Murmansk', 'Saint Petersburg', 'St. Petersburg', 'Anchorage',
      'Auckland', 'Christchurch', 'Dunedin', 'Invercargill', 'Sydney', 'Melbourne', 'Hobart',
      'Ushuaia', 'Punta Arenas', 'Toronto', 'Vancouver', 'New York', 'Istanbul', 'Rio de Janeiro',
      'São Paulo', 'Lagos', 'Karachi', 'Almaty', 'Yangon', 'Rangoon', 'Zurich', 'Geneva',
      'Mumbai', 'Shanghai', 'Johannesburg', 'Casablanca',
    ],
  },
};

const base = {
  dataset: 'world_capitals',
  answerField: 'capital',
  attribute: 'lat',
  filter: {},
  nearMissSets: ['wcap_greenland', 'wcap_faroes', 'wcap_falklands', 'wcap_not_capital'],
  format: { type: 'lat' as const },
  verified: false,
};

export function worldCapitalPrompts(validAnswers: number): Prompt[] {
  return [
    {
      id: 'wcap-north',
      text: 'Name a national capital as far north as you can.',
      rules: '[UN members, Vatican City, Palestine; any official capital]',
      direction: 'max',
      expectedRecord: 'Reykjavík',
      validAnswers,
      ...base,
    },
    {
      id: 'wcap-south',
      text: 'Name a national capital as far south as you can.',
      rules: '[UN members, Vatican City, Palestine; any official capital]',
      direction: 'min',
      expectedRecord: 'Wellington',
      validAnswers,
      ...base,
    },
  ];
}
