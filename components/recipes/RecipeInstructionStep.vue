<script setup lang="ts">
import { computed } from 'vue'
import type { RecipeIngredientSection, RecipeLang } from '~/types/recipe'
import { formatIngredientSectionTitle, parseRecipeIngredient } from '~/utils/recipe'
import { getStepIngredientSections } from '~/utils/recipeStepIngredients'

const props = defineProps<{
    step: string
    ingredientSections: RecipeIngredientSection[]
    sectionTitle: string | null
    language: RecipeLang
}>()

const amountsLabel = computed(() => props.language === 'nl'
    ? 'Uit de ingrediëntenlijst'
    : 'From the ingredient list')

const renderSections = (sections: RecipeIngredientSection[]) => sections.map((section) => ({
    title: formatIngredientSectionTitle(section.title),
    items: section.items.map((item) => parseRecipeIngredient(item, props.language)),
}))

const matchingSections = computed(() => renderSections(
    getStepIngredientSections(props.step, props.ingredientSections, props.sectionTitle)
))
</script>

<template>
    <div class="recipe-step">
        <p>{{ step }}</p>
        <div v-if="matchingSections.length" class="recipe-step-amounts" role="group" :aria-label="amountsLabel">
            <div v-for="(section, sectionIndex) in matchingSections" :key="sectionIndex" class="recipe-step-ingredient-group">
                <span v-if="section.title && ingredientSections.length > 1" class="recipe-step-section">{{ section.title }}:</span>
                <ul class="recipe-step-ingredients">
                    <li v-for="(item, itemIndex) in section.items" :key="itemIndex">
                        <NuxtLink v-if="item.href" :to="item.href" class="sk-link">{{ item.text }}</NuxtLink>
                        <span v-else>{{ item.text }}</span>
                    </li>
                </ul>
            </div>
        </div>
    </div>
</template>

<style scoped>
.recipe-step-amounts {
    margin-top: 0.3rem;
    color: var(--sk-ink-soft);
    font-size: 0.8125rem;
    line-height: 1.5;
}

.recipe-step-ingredient-group {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.35rem;
    align-items: baseline;
}

.recipe-step-section {
    font-style: italic;
}

.recipe-step-ingredients {
    display: flex;
    flex-wrap: wrap;
    gap: 0 0.6rem;
    list-style: none;
    padding: 0;
    margin: 0;
}

.recipe-step-ingredients > li {
    max-width: 100%;
    overflow-wrap: anywhere;
}

.recipe-step-ingredients > li:not(:last-child)::after {
    content: '·';
    margin-left: 0.6rem;
}

.recipe-step-ingredients .sk-link {
    color: inherit;
}
</style>
