import type { RecipeIngredientSection } from '../types/recipe';

const ignoredWords = new Set(`
	a an the of for to or and with about approximately approx extra optional fresh dried dry
	chopped finely roughly minced grated sliced diced crushed ground whole large medium small
	unsalted salted softened melted ripe natural light dark plain all purpose cut into pieces
	g kg mg ml l gram grams kilogram kilograms milliliter milliliters litre litres liter liters
	tbsp tablespoon tablespoons tsp teaspoon teaspoons cup cups oz ounce ounces lb pound pounds
	clove cloves pinch handful can cans tin tins packet packets bunch bunches stick sticks
	een de het van voor of en met ongeveer circa extra optioneel vers verse gedroogd gedroogde
	fijn fijngehakt fijngehakte grof grofgehakt grofgehakte gehakt gehakte geraspt geraspte
	gesneden gemalen heel hele groot grote middelgrote klein kleine ongezouten gezouten
	zacht zachte gesmolten rijp rijpe natuurlijk natuurlijke licht lichte donker donkere
	el eetlepel eetlepels tl theelepel theelepels kop kopje kopjes gram kilo liter milliliter
	teentje teentjes teen tenen snuf snufje handje blik blikken bos bosje zakje plakjes stukjes
`.split(/\s+/).filter(Boolean));

const wordAliases: Record<string, string> = {
	eggs: 'egg', eieren: 'ei', uien: 'ui', onions: 'onion', cloves: 'clove',
	tomatoes: 'tomato', potatoes: 'potato', leaves: 'leaf', halves: 'half',
	noedels: 'noedel', bladeren: 'blad', citroenen: 'citroen', limoenen: 'limoen',
	paddenstoelen: 'paddenstoel', champignons: 'champignon', wortelen: 'wortel',
};

function normalize(value: string) {
	return value.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
		.replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

function singular(word: string) {
	return wordAliases[word] ?? (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')
		? word.slice(0, -1)
		: word);
}

function words(value: string) {
	return normalize(value).split(' ').filter(Boolean).map(singular);
}

function ingredientWords(item: string) {
	const name = item.replace(/\([^)]*\)/g, '').split(/[,;:]|\s+(?:for|voor|or)\s+/i)[0] ?? '';
	const tokens = normalize(name).split(' ');
	const result = [...new Set(tokens.filter((word) =>
		word && !/\p{N}/u.test(word) && !ignoredWords.has(word)
	).map(singular))];
	// Cloves can be a spice as well as a unit for garlic.
	return result.length ? result : tokens.some((word) => /^cloves?$/.test(word)) ? ['clove'] : [];
}

function sectionKey(title: string) {
	return normalize(title).replace(/\b(?:for|the|voor|de|het)\b/g, '')
		.replace(/sauce/g, 'saus').replace(/dough|wrappers/g, 'deeg').replace(/filling/g, 'vulling')
		.replace(/\s/g, '');
}

/** Return existing ingredient lines as references, never inferred step quantities. */
export function getStepIngredientSections(
	step: string,
	sections: RecipeIngredientSection[],
	instructionTitle: string | null = null,
): RecipeIngredientSection[] {
	const stepWords = new Set(words(step));
	const stepKey = sectionKey(step);
	const titledSections = instructionTitle
		? sections.filter((section) => section.title && sectionKey(section.title) === sectionKey(instructionTitle))
		: [];
	const candidates = (titledSections.length ? titledSections : sections).flatMap((section) =>
		section.items.map((item) => ({ section, item, words: ingredientWords(item) }))
	);
	const wordCounts = new Map<string, number>();
	for (const candidate of candidates) {
		for (const word of candidate.words) {
			wordCounts.set(word, (wordCounts.get(word) ?? 0) + 1);
		}
	}
	const collective = /\b(?:all|ingredients|everything|alle|ingredienten|alles)\b/.test(normalize(step));
	const extraStep = /\b(?:extra|decoration|decoratie|garnish|garnishes|garnituur)\b/.test(normalize(step));
	const cookingWater = /\b(?:in boiling water|in kokend water|ruim water|pot of water|pan met water|cover with water)\b/.test(normalize(step));
	const matches = candidates.filter((candidate) => {
		const key = candidate.section.title ? sectionKey(candidate.section.title) : '';
		if (collective && key && stepKey.includes(key)) {
			return true;
		}
		if (/^extra\b/i.test(candidate.item) && !extraStep) {
			return false;
		}
		if (!candidate.words.length) {
			return false;
		}
		if (cookingWater && candidate.words.length === 1 && candidate.words[0] === 'water') {
			return false;
		}
		const fullMatch = candidate.words.every((word) => stepWords.has(word));
		const ingredientNoun = candidate.words.at(-1)!;
		// A bare "mince" can be a preparation verb, rather than a branded ingredient.
		const uniqueMatch = ingredientNoun !== 'mince'
			&& stepWords.has(ingredientNoun) && wordCounts.get(ingredientNoun) === 1;
		return fullMatch || uniqueMatch;
	});
	const identity = (candidate: typeof candidates[number]) => candidate.words.slice().sort().join(' ');
	const duplicateInOtherSection = (candidate: typeof candidates[number]) => candidates.some((other) =>
		other.section !== candidate.section && identity(other) === identity(candidate)
	);
	const sectionScores = new Map<RecipeIngredientSection, number>();
	for (const match of matches) {
		if (!duplicateInOtherSection(match)) {
			sectionScores.set(match.section, (sectionScores.get(match.section) ?? 0) + 1);
		}
	}
	const bestScore = Math.max(0, ...sectionScores.values());
	const bestSections = [...sectionScores].filter(([, score]) => score === bestScore).map(([section]) => section);

	return sections.flatMap((section) => {
		const items = matches.filter((match) => match.section === section)
			.filter((match) => !duplicateInOtherSection(match)
				|| (bestSections.length === 1 && bestSections[0] === section))
			.filter((match, _, all) => !extraStep || /^extra\b/i.test(match.item)
				|| !all.some((other) => /^extra\b/i.test(other.item) && identity(other) === identity(match)))
			.filter((match, _, all) => !all.some((other) =>
				other !== match && other.words.length > match.words.length
				&& match.words.every((word) => other.words.includes(word))
				&& other.words.every((word) => stepWords.has(word))
			))
			.map((match) => match.item);
		return items.length ? [{ title: section.title, items: [...new Set(items)] }] : [];
	});
}
