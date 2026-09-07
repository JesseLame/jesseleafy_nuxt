<script setup lang="ts">
import { computed, ref, watch, watchEffect } from 'vue'
import type { RecipeLang } from '~/composables/useRecipeLanguage'
import type { RecipeSummary } from '~/types/recipe'

const { language, setLanguage, supportedLanguages } = useRecipeLanguage()

const copyByLanguage: Record<RecipeLang, {
    title: string
    searchPlaceholder: string
    all: string
    noResults: string
    languageLabel: string
    recipeImageAlt: string
}> = {
    en: {
        title: 'All Recipes',
        searchPlaceholder: 'Search recipes...',
        all: 'All',
        noResults: 'No recipes found.',
        languageLabel: 'Language',
        recipeImageAlt: 'Recipe image'
    },
    nl: {
        title: 'Alle Recepten',
        searchPlaceholder: 'Zoek recepten...',
        all: 'Alles',
        noResults: 'Geen recepten gevonden.',
        languageLabel: 'Taal',
        recipeImageAlt: 'Afbeelding van recept'
    }
}

const copy = computed(() => copyByLanguage[language.value])

const { data: recipes } = await useAsyncData<RecipeSummary[]>(
    () => `recipeData-${language.value}`,
    () => $fetch('/api/recipes', { params: { lang: language.value } }),
    {
        watch: [language],
        default: () => [],
    }
)

const searchQuery = ref('')
const activeCategory = ref<string | null>(null)

const categories = computed(() => {
    const categoriesSet = new Set<string>()
    recipes.value.forEach((recipe) => {
        if (recipe.category) {
            categoriesSet.add(recipe.category)
        }
    })

    return Array.from(categoriesSet)
})

const filteredRecipes = computed(() => {
    const q = searchQuery.value.trim().toLowerCase()

    return recipes.value.filter((recipe) => {
        const matchesSearch =
            !q ||
            recipe.title?.toLowerCase().includes(q) ||
            recipe.description?.toLowerCase().includes(q) ||
            recipe.tags?.some((tag) => tag.toLowerCase().includes(q))

        const matchesCategory = !activeCategory.value || recipe.category === activeCategory.value

        return matchesSearch && matchesCategory
    })
})

watch(language, () => {
    activeCategory.value = null
})

watchEffect(() => {
    useSeoMeta({
        title: `Jesse's Leafy Feasts - ${copy.value.title}`,
        description:
            'Explore a collection of delicious plant-based recipes that celebrate fresh flavors and nourishing greens. Dive into seasonal delights and leafy goodness served with love.'
    })
})
</script>

<template>
    <div class="mx-auto max-w-6xl px-1 py-6 sm:py-10">
        <div class="mb-8 text-center">
            <span class="sk-tape mb-3 inline-block">the recipe book</span>
            <h1 class="sk-display text-5xl sm:text-6xl">
                <span class="sk-underline">{{ copy.title }}</span>
            </h1>
        </div>

        <div class="mb-5 flex items-center justify-center gap-2">
            <span class="sk-label">{{ copy.languageLabel }}:</span>
            <button v-for="option in supportedLanguages" :key="option.code" class="sk-chip"
                :class="{ 'sk-chip-active': language === option.code }" @click="setLanguage(option.code)">
                {{ option.label }}
            </button>
        </div>

        <!-- Search Box -->
        <div class="mx-auto mb-5 max-w-md">
            <input v-model="searchQuery" type="text" :placeholder="copy.searchPlaceholder" class="sk-input" />
        </div>

        <!-- Category Buttons -->
        <div class="mb-4 flex flex-wrap justify-center gap-2">
            <button class="sk-chip" :class="{ 'sk-chip-active': !activeCategory }" @click="activeCategory = null">
                {{ copy.all }}
            </button>

            <button v-for="category in categories" :key="category" class="sk-chip"
                :class="{ 'sk-chip-active': activeCategory === category }" @click="activeCategory = category">
                {{ category }}
            </button>
        </div>

        <hr class="sk-divider mx-auto mb-9 max-w-sm" />

        <!-- Recipes Grid -->
        <ul class="grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-3">
            <li v-for="recipe in filteredRecipes" :key="recipe.path" class="sk-card">
                <NuxtLink :to="recipe.path" class="block h-full">
                    <img v-if="recipe.image" :src="recipe.image" :alt="copy.recipeImageAlt"
                        class="sk-frame h-48 w-full object-cover" />
                    <div class="p-5">
                        <h2 class="sk-display mb-2 text-3xl">
                            {{ recipe.title }}
                        </h2>
                        <p class="sk-prose text-sm">
                            {{ recipe.description }}
                        </p>
                    </div>
                </NuxtLink>
            </li>
        </ul>

        <!-- No Results Message -->
        <div v-if="filteredRecipes.length === 0" class="sk-empty mt-10">
            {{ copy.noResults }}
        </div>
    </div>
</template>
