import assert from 'node:assert/strict';
import test from 'node:test';
import { getStepIngredientSections } from '../utils/recipeStepIngredients.ts';

const itemsFor = (step, sections, title = null) =>
    getStepIngredientSections(step, sections, title).flatMap((section) => section.items);

const cookieIngredients = [{ title: null, items: [
    '100 g unsalted butter (or vegan butter)',
    '150 g brown sugar',
    '1 egg (or half a ripe banana for vegan)',
    '1 tsp vanilla extract',
    '200 g all-purpose flour',
    'pinch of salt',
    '1 tsp baking soda',
    '100 g chocolate chips (or chopped vegan chocolate)',
    'extra chocolate chips for decoration',
] }];

test('repeats the original quantities and alternatives beside the ingredients named in a step', () => {
    assert.deepEqual(itemsFor('Mix the butter and brown sugar until creamy.', cookieIngredients), [
        '100 g unsalted butter (or vegan butter)', '150 g brown sugar',
    ]);
    assert.deepEqual(itemsFor('Add flour, salt, and baking soda.', cookieIngredients), [
        '200 g all-purpose flour', 'pinch of salt', '1 tsp baking soda',
    ]);
});

test('keeps unquantified decoration separate from the measured chocolate in the dough', () => {
    assert.deepEqual(itemsFor('Fold in the chocolate chips.', cookieIngredients), [
        '100 g chocolate chips (or chopped vegan chocolate)',
    ]);
    assert.deepEqual(itemsFor('Press extra chocolate chips on top for decoration.', cookieIngredients), [
        'extra chocolate chips for decoration',
    ]);
});

test('handles Dutch plurals, accents, compounds and preparation notes', () => {
    const sections = [{ title: null, items: [
        '1-2 uien, fijngehakt', '2 eieren', '2–3 teentjes knoflook, fijngehakt',
        '250 g paddenstoelen, in plakjes', '1 tl vanille-extract',
    ] }];
    assert.deepEqual(itemsFor('Meng ui, ei, knoflook, paddenstoelen en vanille-extract.', sections), sections[0].items);
    assert.deepEqual(itemsFor('Voeg de uien en eieren toe.', sections), sections[0].items.slice(0, 2));
});

test('does not match ingredient substrings in unrelated words or cooking equipment', () => {
    const sections = [{ title: null, items: ['1 tsp salt', '2 tbsp oil', '1 ei', '2 tbsp rice'] }];
    assert.deepEqual(itemsFor('Boil in a salted pan and prepare a serving tray.', sections), []);
    assert.deepEqual(itemsFor('Preheat the oven to 180°C.', sections), []);
    assert.deepEqual(itemsFor('Place on a baking sheet lined with parchment paper.', cookieIngredients), []);
    assert.deepEqual(itemsFor('Bake until golden brown.', cookieIngredients), []);
    assert.deepEqual(itemsFor('Let cool on the baking sheet.', cookieIngredients), []);
});

test('keeps fractions, ranges, units, linked recipes and divided amounts verbatim', () => {
    const sections = [{ title: null, items: [
        '½ tsp black pepper', '150–170 ml water, divided', '2 tbsp lime mayo (/recipes/lime_mayo)',
    ] }];
    assert.deepEqual(itemsFor('Add 50 ml water and black pepper, then serve with lime mayo.', sections), sections[0].items);
});

test('selects all quantities for an explicitly named ingredient group in either language', () => {
    const sections = [
        { title: 'hoisin_sauce', items: ['60 ml soy sauce', '2 tbsp peanut butter', '1/8 tsp black pepper'] },
        { title: 'other', items: ['800 g mushrooms'] },
    ];
    assert.deepEqual(itemsFor('Mix all the hoisin sauce ingredients until smooth.', sections), sections[0].items);
    assert.deepEqual(itemsFor('Meng alle ingrediënten voor de hoisinsaus.', sections), sections[0].items);
});

test('uses the instruction section to distinguish repeated ingredients', () => {
    const sections = [
        { title: 'dough', items: ['375 g flour', '170 ml water', 'pinch of salt'] },
        { title: 'filling', items: ['125 g mushrooms', '100 ml water', '1 tsp salt'] },
    ];
    assert.deepEqual(itemsFor('Mix flour, water and salt.', sections, 'Wrappers'), sections[0].items);
    assert.deepEqual(itemsFor('Mix water and salt.', sections, 'Vulling'), sections[1].items.slice(1));
});

test('uses named ingredients to resolve duplicated quantities in flat instructions', () => {
    const sections = [
        { title: 'dough', items: ['375 g flour', '170 ml water'] },
        { title: 'filling', items: ['125 g mushrooms', '100 ml water'] },
    ];
    assert.deepEqual(itemsFor('Mix flour and water.', sections), sections[0].items);
    assert.deepEqual(itemsFor('Mix mushrooms and water.', sections), sections[1].items);
    assert.deepEqual(itemsFor('Add water.', sections), []);
});

test('prefers a named compound ingredient over a less specific ingredient', () => {
    const sections = [{ title: null, items: ['2 garlic cloves', '70 g garlic chives', '2 tbsp soy sauce', '1 tbsp sesame oil'] }];
    assert.deepEqual(itemsFor('Add garlic chives and soy sauce.', sections), ['70 g garlic chives', '2 tbsp soy sauce']);
    assert.deepEqual(itemsFor('Add garlic.', sections), ['2 garlic cloves']);
});

test('distinguishes cloves used as a spice from garlic quantities', () => {
    const sections = [{ title: null, items: ['3 garlic cloves, chopped', '4 cloves'] }];
    assert.deepEqual(itemsFor('Fry the cloves.', sections), ['4 cloves']);
    assert.deepEqual(itemsFor('Add the garlic.', sections), ['3 garlic cloves, chopped']);
});

test('does not treat a preparation verb as a request for a meat substitute', () => {
    const sections = [{ title: null, items: ['250 g Beyond Mince', '125 g mushrooms, minced'] }];
    assert.deepEqual(itemsFor('Mince the mushrooms.', sections), ['125 g mushrooms, minced']);
    assert.deepEqual(itemsFor('Combine Beyond Mince and mushrooms.', sections), sections[0].items);
});

test('does not suggest dough or filling water as the amount for a pot of cooking water', () => {
    const sections = [{ title: 'filling', items: ['150 ml water'] }];
    assert.deepEqual(itemsFor('Cook in boiling water for 7 minutes.', sections, 'Filling'), []);
    assert.deepEqual(itemsFor('Kook in kokend water.', sections, 'Filling'), []);
    assert.deepEqual(itemsFor('Cover with water and bring to a boil.', sections), []);
    assert.deepEqual(itemsFor('Add the water to the filling.', sections, 'Filling'), ['150 ml water']);
});

test('preserves source sections and never mutates recipe data', () => {
    const sections = [{ title: 'cake', items: ['200 g flour', '100 g butter'] }];
    const before = structuredClone(sections);
    assert.deepEqual(getStepIngredientSections('Mix the flour.', sections), [{ title: 'cake', items: ['200 g flour'] }]);
    assert.deepEqual(sections, before);
    assert.deepEqual(getStepIngredientSections('Mix everything.', []), []);
});
